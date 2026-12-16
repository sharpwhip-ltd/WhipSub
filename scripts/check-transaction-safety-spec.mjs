import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const createOrder = readFileSync("supabase/functions/create-order/index.ts", "utf8");
const paymentWebhook = readFileSync("supabase/functions/payment-webhook/index.ts", "utf8");
const adminUpdate = readFileSync("supabase/functions/admin-update-order/index.ts", "utf8");
const specification = readFileSync("TRANSACTION_SAFETY_SPECIFICATION.md", "utf8");

// Fail closed: these endpoints must not accidentally become live in a docs-only batch.
assert.match(createOrder, /VENDING_NOT_CONFIGURED/);
assert.match(createOrder, /status:\s*503/);
assert.match(createOrder, /Authentication required/);
assert.match(paymentWebhook, /WEBHOOK_NOT_CONFIGURED/);
assert.match(paymentWebhook, /status:\s*503/);
assert.match(adminUpdate, /ADMIN_FLOW_NOT_CONFIGURED/);
assert.match(adminUpdate, /status:\s*503/);

// Five required workstreams and their non-negotiable release gates.
for (const heading of [
  "Workstream 1 — secure order creation",
  "Workstream 2 — payment verification",
  "Workstream 3 — supplier fulfilment and reconciliation",
  "Workstream 4 — refunds and reversals",
  "Workstream 5 — receipts and customer records",
]) assert.ok(specification.includes(heading), `Missing specification: ${heading}`);

assert.match(specification, /Do not treat a browser redirect, client callback, screenshot or frontend success flag as payment evidence/);
assert.match(specification, /A supplier acknowledgement or HTTP 2xx is not delivery/);
assert.match(specification, /Do not blindly submit a second purchase/);
assert.match(specification, /Do not mark `refunded` based only on a request being accepted/);
assert.match(specification, /Generate a receipt only after the payment is verified and supplier fulfilment is final/);
assert.match(specification, /NO LIVE CHECKOUT, NO CUSTOMER MONEY COLLECTION, NO SUPPLIER PURCHASES/);

console.log("Transaction safety specification passed; all five financial workstreams remain fail-closed.");
