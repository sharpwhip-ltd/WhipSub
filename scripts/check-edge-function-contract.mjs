import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const createOrder = readFileSync("supabase/functions/create-order/index.ts", "utf8");
const paymentWebhook = readFileSync("supabase/functions/payment-webhook/index.ts", "utf8");
const adminUpdate = readFileSync("supabase/functions/admin-update-order/index.ts", "utf8");

assert.match(createOrder, /req\.method !== "POST"[\s\S]*?405/, "order endpoint must reject non-POST methods");
assert.match(createOrder, /Authorization[\s\S]*?401/, "order endpoint must require an authorization header");
assert.match(createOrder, /supabase\.auth\.getUser\(\)/, "order endpoint must validate the caller's session");
assert.match(createOrder, /if \(error \|\| !user\)[\s\S]*?401/, "invalid sessions must be rejected");
assert.match(createOrder, /VENDING_NOT_CONFIGURED[\s\S]*?503/, "order endpoint must remain unavailable until approved providers are configured");

assert.match(paymentWebhook, /WEBHOOK_NOT_CONFIGURED[\s\S]*?503/, "payment webhook must fail closed until signature verification and provider processing exist");
assert.match(adminUpdate, /ADMIN_FLOW_NOT_CONFIGURED[\s\S]*?503/, "admin order mutation must remain disabled until authorization and audit controls exist");

for (const [name, source] of [["create-order", createOrder], ["payment-webhook", paymentWebhook], ["admin-update-order", adminUpdate]]) {
  assert.doesNotMatch(source, /fetch\s*\(|\.insert\s*\(|\.update\s*\(|\.rpc\s*\(/, name + " must not perform provider calls or financial mutations while its integration is a placeholder");
}

console.log("WhipSub Edge Function fail-closed security contract passed.");
