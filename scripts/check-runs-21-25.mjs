import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const app = read("public/app.js");
const html = read("public/index.html");
const createOrder = read("supabase/functions/create-order/index.ts");
const webhook = read("supabase/functions/payment-webhook/index.ts");
const admin = read("supabase/functions/admin-update-order/index.ts");
const vtu = read("supabase/functions/vtuagent-data-plans/index.ts");
const adapter = read("SUPPLIER_ADAPTER_ARCHITECTURE.md");
const receipts = read("supabase/migrations/202612090008_trusted_receipt_creation.sql");
const receiptTests = read("supabase/tests/customer_receipt_access.test.sql");
const referralSignup = read("supabase/migrations/202612230004_referral_code_signup.sql");
const referralCredit = read("supabase/migrations/202612230003_referral_reward_credit.sql");
const referralSignupTests = read("supabase/tests/referral_code_signup.test.sql");
const referralCreditTests = read("supabase/tests/referral_reward_credit.test.sql");

const docs = [
  ["RUN21_RECEIPT_DELIVERY_GATE.md", /verified payment/i],
  ["RUN22_REFERRAL_REWARD_GATE.md", /₦50 \(5,000 kobo\)/],
  ["RUN23_VTUAGENT_PURCHASE_FULFILMENT_GATE.md", /PURCHASE ADAPTER NOT IMPLEMENTED/i],
  ["RUN24_TV_ELECTRICITY_PROVIDER_GATE.md", /NO VERIFIED TV OR ELECTRICITY SUPPLIER INTEGRATION/i],
  ["RUN25_AIRTIME_TO_CASH_GATE.md", /5–15% fee range is a proposal only/i]
];
for (const [path, pattern] of docs) {
  const doc = read(path);
  assert.match(doc, pattern, path + " must document its approved scope");
  assert.match(doc, /disabled|unavailable|NOT ACTIVATED|not implemented/i,
    path + " must state its release boundary");
}

// Run 21: trusted receipt source, immutable/idempotent creation, customer-only read and safe PDF/share.
assert.match(receipts, /linked_order\.payment_verified_at/);
assert.match(receipts, /linked_order\.supplier_delivered_at/);
assert.match(receipts, /linked_order\.status <> 'successful'/);
assert.match(receipts, /on conflict \(order_id\) do nothing/);
assert.match(receipts, /Existing receipt does not match the verified order evidence/);
assert.match(receipts, /grant execute[\s\S]*to service_role/i);
assert.match(receiptTests, /retry returns the same receipt/);
assert.match(receiptTests, /unpaid order cannot receive a receipt/);
assert.match(receiptTests, /paid order without supplier delivery cannot receive a receipt/);
assert.match(receiptTests, /another customer cannot read someone else receipt/);
assert.match(app, /function receiptMarkup\(receipt\)/);
assert.match(app, /escapeHtml\(receipt\.receipt_number/);
assert.match(app, /Print \/ Save PDF/);
assert.match(app, /Share on WhatsApp/);
assert.match(app, /from\("customer_receipts"\)[\s\S]*?\.select\(/);
const receiptRead = app.slice(app.indexOf("async function loadReceipts"), app.indexOf("async function loadAccountActivity"));
assert.doesNotMatch(receiptRead, /\.(?:insert|upsert|update|delete)\s*\(/);
const shareStart = app.indexOf("const shareText = [");
const shareEnd = app.indexOf("].join", shareStart);
assert.ok(shareStart >= 0 && shareEnd > shareStart);
const shareText = app.slice(shareStart, shareEnd);
assert.match(shareText, /receipt\.receipt_number/);
assert.doesNotMatch(shareText, /customer_reference|supplier_reference/);

// Run 22: fixed reward amount, qualifying successful referred order, self-referral and server-only credit.
assert.match(referralCredit, /amount_kobo = 5000/);
assert.match(referralCredit, /order_row\.user_id <> reward_row\.referred_user_id/);
assert.match(referralCredit, /order_row\.status <> 'successful'/);
assert.match(referralCredit, /reward_row\.referrer_user_id = reward_row\.referred_user_id/);
assert.match(referralCredit, /referral-reward:/);
assert.match(referralCredit, /grant execute[\s\S]*to service_role/i);
assert.match(referralSignup, /referrer_id <> new\.id/);
assert.match(referralSignup, /on conflict \(referred_user_id\) do nothing/);
assert.match(referralSignupTests, /customers cannot create or change referral codes directly/);
assert.match(referralCreditTests, /browser roles cannot credit referral rewards/);
assert.match(referralCreditTests, /browser roles have no wallet mutation policies/);

// Run 23: catalogue GET only; no supplier purchase, no checkout, no unverified retry.
assert.match(vtu, /req\.method !== "GET"/);
assert.match(vtu, /method: "GET"/);
assert.match(vtu, /mode: "read_only_catalogue_check"/);
assert.match(vtu, /purchaseOperationsPerformed: false/);
assert.match(vtu, /https:\/\/api\.vtuagent\.com\/v1\/data\/plans/);\nassert.doesNotMatch(vtu, /method: "POST"/i);
assert.match(adapter, /timeout after submission is an unknown outcome/i);
assert.match(adapter, /Never automatically submit the same paid order to a second supplier/i);
assert.match(adapter, /Supplier adapter runtime: \*\*NOT IMPLEMENTED\./);
assert.match(createOrder, /VENDING_NOT_CONFIGURED/);
assert.match(webhook, /WEBHOOK_NOT_CONFIGURED/);

// Run 24: no TV/electricity provider or collection flow is represented as active.
for (const service of ["TV subscriptions", "Electricity bills"]) {
  const i = app.indexOf('"' + service + '":[');
  assert.ok(i >= 0, service + " information entry must exist");
  const end = app.indexOf("],", i);
  const entry = app.slice(i, end > i ? end + 2 : i + 700);
  assert.match(entry, /Coming soon/);
  assert.match(entry, /No .*details are collected now|No meter details are collected now/i);
}
assert.match(html, /DStv, GOtv and StarTimes/);
assert.match(html, /KEDCO, AEDC, IBEDC/);
assert.match(createOrder, /VENDING_NOT_CONFIGURED/);

// Run 25: airtime-to-cash remains unavailable and payout credentials stay inaccessible.
const cashIndex = app.indexOf('"Airtime to cash":[');
assert.ok(cashIndex >= 0);
const cashEnd = app.indexOf("],", cashIndex);
const cashEntry = app.slice(cashIndex, cashEnd > cashIndex ? cashEnd + 2 : cashIndex + 700);
assert.match(cashEntry, /Not activated/);
assert.match(cashEntry, /No phone number, bank account or payout details are requested/);
assert.match(html, /Airtime to cash/);
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED/);
assert.match(read("supabase/migrations/202612090012_lock_payout_account_access.sql"), /revoke all[\s\S]*from public, anon, authenticated/i);
assert.match(read("PAYOUT_ACCOUNT_ENCRYPTION_PLAN.md"), /DESIGN ONLY \/ NOT IMPLEMENTED/i);
assert.match(read("PAYOUT_ACCOUNT_ENCRYPTION_PLAN.md"), /Keep all payout and withdrawal operations disabled/i);

console.log("WhipSub Runs 21–25 contracts passed: verified receipts, referral safeguards, read-only VTUAgent boundary, TV/electricity availability and airtime-to-cash risk controls. No financial operations activated.");
