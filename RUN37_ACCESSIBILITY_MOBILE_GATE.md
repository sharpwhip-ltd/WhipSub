# Run 37 — accessibility and mobile acceptance gate

**Status: REPOSITORY CHECKS EXIST; REAL-DEVICE ACCEPTANCE REMAINS REQUIRED.**

## Acceptance requirements
- Test current supported Android browsers and narrow screens without horizontal overflow.
- Verify keyboard navigation, visible focus, semantic labels, form errors and screen-reader names.
- Respect reduced-motion preferences and avoid motion that blocks task completion.
- Maintain readable contrast, scalable text and usable touch targets.
- Confirm all-network data catalogue cards and service details remain consistent and accessible.
- Ensure unavailable services are clearly marked and cannot be mistaken for a working checkout.
- Test loading, empty, offline, error and expired-session states.

## Boundary
A passing automated accessibility check does not replace manual assistive-technology or device testing.

**Release decision: MANUAL DEVICE ACCEPTANCE PENDING.**