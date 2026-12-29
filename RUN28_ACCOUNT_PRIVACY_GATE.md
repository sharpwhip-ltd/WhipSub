# Run 28 — account privacy and deletion gate

**Status: CUSTOMER PRIVACY CONTROLS / REVIEW REQUEST ONLY. Immediate account deletion is not implemented.**

## Required controls
- Authenticate the customer and scope profile, support and receipt reads to their own account.
- Require recent authentication for sensitive account changes and clearly explain consequences before confirmation.
- Treat an account-deletion request as a review request, not proof that deletion has completed.
- Verify ownership and legal retention obligations before deleting or anonymising records; preserve required financial audit evidence under an approved retention policy.
- Prevent deletion requests from being used to access another user's data or bypass outstanding security reviews.
- Keep secrets, credentials, provider keys and full payment/bank details out of browser storage, support tickets and logs.
- Test unauthorised access, cross-account access, session expiry and safe error rendering.

## Current evidence
The account UI supports a deletion request workflow subject to authorised review. It does not immediately delete the authentication identity or customer records.

**Release decision: no claim of completed deletion until the authorised backend process confirms it.**
