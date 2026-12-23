import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const architecture = readFileSync("SUPPLIER_ADAPTER_ARCHITECTURE.md", "utf8");
const readiness = readFileSync("PRODUCTION_READINESS.md", "utf8");

for (const operation of [
  "capabilities()", "validateRequest(order)", "submit(order, idempotencyKey)",
  "lookup(providerReference)", "verifyWebhook(rawBody, headers)",
  "normalizeStatus(providerPayload)", "refundOrReverse(reference)"
]) {
  assert.ok(architecture.includes(operation), "supplier adapter must define " + operation);
}

for (const state of [
  "`awaiting_payment`", "`payment_verified`", "`supplier_submitted`",
  "`supplier_pending`", "`fulfilled`", "`failed`",
  "`refund_pending`", "`refunded`", "`reconciliation_required`"
]) {
  assert.ok(architecture.includes(state), "normalized transaction state missing: " + state);
}
assert.match(architecture, /Only `fulfilled` may produce a successful customer receipt/i);
assert.match(architecture, /timeout after submission is an unknown outcome/i);
assert.match(architecture, /Never automatically submit the same paid order to a second supplier/i);
assert.match(architecture, /stable, order-bound idempotency key/i);
assert.match(architecture, /signature over the unmodified request body/i);
assert.match(architecture, /constant-time comparison/i);
assert.match(architecture, /All supplier calls, secret keys, webhook verification and provider lookups run server-side/i);
assert.match(architecture, /Never commit credentials or place them in browser JavaScript/i);

assert.match(architecture, /VTUAgent: \*\*SELECTED; authenticated read-only catalogue code exists\./i);
assert.match(architecture, /VTU\.ng: \*\*ALTERNATIVE RESEARCH ONLY/i);
assert.match(architecture, /current hosted function source\/version and live response are not independently attested/i);
assert.match(architecture, /Paybeta: \*\*EVALUATION ONLY/i);
assert.match(architecture, /eligible adult legal account holder/i);
assert.ok(architecture.includes("Supplier adapter runtime: **NOT IMPLEMENTED."));
assert.match(architecture, /This architecture is a safe implementation plan, not evidence that any supplier integration is working/i);
assert.match(readiness, /Checkout, wallet funding, withdrawals, airtime-to-cash and supplier fulfilment remain disabled/i);

console.log("WhipSub supplier adapter, idempotency, webhook, fulfilment and release-boundary contract passed.");
