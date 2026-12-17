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

for (const [name, source, code] of [
  ["payment-webhook", paymentWebhook, "WEBHOOK_NOT_CONFIGURED"],
  ["admin-update-order", adminUpdate, "ADMIN_FLOW_NOT_CONFIGURED"],
]) {
  assert.match(source, /req\.method !== "POST"[\s\S]*?405/, name + " must reject non-POST methods");
  assert.match(source, new RegExp(code + "[\\s\\S]*?503"), name + " must remain fail-closed");
  assert.doesNotMatch(source, /fetch\s*\(|\.insert\s*\(|\.update\s*\(|\.rpc\s*\(/,
    name + " must not perform provider calls or financial mutations while disabled");
}

for (const [name, source] of [["create-order", createOrder], ["payment-webhook", paymentWebhook], ["admin-update-order", adminUpdate]]) {
  assert.doesNotMatch(source, /(?:PAYSTACK|VTUAGENT)_SECRET|service_role/i,
    name + " must not embed provider secrets or service-role credentials");
}

console.log("WhipSub financial Edge Function method, fail-closed and no-secret contracts passed.");
