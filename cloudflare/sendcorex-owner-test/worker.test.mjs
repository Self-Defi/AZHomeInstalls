import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleOwnerTest } from './worker.mjs';
const token='t'.repeat(32),url='https://example.org/owner-test';
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const env={SENDCOREX_OWNER_TEST_ENABLED:'true',SENDCOREX_OWNER_TEST_TOKEN:token,SENDCOREX_API_KEY:'synthetic',SENDCOREX_TEST_DB:{
  prepare(sql){return {bind(...args){return {async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}}}}}}}
 }};
 const req=(override={})=>new Request(url,{method:'POST',headers:{Authorization:'Bearer '+token},...override});
 return {db,env,req};
}
test('requires enablement, authorization, exact route and no body',async()=>{
 const {db,env,req}=fixture();const fetch=()=>assert.fail('no provider request');
 try{
  assert.equal((await handleOwnerTest(req(),{...env,SENDCOREX_OWNER_TEST_ENABLED:'false'},fetch)).status,404);
  assert.equal((await handleOwnerTest(req({headers:{}}),env,fetch)).status,401);
  assert.equal((await handleOwnerTest(req({body:'{}'}),env,fetch)).status,400);
  assert.equal((await handleOwnerTest(new Request(url+'x',{method:'POST'}),env,fetch)).status,404);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sendcorex_owner_test').get().n,0);
 }finally{db.close();}
});
test('concurrent requests claim only one fixed-recipient attempt',async()=>{
 const {db,env,req}=fixture();let calls=0;
 const fetch=async(u,o)=>{
  calls++;assert.equal(u,'https://mail.sendcorex.com/v3.0/send');
  assert.equal(o.redirect,'error');assert.ok(o.headers['Idempotency-Key']);
  const payload=JSON.parse(o.body);
  assert.equal(payload.to,'johnj@azhomeinstalls.com');assert.equal(payload.from,'outreach@azhomeinstalls.com');
  assert.equal(payload.retryRateLimited,0);assert.equal(payload.retryUnavailable,0);
  assert.equal(payload.ignoreHardBounce,false);assert.equal(Object.hasOwn(payload,'cc'),false);
  assert.equal(Object.hasOwn(payload,'bcc'),false);
  return Response.json({success:true,id:'synthetic-id',recipients:1});
 };
 try{
  const rs=await Promise.all(Array.from({length:8},()=>handleOwnerTest(req(),env,fetch)));
  assert.equal(rs.filter(r=>r.status===202).length,1);
  assert.equal(rs.filter(r=>r.status===409).length,7);
  assert.equal(calls,1);
  assert.equal(db.prepare('SELECT status FROM sendcorex_owner_test').get().status,'provider_queued');
 }finally{db.close();}
});
test('unknown provider outcomes retain the hold without retry',async()=>{
 for(const send of [async()=>{throw Error('timeout');},async()=>new Response(null,{status:429}),async()=>Response.json({success:true,id:'synthetic-id',recipients:2})]){
  const {db,env,req}=fixture();let calls=0;const fetch=async()=>{calls++;return send();};
  try{
   assert.equal((await handleOwnerTest(req(),env,fetch)).status,502);
   assert.equal((await handleOwnerTest(req(),env,fetch)).status,409);
   assert.equal(db.prepare('SELECT status FROM sendcorex_owner_test').get().status,'held');
   assert.equal(calls,1);
  }finally{db.close();}
 }
});
