import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const html = read("public/index.html");
const config = read("public/config.js");
const createOrder = read("supabase/functions/create-order/index.ts");
const webhook = read("supabase/functions/payment-webhook/index.ts");
const admin = read("supabase/functions/admin-update-order/index.ts");
const deploy = read(".github/workflows/deploy.yml");
const readiness = read("PRODUCTION_READINESS.md");
const payoutAccess = read("supabase/migrations/202612090012_lock_payout_account_access.sql");
const payoutTests = read("supabase/tests/payout_account_privacy.test.sql");
const orderGuards = read("supabase/migrations/202612090011_order_event_chronology.sql");
const orderTests = read("supabase/tests/order_verification_guards.test.sql");
const transactionAuth = read("supabase/migrations/202612090010_customer_transaction_auth.sql");

assert.match(html, /WHIPSUB WALLET[\s\S]*?Not activated[\s\S]*?Wallet funding and withdrawals are disabled/i,
  "customer wallet must remain visibly inactive");
const grid = html.match(/<div class="service-grid"[^>]*>([\s\S]*?)<\/section>/i);
assert.ok(grid, "service catalogue grid must exist");
const cards = [...grid[1].matchAll(/<article class="service-card"[\s\S]*?<\/article>/gi)];
assert.equal(cards.length, 16, "all 16 proposed service cards must remain present");
for (const [index, [card]] of cards.entries()) {
  assert.match(card, /Coming soon|Not activated/i, `service card ${index + 1} must not imply an active service`);
}
assert.match(createOrder, /VENDING_NOT_CONFIGURED[\s\S]*?503/, "order creation must remain disabled");
assert.match(webhook, /WEBHOOK_NOT_CONFIGURED[\s\S]*?503/, "payment webhook must remain disabled");
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED[\s\S]*?503/, "admin mutations must remain disabled");
assert.match(config, /sb_publishable_/, "browser config must use a publishable Supabase key");
assert.doesNotMatch(config, /service_role|secret|private_key/i, "browser config must not contain privileged credentials");
assert.match(deploy, /branches:\s*\["main"\]/, "automatic deployment must be restricted to main");
assert.match(deploy, /if:\s*github\.ref == 'refs\/heads\/main'/, "manual deployment must be restricted to main");
assert.match(readiness, /NOT PRODUCTION READY/i, "release documentation must state current production status");
assert.match(readiness, /keep the development branch unpublished and all financial operations disabled/i,
  "release documentation must preserve the no-live-finance boundary");


assert.match(payoutAccess, /revoke all[\\s\\S]*?from public, anon, authenticated/i,
  "payout-account access must be revoked from browser roles");
assert.match(payoutAccess, /grant[\\s\\S]*?to service_role/i,
  "only trusted server role may access payout-account records");
assert.match(payoutTests, /cannot read bank-account records/i,
  "payout privacy regression test must exist");
assert.match(orderGuards, /Verified payment evidence is immutable[\\s\\S]*?Confirmed supplier delivery evidence is immutable/i,
  "payment and supplier evidence must be immutable");
assert.match(orderGuards, /supplier_delivered_at < new.payment_verified_at/i,
  "supplier delivery must not predate payment verification");
assert.match(orderTests, /cannot be swapped[\\s\\S]*?cannot be rewritten/i,
  "order evidence mutation regression tests must exist");
assert.match(transactionAuth, /pin_hash like[\\s\\S]*?webauthn_public_key/i,
  "transaction credential storage must include PIN verifier and passkey public-key fields");
assert.match(readiness, /84 pgTAP assertions pass across six files/i,
  "release documentation must report the verified database test suite");

console.log("WhipSub production release-boundary contract passed; financial operations remain disabled.");
