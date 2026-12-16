CREATE TABLE sendcorex_owner_test (
 id TEXT PRIMARY KEY CHECK(id='ahi-oas-sendcorex-owner-test-20261216-v1'),
 status TEXT NOT NULL CHECK(status IN ('held','provider_queued')),
 claimed_at TEXT NOT NULL,
 provider_id TEXT,
 recorded_at TEXT
);
