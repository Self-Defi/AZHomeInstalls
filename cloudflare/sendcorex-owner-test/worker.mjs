// Isolated owner-inbox acceptance test. Not imported by production OAS.
const endpoint='https://mail.sendcorex.com/v3.0/send';
const recipient='johnj@azhomeinstalls.com';
const sender='outreach@azhomeinstalls.com';
const slot='ahi-oas-sendcorex-owner-test-20261216-v1';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function matches(request, secret){
 const supplied=request.headers.get('Authorization')||'';
 if(typeof secret!=='string'||secret.length<32||
  supplied.length!==secret.length+7)return false;
 const enc=new TextEncoder();
 const [a,b]=await Promise.all([supplied,'Bearer '+secret].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))));
 let difference=0;
 const left=new Uint8Array(a),right=new Uint8Array(b);
 for(let i=0;i<left.length;i++)difference|=left[i]^right[i];
 return difference===0;
}
export async function handleOwnerTest(request,env,send=fetch){
 if(new URL(request.url).pathname!=='/owner-test'||request.method!=='POST'||env.SENDCOREX_OWNER_TEST_ENABLED!=='true')
  return json({error:'not_found'},404);
 if(!(await matches(request,env.SENDCOREX_OWNER_TEST_TOKEN)))return json({error:'unauthorized'},401);
 if(request.body!==null||new URL(request.url).search)return json({error:'parameters_not_allowed'},400);
 if(!env.SENDCOREX_API_KEY||!env.SENDCOREX_TEST_DB)return json({error:'not_configured'},503);
 const db=env.SENDCOREX_TEST_DB;
 try {
  const claim=await db.prepare("INSERT OR IGNORE INTO sendcorex_owner_test (id,status,claimed_at) VALUES (?,'held',?)")
   .bind(slot,new Date().toISOString()).run();
  if(claim.meta.changes!==1)return json({error:'already_attempted_do_not_retry'},409);
 }catch{return json({error:'claim_unavailable_no_request_sent'},503);}
 let providerId;
 try {
  const response=await send(endpoint,{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{Authorization:'Bearer '+env.SENDCOREX_API_KEY,'Content-Type':'application/json','Idempotency-Key':slot},
   body:JSON.stringify({to:recipient,from:sender,senderName:'AZHomeInstalls',
    subject:'AZHomeInstalls Sendcorex owner test',body:'<p>This is the authorized single-recipient AZHomeInstalls delivery test. No reply is needed.</p>',
    transactional:true,retryRateLimited:0,retryUnavailable:0,ignoreHardBounce:false})
  });
  if(!response.ok)throw new Error();
  const result=await response.json();
  if(result.success!==true||result.recipients!==1||typeof result.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(result.id))throw new Error();
  providerId=result.id;
 }catch{return json({error:'outcome_unverified_do_not_retry'},502);}
 try {
  const result=await db.prepare("UPDATE sendcorex_owner_test SET status='provider_queued',provider_id=?,recorded_at=? WHERE id=? AND status='held'")
   .bind(providerId,new Date().toISOString(),slot).run();
  if(result.meta.changes!==1)throw new Error();
 }catch{return json({error:'outcome_unverified_do_not_retry'},502);}
 return json({status:'provider_queued',id:providerId},202);
}
export default {fetch(request,env){return handleOwnerTest(request,env);}};
