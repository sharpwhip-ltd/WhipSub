# Run 34 — secret and credential lifecycle gate

**Status: LIFECYCLE REQUIREMENTS DOCUMENTED; rotation evidence is absent.**

## Required controls
- Keep provider keys, signing secrets, service-role credentials and encryption keys server-side only.
- Use separate credentials for development, sandbox and production; never reuse a production secret in CI or a browser bundle.
- Restrict secret access to the minimum service and authorised adult operator.
- Rotate on suspected exposure, staff/vendor change, provider instruction and documented periodic review.
- Verify new credentials before revoking old ones, then confirm old credentials no longer work.
- Keep encryption keys separate from encrypted data; document versioning, recovery and rotation.
- Redact secrets from logs, support tickets, screenshots, URLs and error messages.
- Never ask a customer to paste credentials or OTPs into support.

## Boundary
This run does not read, reveal, create, rotate or delete any live secret.

**Release decision: SECRET ROTATION NOT VERIFIED.**