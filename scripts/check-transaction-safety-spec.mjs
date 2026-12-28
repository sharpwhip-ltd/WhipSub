import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const createOrder = readFileSync("supabase/functions/create-order/index.ts", "utf8");
const paymentWebhook = readFileSync("supabase/functions/payment-webhook/index.ts", "utf8");
const adminUpdate = readFileSync("supabase/functions/admin-update-order/index.ts", "utf8");
const specification = readFileSync("TRANSACTION_SAFETY_SPECIFICATION.md", "utf8");

assert.ok(createOrder.includes('req.method !== "POST"'), "order creation must reject non-POST methods");
assert.ok(createOrder.includes("Authorization"), "order creation must require an authorization header");
assert.ok(createOrder.includes("supabase.auth.getUser()"), "order creation must validate the caller's session");
assert.ok(createOrder.includes("if (error || !user)"), "invalid sessions must be rejected");
assert.ok(createOrder.includes("VENDING_NOT_CONFIGURED"), "authenticated order creation must remain disabled");
assert.ok(createOrder.includes("status: 503"), "disabled order creation must return 503");
assert.ok(createOrder.includes("Authentication required"), "unauthenticated order creation must be rejected");
for (const forbidden of ["fetch(", ".insert(", ".update(", ".rpc(", "req.json()", "service_role", "PAYSTACK_SECRET", "VTUAGENT_SECRET"]) {
  assert.ok(!createOrder.includes(forbidden), "disabled order creation must not contain " + forbidden);
}

assert.ok(paymentWebhook.includes("WEBHOOK_NOT_CONFIGURED"));
assert.ok(paymentWebhook.includes("status: 503"));
assert.ok(adminUpdate.includes("ADMIN_FLOW_NOT_CONFIGURED"));
assert.ok(adminUpdate.includes("status: 503"));

for (const heading of [
  "Workstream 1 — secure order creation",
  "Workstream 2 — payment verification",
  "Workstream 3 — supplier fulfilment and reconciliation",
  "Workstream 4 — refunds and reversals",
  "Workstream 5 — receipts and customer records",
]) assert.ok(specification.includes(heading), "Missing specification: " + heading);

assert.ok(specification.includes("Never treat a browser redirect, client callback, screenshot or frontend success flag as payment evidence"));
assert.ok(specification.includes("A supplier acknowledgement or HTTP 2xx is not delivery"));
assert.ok(specification.includes("Never blindly submit a second purchase"));
assert.ok(specification.includes("Do not mark `refunded` based only on a request being accepted"));
assert.ok(specification.includes("Generate a receipt only after the payment is verified and supplier fulfilment is final"));
assert.ok(specification.includes("NO LIVE CHECKOUT, NO CUSTOMER MONEY COLLECTION, NO SUPPLIER PURCHASES"));
assert.ok(specification.includes("Run 18 — secure order-creation gate verification"));
assert.ok(specification.includes("No order is inserted, no confirmation challenge is consumed, no payment intent is created"));

console.log("Run 18 order-creation gate passed; the authenticated endpoint remains deliberately fail-closed and cannot perform provider or database writes.");
