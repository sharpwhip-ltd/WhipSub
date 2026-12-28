import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const webhook = read("supabase/functions/payment-webhook/index.ts");
const order = read("supabase/functions/create-order/index.ts");
const spec = read("PAYMENT_VERIFICATION_GATE.md");

assert.ok(webhook.includes('req.method !== "POST"'), "payment webhook must reject non-POST requests");
assert.ok(webhook.includes("WEBHOOK_NOT_CONFIGURED"), "payment webhook must remain disabled");
assert.ok(webhook.includes("status: 503"), "disabled payment webhook must return 503");
for (const forbidden of ["req.text(", "req.json(", "crypto.subtle", "createHmac", "fetch(", ".insert(", ".update(", ".rpc(", "PAYSTACK_SECRET", "service_role"]) {
  assert.ok(!webhook.includes(forbidden), "disabled webhook must not process or persist payment data: " + forbidden);
}
assert.ok(order.includes("VENDING_NOT_CONFIGURED"), "order creation must remain disabled until payment verification exists");
assert.ok(spec.includes("raw request body"), "gate must require raw-body signature verification");
assert.ok(spec.includes("Fetch/verify the transaction server-side with the provider"), "gate must require provider-side transaction lookup");
assert.ok(spec.includes("Persist provider event IDs with a uniqueness constraint"), "gate must require event deduplication");
assert.ok(spec.includes("Match merchant account, reference, amount, currency"), "gate must require exact payment matching");
assert.ok(spec.includes("Run 19 — payment verification gate"), "Run 19 documentation is missing");
assert.ok(spec.includes("NO PAYMENT PROCESSING"), "Run 19 must retain the release boundary");

console.log("Run 19 payment-verification gate passed: webhook remains POST-only and deliberately fail-closed, with no payment parsing, provider calls or financial writes.");
