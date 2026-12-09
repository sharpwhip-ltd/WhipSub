# Payout-account encryption — implementation plan

**Status: DESIGN ONLY / NOT IMPLEMENTED.** Browser access is revoked, but the legacy `account_number_encrypted` column still contains plaintext. The column name is misleading and must not be treated as evidence of encryption. Payouts remain disabled.

## Verified current boundary

- Migration 012 revokes all table privileges on `public.payout_accounts` from `public`, `anon` and `authenticated`; only `service_role` retains table access.
- The current database privacy test verifies browser roles cannot read or mutate the table.
- These controls reduce direct browser exposure. They do not encrypt the stored account number, provide key rotation, or prove that every privileged server path is safe.

## Candidate direction for review

Supabase documents Vault as encrypted secret storage with authenticated encryption at rest and a project-managed root key. Supabase also says `pgsodium` is pending deprecation and recommends Vault instead of its older encryption features.

References:
- [Supabase Vault](https://supabase.com/docs/guides/database/vault)
- [Supabase pgsodium guidance](https://supabase.com/docs/guides/database/extensions/pgsodium)

Vault is a candidate for storing bank-account secrets, not an approved implementation decision. Before adoption, the adult project owner and security reviewer must confirm extension availability, access model, data-protection suitability, backup/restore behavior and operational recovery. The decrypted Vault view must never be exposed to browser roles.

## Required safe migration sequence

1. Inspect the actual production schema, migration history, row count and data ownership after a verified backup. Do not rerun the original core migration or assume production matches the development branch.
2. Confirm the selected managed encryption design and key lifecycle. Do not store the encryption key beside ciphertext in the same table or commit secrets to Git.
3. Add a nullable secret reference and a server-only write/read path. Keep direct table access revoked. Require adult-owner authorization, audit logging, input validation and strict user/account ownership checks.
4. Re-enter or migrate each existing bank account through a trusted server-side path. Verify the encrypted value by decrypting it inside the trusted boundary and comparing it with the independently verified account record. Never display the full account number in logs or UI.
5. Only after every record has been independently verified, remove the plaintext legacy value and test that it cannot be recovered from application queries, logs, exports or backups beyond the approved retention policy.
6. Test unauthorized reads, cross-user access, key rotation, restore/recovery, deletion, audit events and failure behavior. Keep payouts disabled until end-to-end provider approval and tests are complete.

## Non-negotiable controls

- Never ask a customer to send bank details in chat or support tickets.
- Never expose full account numbers to the browser, logs, analytics or error messages. Display only a masked suffix where necessary.
- Never allow a browser-supplied account number or status to authorize a payout.
- Never let a database migration silently discard legacy values before verified encrypted migration and backup.
- Keep all payout and withdrawal operations disabled until legal account-holder, provider, security and reconciliation gates pass.

**Decision:** maintain the current fail-closed table permissions. Do not add a speculative encryption migration until the production environment and managed-key design have been reviewed.
