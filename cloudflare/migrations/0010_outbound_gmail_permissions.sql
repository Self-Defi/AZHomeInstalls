-- Approved record of recipient permission for the configured Gmail campaign.
-- Intentionally no backfill: public addresses and prospect approval do not qualify.
CREATE TABLE outbound_gmail_permissions (
 prospect_id INTEGER NOT NULL REFERENCES outbound_prospects_v2(id),
 email_normalized TEXT NOT NULL CHECK(email_normalized=lower(trim(email_normalized))),
 evidence_ref TEXT NOT NULL CHECK(length(trim(evidence_ref))>0),
 granted_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 revoked_at TEXT,
 PRIMARY KEY(prospect_id,email_normalized),
 CHECK(julianday(granted_at) IS NOT NULL AND julianday(expires_at)>julianday(granted_at))
);