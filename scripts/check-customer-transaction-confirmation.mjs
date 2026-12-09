import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(path, "utf8");
const spec = read("CUSTOMER_TRANSACTION_CONFIRMATION.md");
const app = read("public/app.js");
const html = read("public/index.html");
const createOrder = read("supabase/functions/create-order/index.ts");
const webhook = read("supabase/functions/payment-webhook/index.ts");
const receiptMigration = read("supabase/migrations/202612090008_trusted_receipt_creation.sql");
assert.match(spec, /Status: REQUIRED DESIGN \/ NOT LIVE/i);
assert.match(spec, /transaction PIN, verified server-side/i);
assert.match(spec, /WebAuthn with user verification required/i);
assert.match(spec, /single-use/i);
assert.match(spec, /bound to the exact order details/i);
assert.match(spec, /Argon2id preferred/i);
assert.match(spec, /never store plaintext/i);
assert.match(spec, /never biometric templates or sensor data/i);
assert.match(spec, /receipt only after the payment provider's signed event is verified and the supplier's delivery is independently confirmed/i);
assert.match(app, /customer_receipts/);
assert.match(html, /Verified receipts only/);
assert.match(createOrder, /VENDING_NOT_CONFIGURED[\s\S]*?503/);
assert.match(webhook, /WEBHOOK_NOT_CONFIGURED[\s\S]*?503/);
assert.match(receiptMigration, /Receipt requires verified payment and confirmed supplier delivery/);
assert.doesNotMatch(app, /localStorage\.(?:setItem|getItem).*?(?:pin|biometric)/i,
  "customer PIN or biometric state must never be stored in browser localStorage");

assert.doesNotMatch(html, /id=["'][^"']*(?:transactionPin|customerBiometric|passkeyConfirm|purchaseConfirm)[^"']*["']/i,
  "an inactive checkout must not expose a decorative PIN or biometric confirmation control");
assert.doesNotMatch(app, /navigator\.credentials\.(?:get|create)\s*\(/,
  "WebAuthn must not be presented as implemented until its server challenge verifier exists");
const receiptRead = app.slice(app.indexOf("async function loadReceipts"), app.indexOf("function formatKobo"));
assert.match(receiptRead, /from\("customer_receipts"\)[\s\S]*?\.select\(/,
  "customer receipt history must read only the trusted receipt table");
assert.doesNotMatch(receiptRead, /\.(?:insert|upsert|update|delete)\s*\(/,
  "the browser must never create or mutate trusted receipts");
assert.match(createOrder, /return new Response[\s\S]*?status:\s*503/,
  "order creation must remain unavailable until server-side transaction confirmation is implemented");
assert.match(webhook, /return new Response[\s\S]*?status:\s*503/,
  "payment webhook must remain unavailable until provider signature verification is implemented");

console.log("WhipSub transaction-confirmation security and fail-closed contract passed.");
