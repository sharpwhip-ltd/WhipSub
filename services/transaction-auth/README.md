# WhipSub transaction authentication service

This is an isolated Node.js 22 service for transaction PIN and WebAuthn verification. It is not deployed and is not connected to production.

## Security boundary

- Supabase Auth validates every bearer token. The service derives the user ID from the validated session and always scopes credential and challenge lookups to that user.
- PINs are hashed with Argon2id; plaintext PINs are never stored or logged.
- WebAuthn verification requires user verification, the configured RP ID and exact configured origin.
- Registration and authentication challenges expire after five minutes and are consumed atomically in PostgreSQL.
- Failed attempts are persisted per user and purpose; the database RPC applies the lockout threshold atomically.
- Recovery revokes credentials and pending transaction challenges. It never authorizes a transaction or silently resets a PIN.
- No route creates an order, accepts payment, calls a supplier, changes a wallet or creates a receipt.

## Environment

Required server-only variables:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server environment only; storage access only; never expose to browser code)
- `SUPABASE_ANON_KEY` (used only to validate bearer tokens with Supabase Auth)
- `TRANSACTION_AUTH_RP_ID`
- `TRANSACTION_AUTH_ORIGIN`

Optional:

- `TRANSACTION_AUTH_RP_NAME` (defaults to WhipSub)
- `PORT` (defaults to 8787)\n- `HOST` (defaults to 0.0.0.0; restrict ingress at the deployment/network layer)

Use a dedicated non-production Supabase project for local integration tests. Do not use production credentials.

## Routes

- `POST /v1/pin/enrol` — fresh sign-in required; creates one active Argon2id PIN verifier.
- `POST /v1/pin/verify` — verifies a PIN against a user-owned, pending PIN transaction challenge.
- `POST /v1/passkey/registration/options` and `/verify` — fresh sign-in required; enrolls a verified passkey.
- `POST /v1/passkey/authentication/options` and `/verify` — verifies a passkey against a user-owned transaction challenge.
- `POST /v1/recovery/revoke-credentials` — fresh sign-in required; revokes credentials and pending challenges. Re-enrolment is required before transaction authentication can resume.
- `GET /health` — liveness only; returns no environment or storage information.

All challenge IDs are UUIDs and are user-bound in both service queries and database RPCs. Clients must not treat a successful authentication response as payment or supplier fulfilment.

## Local checks

```sh
npm ci
npm test
npm run test:security
```

The Supabase migration and pgTAP test live in the repository's standard migration/test directories. Apply them only to an isolated local or test database until reviewed and explicitly approved. The `npm start` command validates the required environment and starts the HTTP server. The service has no production deployment workflow.


## Production-readiness boundary

The current Node service still uses the Supabase service-role key for server-side PostgREST storage access. This is a development-only arrangement and is not approved for production. See the repository-level `TRANSACTION_AUTH_PRODUCTION_OPERATIONS.md` for the required dedicated database role, TLS/ingress, readiness, monitoring, secret-rotation and rollback design. The current `/health` route is liveness only; it is not a dependency readiness check.
