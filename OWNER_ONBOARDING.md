# WhipSub owner onboarding and access checklist

This guide is for the eligible adult who legally owns and administers the WhipSub business accounts. A minor must not create or operate regulated payment, supplier, banking, or identity-verification accounts by borrowing another person's identity.

## Before creating the first owner account

- [ ] Confirm the adult account holder is authorised to represent the business and has reviewed the provider's age, identity, business, and local compliance requirements.
- [ ] Use the adult's own accurate identity and business details with Supabase, payment providers, suppliers, and the business bank. Never share passwords, OTPs, BVN/NIN details, API keys, or recovery codes in chat or source code.
- [ ] Create a dedicated owner email address controlled by the adult account holder.
- [ ] Use the private owner workspace to enrol a TOTP authenticator or challenge an already-enrolled factor; confirm the session reaches assurance level AAL2. Keep the QR code/setup key private, use a unique password, and maintain a separate approved recovery factor. The owner dashboard and staff-role RLS policies deny AAL1-only sessions.
- [ ] Configure the exact HTTPS production URL and approved password-reset redirect URL in Supabase Auth. Test email verification, password recovery, sign-out, and session expiry before launch.
- [ ] Keep Supabase service-role keys and all provider secrets in server-side secrets only. The browser may contain only the public publishable/anon key.
- [ ] Confirm the production database schema and RLS policies have been reviewed and approved before provisioning roles.

## Provisioning the first owner role

- [ ] Have the eligible adult provision the first owner identity through a trusted, audited administrative process after confirming the account's auth user ID.
- [ ] Do not add a public signup form, browser control, or customer-facing API that can assign owner, admin, finance, or support.
- [ ] Record who authorised the role, when it was granted, and the business reason in a restricted audit trail.
- [ ] Create separate named staff accounts for finance and support; do not share the owner's login.
- [ ] Verify role isolation with separate test identities: owner, finance, support, and ordinary customer.
- [ ] Verify an owner session at AAL1 cannot read privileged financial tables, then repeat at AAL2 after authenticator verification.
- [ ] Test authenticator enrollment, sign-in challenge, invalid-code handling, removal only after a replacement is verified, and a lost-device recovery plan.
- [ ] Confirm support cannot read financial account definitions or financial reports; finance can read only finance-authorised records; customers can read only their own receipts and customer data.
- [ ] Remove access promptly when a staff member leaves or no longer needs it, and review privileged access regularly.

## Before enabling owner financial features

- [ ] Apply reviewed migrations to the intended production project only after taking an appropriate backup and confirming the migration history. Never rerun the already-applied core migration.
- [ ] Complete signed webhook verification in a trusted server-side endpoint before processing provider events.
- [ ] Reconcile posted ledger entries against independently verified provider settlements and bank statements.
- [ ] Replace the existing plaintext payout-account field with a reviewed encryption design and restrict decryption to the authorised server-side payout workflow.
- [ ] Obtain provider approval and complete end-to-end sandbox tests for payments, supplier fulfilment, refunds, and payouts.
- [ ] Do not interpret an accounting estimate as a live bank balance or withdrawable amount. Enable withdrawals only after a provider-approved, bank-verified, tested payout flow exists.

## Current status

Owner role provisioning, production MFA enrollment/verification, provider approvals, payout encryption, webhook signature verification, production migrations, and live withdrawals are **not complete**. The development branch contains database access controls and local RLS tests only. No production deployment or live financial operation is authorised by this guide.