# RUN 7 — trusted receipt and referral eligibility foundations

## Database code added (repository only)
- Replaces the receipt validator with a strict evidence check: successful order, non-empty payment and supplier provider references, payment verification timestamp, supplier delivery timestamp, and delivery not earlier than payment.
- Rebuilds `create_customer_receipt(order_id)` as an idempotent service-role-only function. All SECURITY DEFINER routines pin `search_path` with `pg_catalog` first. It derives every receipt field from the order row, locks that row while checking, and returns the same receipt on a safe retry.
- Blocks direct receipt INSERT/UPDATE/DELETE from browser roles and service_role. The trusted function is the only supported write path.
- Adds `qualify_referral_reward(reward_id, order_id)`. It checks the referred customer owns the order, the order is successful, payment and supplier evidence are complete, and timestamps are chronologically valid. It records only `pending -> eligible`.
- Qualification is idempotent for the same order and rejects self-referrals, reversed rewards, wrong-customer orders, unsuccessful orders and attempts to replace an existing qualifying order.
- Disables execution of the earlier wallet-credit function for every application role. Qualification does not update wallets or wallet_ledger.

## Automated tests
- Expanded customer receipt tests for idempotency, evidence requirements, timestamp copying, function grants, direct-write denial and customer isolation.
- Added referral qualification pgTAP coverage for success, idempotency, wrong-owner and unsuccessful orders, reversed/self-referral cases, restricted privileges, and proof that wallet balances and ledger rows do not change.
- All fixtures are synthetic and wrapped in rollback transactions.

## Production state and deployment boundary
- No production Supabase migration was applied. No production rows, balances, providers, payments, supplier calls or reward statuses were changed.
- The connected production migration history does not include the repository's earlier order-verification evidence migration or trusted receipt-creation migration. The production `orders` table currently lacks the payment/supplier evidence columns required by these functions.
- Therefore this new migration must not be applied to production until the migration-history/schema drift is reconciled in a backed-up, reviewed development environment and the prerequisite migrations are verified in order.
- Referral wallet credit remains disabled. This run establishes qualification only, not payment, cash value or withdrawal.
