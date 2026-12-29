# Run 35 — authentication and session assurance gate

**Status: EXISTING AUTH SAFEGUARDS REQUIRE OPERATOR AND DEVICE ACCEPTANCE TESTS.**

## Acceptance requirements
- Confirm email verification, password reset and session expiry using test accounts.
- Verify logout invalidates the relevant session and protected pages do not render private data after logout.
- Test rate limiting and generic error responses for sign-in and recovery flows.
- Require MFA/AAL2 for privileged staff and owner actions; customer access must never imply staff authority.
- Ensure guest sessions remain limited, short-lived and unable to access wallets, orders, support records or owner data.
- Review redirect allowlists, cookie/session settings and recovery procedures.
- Test supported Android browsers and keyboard-only navigation.

## Boundary
No authentication policy, production user, password, MFA factor or live session is modified by this run.

**Release decision: AUTHENTICATION ACCEPTANCE NOT SIGNED OFF.**