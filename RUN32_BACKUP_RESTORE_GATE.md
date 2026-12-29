# Run 32 — backup and restore acceptance gate

**Status: RESTORE EVIDENCE NOT PROVIDED; production recovery is not approved.**

## Required evidence
- Confirm the actual Supabase backup/PITR entitlement, retention window and recovery-point objectives with the adult project owner.
- Record encrypted backup ownership, access restrictions, retention and deletion policy.
- Test restoration into an isolated non-production project before relying on any backup.
- Verify schema/migration parity, RLS policies, auth configuration, storage objects and critical referential integrity after restore.
- Measure recovery time and data-loss window; document a realistic RTO/RPO rather than assuming them.
- Keep restore credentials separate from application credentials and restrict access to authorised adults.
- Obtain a second-person review before production restore or point-in-time recovery.

## Boundary
No backup setting, retention period, restore or production database change is performed by this run.

**Release decision: RESTORE NOT VERIFIED; NO PRODUCTION RECOVERY CLAIM.**