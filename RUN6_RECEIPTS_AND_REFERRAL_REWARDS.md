# RUN 6 — receipts and referral reward records

## Implemented in this branch
- Preserved paginated customer receipt history, print/save-as-PDF and WhatsApp summary actions.
- Preserved trusted receipt validation: successful linked order, matching customer/service/amount/reference, and a non-empty supplier delivery reference.
- Added private, read-only referral reward history to the customer account.
- Referral history selects only the current user's rows as referrer, orders newest first, limits the view to 50 rows, uses text-only rendering, and clears without a verified session.
- Displays pending, eligible, credited-record and reversed statuses without exposing referred-customer identities.
- Added a CI regression contract for referral read isolation and receipt-history safety.

## Verified production database findings
- customer_receipts has unique order and receipt-number constraints, positive amount validation, and an owner-only SELECT policy.
- Receipt insertion is guarded by a trigger requiring a successful linked order and matching customer/service/amount/reference fields, plus a non-empty supplier reference.
- The connected production database currently has no create_customer_receipt function. The trusted receipt-creation migration described in repository documentation is not represented in the connected production migration history. This run therefore does not claim live receipt issuance works.
- referral_rewards has a fixed ₦50 (5000 kobo) amount, one row per referred user, allowed statuses (pending, eligible, credited, reversed), and a SELECT policy limited to the referrer or referred customer.
- The production signup trigger creates a pending referral record only for a valid, non-self referral code. No qualifying-order/eligibility processor or verified wallet-credit function was found. The UI only displays existing records; it does not create, approve, credit or reverse rewards.

## Safety boundary
- No production schema, migration history, wallet, wallet ledger, payment, supplier, reward status, payout or provider setting was changed.
- Receipts remain dependent on trusted server-side payment and supplier-delivery evidence.
- Referral rewards are not cash, wallet balance or withdrawable funds. Sign-up alone does not qualify. Real eligibility and any eventual credit require an independently verified successful order and an adult-owner-approved, audited server-side process.
- Payment and supplier operations remain fail-closed. Run 6 is not live VTU or financial launch approval.
