# Sendcorex owner-only acceptance test (not deployed)

This standalone Worker is not loaded by production OAS. It permits only a single fixed transactional test, from the verified AHI sender to its owner inbox. It cannot send from the prospect queue, read production D1, change mail DNS, or enable campaign dispatch.

- [Send API, responses, and idempotency](https://docs.sendcorex.com/api-reference/email/send)
- [Delivery options](https://docs.sendcorex.com/api-reference/email/delivery-options)
- Test locally with `node --test cloudflare/sendcorex-owner-test/worker.test.mjs` (Node 22+ and its built-in SQLite module). Tests use synthetic data and an intercepted provider request.

**No live invocation unless separately confirmed as the single approved path.** First establish a verified sender, a no-charge account state, and no previous or uncertain test attempt from any interface. If the provider dashboard or another integration has already attempted this test, leave this Worker unconfigured and do not call it.

For an approved isolated staging setup, use only a separate dedicated D1 database and apply `schema.sql` there. Bind it as `SENDCOREX_TEST_DB`; do not bind the OAS database. Set `SENDCOREX_API_KEY` and a unique strong `SENDCOREX_OWNER_TEST_TOKEN` through secret storage. Keep `SENDCOREX_OWNER_TEST_ENABLED` unset except for the approved test window. The only request is an authenticated `POST /owner-test` with no body or query parameters. Do not print the secrets.

The D1 claim is consumed before initiation and never deleted or reset. A timeout, response mismatch, database failure after the send, or missing inbox message is not permission to repeat. HTTP 202 means provider-queued, not delivered; verify the live provider record and the owner inbox separately. Then disable the Worker and retain the audit row. Do not deploy to production or route any prospects through this adapter.
