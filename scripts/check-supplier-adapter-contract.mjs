import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const architecture = readFileSync("SUPPLIER_ADAPTER_ARCHITECTURE.md", "utf8");
const readiness = readFileSync("PRODUCTION_READINESS.md", "utf8");

// Keep the provider-neutral boundary explicit and complete.
for (const operation of [
  "capabilities()", "validateRequest(order)", "submit(order, idempotencyKey)",
  "lookup(providerReference)", "verifyWebhook(rawBody, headers)",
  "normalizeStatus(providerPayload)", "refundOrReverse(reference)"
]) {
  assert.ok(architecture.includes(operation), "supplier adapter must define " + operation);
}

// A provider acknowledgement or timeout must never be mistaken for delivery.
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

// Provider status and legal ownership are release-critical, not implementation assumptions.
assert.match(architecture, /VTU\.ng: \*\*PAUSED/i);
assert.match(architecture, /Paybeta: \*\*EVALUATION ONLY/i);
assert.match(architecture, /eligible adult legal account holder/i);
assert.match(architecture, /Supplier adapter runtime: \*\*NOT IMPLEMENTED\*\*/i);
assert.match(architecture, /This architecture is a safe implementation plan, not evidence that any supplier integration is working/i);
assert.match(readiness, /Real payment, supplier fulfilment, wallet funding, successful receipts and withdrawals: \*\*DISABLED\*\*/i);

console.log("WhipSub supplier adapter, idempotency, webhook, fulfilment and release-boundary contract passed.");
