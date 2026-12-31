# WhipSub transaction-auth production operations and security gates

**Status:** Design and review only. The Node.js 22 transaction-auth service is not deployed and must not receive production credentials. This document does not authorize a merge, production migration, provider activation, or financial operation.

## 1. Current security boundary

The current service uses the Supabase `service_role` key for PostgREST table operations and as the API key for Supabase Auth user validation. The key is server-side, but it is a broad privileged credential. RLS does not meaningfully constrain a service-role request. The current implementation directly reads or writes transaction credentials, transaction confirmation challenges, WebAuthn challenges, and authentication throttle state.

This is a production blocker. Do not copy a production service-role key into this service.

## 2. Target least-privilege database architecture

The preferred target is a dedicated PostgreSQL connection from the Node service, not a PostgREST client authenticated with `service_role`.

### Roles

Create three non-public roles through a reviewed migration and secret provisioning process:

- `transaction_auth_owner`: `NOLOGIN`, `NOINHERIT`, no superuser, no `BYPASSRLS`, no role creation, no database creation. Owns only the narrowly scoped transaction-auth stored procedures.
- `transaction_auth_runtime`: `NOLOGIN`, `NOINHERIT` capability/group role. It receives schema USAGE and EXECUTE only on individually reviewed transaction-auth procedures; it owns no tables and has no direct application-table privileges.
- `transaction_auth_login`: the dedicated `LOGIN` role used by the Node service, `NOINHERIT`, no superuser, no `BYPASSRLS`, no ownership, no broad role memberships. Grant it membership only in `transaction_auth_runtime`. The connection pool must execute `SET ROLE transaction_auth_runtime` after connecting; the login role must have no additional table or function privileges of its own.

Grant database CONNECT to the dedicated login role and schema USAGE / procedure EXECUTE to the non-login runtime capability role only. Do not grant direct SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES or TRIGGER on application tables to either runtime role.

The function-owner role receives only the minimum privileges on:
- `customer_transaction_credentials`
- `customer_confirmation_challenges`
- `customer_webauthn_challenges`
- `customer_transaction_auth_limits`

Do not grant it access to wallets, wallet ledger, orders, receipts, payout accounts, provider secrets, webhook events, or owner finance tables. Keep RLS enabled. If narrowly scoped policies are required for the function owner, use explicit role-targeted policies and test them; the owner must not have BYPASSRLS.

### Stored procedure boundary

Replace generic PostgREST table access with typed, operation-specific functions for:
- retrieving a user's active PIN verifier;
- creating a PIN verifier after checking that an active PIN does not already exist;
- retrieving and validating a pending transaction challenge;
- recording and clearing per-user throttle state;
- retrieving an active passkey credential;
- creating and consuming registration/authentication challenges;
- atomically completing WebAuthn registration and assertion;
- atomically revoking credentials and consuming pending challenges.

Each function must validate non-null and bounded inputs, scope every lookup/update to the authenticated subject supplied by the trusted service, use row locks for one-time operations, and return only the minimum data needed. Functions that need elevated table privileges must be owned by `transaction_auth_owner`, use a fixed safe `search_path`, schema-qualify objects, and have EXECUTE revoked from PUBLIC, anon and authenticated. Grant EXECUTE to `transaction_auth_runtime` only. Never expose a generic arbitrary-table RPC.

The Node service should use a pinned PostgreSQL driver with TLS certificate verification and a dedicated connection string for `transaction_auth_runtime`. Validate user access tokens through Supabase Auth using the public/anon API key plus the user's bearer token; do not use the service-role key for Auth user lookup. The database runtime password and connection string belong in the hosting secret manager only.

Before switching:
1. Build the new functions and role grants in an isolated local database.
2. Add pgTAP assertions proving runtime role has no direct table access and cannot execute unrelated functions.
3. Test every function as the runtime role, including cross-user attempts, expired challenges, replay, concurrent updates, and rollback on partial failure.
4. Refactor and test the Node store adapter against the dedicated connection.
5. Remove the service-role environment variable from the Node service only after all tests pass.
6. Keep the existing fail-closed checkout boundary unchanged.

Do not implement this role change by simply granting a custom role broad access to the existing public schema or by relying on RLS while continuing to use service_role.

## 3. TLS, ingress and network controls

Production deployment must place the service behind a managed TLS-terminating reverse proxy or load balancer:

- Public clients connect only to HTTPS. Require TLS 1.2 or newer, modern cipher suites, certificate renewal monitoring, and HSTS after HTTPS has been verified.
- The Node process must not be directly internet-reachable. Bind to loopback when proxy and service share a host, or to a private interface in a private network/container network. Firewall/security-group rules allow inbound traffic only from the trusted proxy.
- Restrict outbound network access to the required Supabase Auth and database endpoints. Do not add provider egress until separately approved and tested.
- Apply distributed request limits at the edge by source IP and route, and application/database limits by user and purpose. Use stricter limits for PIN and passkey verification and recovery. Return 429 with retry guidance without exposing account existence.
- Trust forwarded client-IP/protocol headers only from explicitly trusted proxy addresses. Never trust arbitrary client-supplied `X-Forwarded-For`.
- Keep request body limits, connection/read timeouts, and header limits. Do not log request bodies, bearer tokens, PINs, passkey assertions, public-key material, email addresses, or bank details.
- Add HTTP response headers at the proxy, including HSTS, `X-Content-Type-Options: nosniff`, a restrictive `frame-ancestors` policy, and a least-privilege `Permissions-Policy`.

## 4. Liveness, readiness, observability and alerting

The existing `GET /health` endpoint is liveness only. It must remain cheap and must not expose dependency details.

Before production, add a separate `GET /ready` endpoint that:
- checks a bounded-time database query using the dedicated runtime role;
- checks Supabase Auth reachability without logging or accepting a user token;
- returns 200 only when required dependencies are usable, otherwise 503;
- uses short timeouts and no sensitive response detail;
- is excluded from public user-facing diagnostics if the proxy supports internal health checks.

Add structured JSON operational/security events with a request ID, route template, outcome category, HTTP status, duration and service version. Never log secrets, PINs, WebAuthn payloads, tokens, full user profiles or raw request bodies. Avoid raw user IDs in general logs; if correlation is essential, use a keyed, rotated pseudonymous identifier with restricted access.

Export low-cardinality metrics: request totals by route/outcome, latency histograms, 4xx/5xx counts, dependency failures, throttle/lockout counts, challenge expiry/replay rejection counts, and process resource saturation. Do not use user IDs, emails, tokens, challenge IDs or credential IDs as metric labels.

Alert on sustained readiness failure, elevated 5xx/latency, Auth/database connection errors, unusual authentication-failure or recovery spikes, repeated challenge replay attempts, throttling surges, and secret/credential rotation failures. Define an on-call owner, alert thresholds, retention, access control and incident evidence preservation before launch.

## 5. Secret lifecycle and incident response

- Store database runtime credentials and any remaining Supabase keys only in a managed secret store. Restrict read access to the service identity and adult project owner.
- Never place secrets in Git, frontend configuration, build logs, issue comments, screenshots or chat messages.
- Remove the service-role key from the Node service when the least-privilege database architecture is verified. The public/anon key is not a substitute for database authorization.
- Rotate credentials on a documented schedule and immediately after suspected exposure, staff/owner departure, or unexpected access.
- Rotation procedure: create the replacement credential; update the secret manager; deploy/restart the service using the new credential; verify readiness and authentication tests; revoke the old credential; verify the old credential is rejected; record the rotation without recording the secret.
- Maintain a break-glass procedure controlled by the adult project owner. Do not share emergency credentials through chat or commit them to source control.
- Incident procedure: isolate the service at ingress; revoke/rotate affected credentials; preserve restricted logs; assess affected accounts and credential/challenge state; revoke affected transaction credentials and sessions where appropriate; notify responsible account owners and affected users under the applicable policy; restore only after the cause is understood and tested.

## 6. Coordinated application/database rollback

The two current auth migrations are additive, but that alone does not prove rollback safety. The atomic-recovery function is used by the newer service code. Do not drop it while any deployed or test service version may call it.

Use this release sequence only in an isolated environment until formally approved:
1. Capture a database backup/snapshot and record the exact application commit and migration versions.
2. Apply additive schema/function migrations.
3. Deploy the compatible service version.
4. Run health/readiness, auth, recovery, cryptographic, isolation, and fail-closed financial-boundary tests.
5. If the service fails, remove it from ingress or disable the feature flag first; keep additive database objects in place.
6. Roll the application back to the last known compatible version. If that version does not call the new functions, leaving unused additive functions/tables is safer than an unreviewed destructive down migration.
7. If a database rollback is genuinely required, restore the isolated snapshot into a clean disposable database and verify data/schema integrity before any production decision. Do not run destructive rollback SQL against production as an experiment.
8. Record the failure, verify no order/payment/wallet/provider side effects occurred, and rerun the complete test suite before reopening the gate.

Add an automated isolated rollback rehearsal that installs the prior schema, upgrades to the new migration set, runs the service tests, disables/rolls back the service, and proves the previous application remains compatible. Do not claim rollback is tested until this rehearsal has run and logs are inspected.

## 7. Financial fail-closed boundary

Transaction authentication success is not payment authorization, supplier fulfilment, wallet mutation, receipt creation, or payout approval. The transaction-auth service must remain isolated from all those operations. Order creation, payment webhook, admin financial mutation, supplier purchase, wallet credit/debit, receipt and payout endpoints remain fail-closed until their independent server-side authorization, provider verification, idempotency and reconciliation gates pass.

## 8. Release checklist

- [ ] Successful `npm start` smoke test against disposable local Supabase configuration and HTTP health verification.
- [ ] Dedicated database runtime role and operation-specific stored procedure access implemented and tested.
- [ ] No Node service-role key; Auth user validation uses the public/anon API key with the user bearer token.
- [ ] TLS termination, private ingress and edge/application rate limits configured and externally verified.
- [ ] Separate liveness and dependency readiness checks implemented.
- [ ] Structured security events, metrics, alerting and retention verified.
- [ ] Secret rotation and incident-response rehearsal completed.
- [ ] Coordinated application/database rollback rehearsal completed.
- [ ] Genuine WebAuthn cryptographic tests and real disposable Supabase Auth integration remain green.
- [ ] Financial endpoints remain fail-closed.
- [ ] Independent security review completed.

Passing repository CI alone is not production approval.
