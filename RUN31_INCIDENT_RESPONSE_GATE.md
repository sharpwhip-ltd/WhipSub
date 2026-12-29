# Run 31 — security incident response gate

**Status: PROCEDURE SPECIFIED; live incident tooling and on-call ownership are not verified.**

## Required controls
- Classify suspected credential exposure, account takeover, payment mismatch, supplier compromise, data disclosure and service outage.
- Preserve relevant timestamps, provider event IDs, request IDs and redacted logs; never copy secrets, OTPs, full bank details or authentication tokens into tickets.
- Contain by disabling affected integration or feature using an approved operator procedure; preserve evidence before destructive changes.
- Notify the adult legal account holder and relevant provider/security contacts through verified channels.
- Record impact, affected records, containment, recovery approval and customer communication.
- Rotate exposed credentials through the provider's supported process and verify old credentials are revoked.
- Resume only after root-cause review, regression tests and authorised release approval.

## Boundary
This document does not create an on-call service, automate incident response or authorise production changes.

**Release decision: INCIDENT RESPONSE NOT OPERATIONALLY VERIFIED.**