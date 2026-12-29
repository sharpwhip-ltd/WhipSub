import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const gate = read("RUN5_PURCHASE_PROTECTION_SECURITY.md");
const runtime = read("TRANSACTION_AUTH_RUNTIME_REVIEW.md");
const confirmation = read("CUSTOMER_TRANSACTION_CONFIRMATION.md");
const app = read("public/app.js");
const html = read("public/index.html");
const createOrder = read("supabase/functions/create-order/index.ts");
const webhook = read("supabase/functions/payment-webhook/index.ts");
const admin = read("supabase/functions/admin-update-order/index.ts");

assert.match(gate, /PURCHASES REMAIN DISABLED/i);
assert.match(gate, /no custom cryptography/i);
assert.match(gate, /rate limits must cover challenge creation/i);
assert.match(gate, /No production database migration/i);
assert.match(runtime, /Deno 2\.1\.4/);
assert.match(runtime, /@simplewebauthn\/server/);
assert.match(runtime, /cryptographic compatibility remains BLOCKED/i);
assert.match(confirmation, /single-use/i);
assert.match(confirmation, /bound to the exact order details/i);
assert.match(app, /function confirmAction\(/, "generic UI confirmation remains available for non-financial actions");
assert.doesNotMatch(app, /navigator\.credentials\.(?:get|create)\s*\(/,
  "WebAuthn must not be claimed as implemented without a server verifier");
assert.doesNotMatch(app, /localStorage\.(?:setItem|getItem).*?(?:pin|biometric)/i,
  "PIN and biometric material must not be stored in browser localStorage");
assert.doesNotMatch(html, /id=["'][^"']*(?:transactionPin|customerBiometric|passkeyConfirm|purchaseConfirm)[^"']*["']/i,
  "inactive checkout must not expose a decorative transaction-auth control");
assert.match(createOrder, /VENDING_NOT_CONFIGURED/);
assert.match(createOrder, /status:\s*503/);
assert.match(webhook, /WEBHOOK_NOT_CONFIGURED/);
assert.match(webhook, /status:\s*503/);
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED/);
assert.match(admin, /status:\s*503/);
assert.doesNotMatch(createOrder, /fetch\s*\(/,
  "disabled order creation must not contact a supplier or payment provider");
assert.doesNotMatch(webhook, /fetch\s*\(/,
  "disabled webhook must not perform provider or database actions");

console.log("WhipSub Run 5 purchase-protection security gate passed; transaction authentication is not implemented and all financial endpoints remain fail-closed.");
