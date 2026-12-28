# Run 22 — referral attribution and reward controls

**Status: REFERRAL CODE FOUNDATION AND ISOLATED DATABASE TESTS EXIST; REWARD CREDIT IS NOT ACTIVE IN PRODUCTION.**

## Delivered in the repository
- A customer receives one private referral code; a signed-in customer can read only their own code.
- Signup attribution accepts only a well-formed existing code belonging to a different account. Missing, invalid and self-referral codes do not block signup.
- A referred-user attribution is unique, preventing repeated signup attribution for the same referred account.
- The proposed reward is fixed at **₦50 (5,000 kobo)**.
- The trusted credit function locks the reward row, requires a successful qualifying order belonging to the referred customer, rejects self-referral and reversed rewards, and uses a stable ledger reference to prevent duplicate credit.
- Only the trusted server role can call the reward-credit function. Browser roles cannot mutate wallets, wallet ledger entries or referral reward rows.

## Release acceptance
- A successful order must represent both verified payment and confirmed supplier delivery under the order verification guards.
- Credit once only; a retry with the same qualifying order may return success without a second ledger entry. A different order cannot reuse an already credited reward.
- Add adult-owner-approved eligibility, abuse monitoring and review procedures before activation. Do not reward account farming, self-referrals, duplicate identities or reversed/disputed orders.
- Verify that the wallet and immutable ledger remain balanced and that any reversal is separately authorised and auditable.
- Do not advertise a cash-equivalent reward as withdrawable while wallet funding and withdrawals are disabled.

## Evidence and boundary
Referral signup and reward-credit SQL test files are included in isolated CI. Production migration status and real qualifying orders are not verified. No customer wallet is credited by this repository-only gate.
