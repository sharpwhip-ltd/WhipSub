import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(path, "utf8");
const migration = read("supabase/migrations/202612290001_run7_trusted_receipt_referral_eligibility.sql");
const receiptTests = read("supabase/tests/customer_receipt_access.test.sql");
const referralTests = read("supabase/tests/referral_reward_credit.test.sql");
const eligibilityTests = read("supabase/tests/referral_reward_eligibility.test.sql");
const worker = read("public/sw.js");
const workerTests = read("scripts/check-service-worker-contract.mjs");
const compat = read("public/whipsub-compat.css");
const accessibility = read("scripts/check-accessibility-contract.mjs");
const workflow = read(".github/workflows/whipsub-branch-checks.yml");
const handover = read("RUNS8_10_SECURITY_ACCESSIBILITY_HANDOVER.md");

for (const name of ["validate_customer_receipt_order", "create_customer_receipt", "qualify_referral_reward"]) {
  assert.ok(migration.includes("create or replace function public." + name), "Run 7 migration must define " + name);
}
assert.equal((migration.match(/set search_path = ''/g) || []).length, 3,
  "all three Run 7 SECURITY DEFINER routines must use an empty search_path");
assert.match(migration, /revoke all on table public\.customer_receipts[\s\S]*?from public, anon, authenticated, service_role/);
assert.match(migration, /revoke all on table public\.referral_rewards[\s\S]*?from public, anon, authenticated, service_role/);
assert.match(migration, /revoke all on table public\.wallets, public\.wallet_ledger[\s\S]*?from public, anon, authenticated, service_role/);
assert.match(migration, /grant select on table public\.wallets, public\.wallet_ledger[\s\S]*?to authenticated, service_role/);
assert.match(receiptTests, /select plan\(20\)/);
assert.match(receiptTests, /no direct receipt mutation or table-control privileges/);
assert.match(referralTests, /select plan\(14\)/);
assert.match(referralTests, /no direct referral mutation or table-control privileges/);
assert.match(referralTests, /wallet and ledger changes require a separately reviewed trusted write path/);
assert.match(eligibilityTests, /search_path=""/);

assert.match(worker, /whipsub-shell-v21/);
assert.match(worker, /const cacheKey = new URL\(url\.pathname, self\.location\.origin\)\.toString\(\)/);
assert.match(worker, /cache\.put\(cacheKey, response\.clone\(\)\)/);
assert.match(worker, /cache\.match\(cacheKey\)/);
assert.match(workerTests, /app\.js\?v=run20/);
assert.match(workerTests, /versioned public assets must resolve from their normalized offline cache entry/);
assert.match(workerTests, /versioned stylesheet URLs must resolve from their normalized offline cache entry/);

assert.match(compat, /:where\(a,button,input,select,textarea,summary/);
assert.match(compat, /\.filter-chip\{min-height:44px\}/);
assert.match(compat, /\.mobile-nav a\{min-width:44px;min-height:44px/);
assert.match(accessibility, /device width and a stable initial scale/);
assert.match(accessibility, /44px touch-target baseline/);
assert.match(workflow, /Check Runs 8–10 mobile, database and handover safeguards/);
assert.match(handover, /PRODUCTION SUPABASE WAS NOT CHANGED/);
assert.match(handover, /Payment, supplier purchase, wallet credit and payout remain disabled/);

console.log("Runs 8–10 contract passed: PWA offline versioning, keyboard/touch accessibility, strict database grants, empty SECURITY DEFINER search paths and production boundary.");
