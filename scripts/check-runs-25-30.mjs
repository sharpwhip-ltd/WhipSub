import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const docs = [
  ["RUN25_AIRTIME_TO_CASH_GATE.md", /NOT ACTIVATED/i],
  ["RUN26_REFUND_REVIEW_GATE.md", /no refund execution is activated/i],
  ["RUN27_SUPPORT_DISPUTE_GATE.md", /Staff replies and dispute resolution actions are not implemented/i],
  ["RUN28_ACCOUNT_PRIVACY_GATE.md", /Immediate account deletion is not implemented/i],
  ["RUN29_OWNER_RECONCILIATION_GATE.md", /No withdrawal authorisation or live bank balance/i],
  ["RUN30_PRODUCTION_RELEASE_GATE.md", /NOT APPROVED FOR FINANCIAL PRODUCTION/i]
];
for (const [path, pattern] of docs) {
  const doc = read(path);
  assert.match(doc, pattern, path + " must state its scope");
  assert.match(doc, /Release decision:/i, path + " must state a release decision");
}

const app = read("public/app.js");
const html = read("public/index.html");
const admin = read("supabase/functions/admin-update-order/index.ts");
const finance = read("supabase/migrations/202612090006_finance_operations.sql");
const reconciliation = read("supabase/migrations/202612090007_financial_event_reconciliation.sql");
const payoutAccess = read("supabase/migrations/202612090012_lock_payout_account_access.sql");
const payoutPlan = read("PAYOUT_ACCOUNT_ENCRYPTION_PLAN.md");
const readiness = read("PRODUCTION_READINESS.md");
const supportTests = read("supabase/tests/support_ticket_guards.test.sql");
const payoutTests = read("supabase/tests/payout_account_privacy.test.sql");

// Run 25: airtime-to-cash remains unavailable and bank details are not collected.
const cashIndex = app.indexOf('"Airtime to cash":[');
assert.ok(cashIndex >= 0);
const cashEnd = app.indexOf("],", cashIndex);
const cashEntry = app.slice(cashIndex, cashEnd > cashIndex ? cashEnd + 2 : cashIndex + 700);
assert.match(cashEntry, /Not activated/);
assert.match(cashEntry, /No phone number, bank account or payout details are requested/);
assert.match(html, /Airtime to cash/);
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED/);

// Run 26: refund request/review requires independent reviewer and verified settlement evidence.
assert.match(finance, /A different authorised reviewer must approve or reject the request/);
assert.match(finance, /Settlement requires an approved request and verified settlement evidence/);
assert.match(finance, /settlement_event_receipt_id/);
assert.match(finance, /idempotency_key text not null unique/);
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED/);

// Run 27: support access is scoped; staff queue does not imply replies or financial authority.
assert.match(supportTests, /support tickets retain row-level security/i);
assert.match(supportTests, /customers cannot change or delete ticket workflow records/i);
assert.match(readiness, /staff replies are not implemented/i);
assert.match(readiness, /MFA\/AAL2/i);

// Run 28: deletion is a review request; no client-side destructive account operation.
assert.match(html, /Request account deletion/i);
assert.match(html, /does not immediately delete your account or remove records that must be retained by law/i);
assert.match(html, /Request account deletion/i);

// Run 29: reconciliation is matching aid only and payout data remains protected.
assert.match(reconciliation, /event_without_journal/);
assert.match(reconciliation, /journal_without_event/);
assert.match(reconciliation, /does not establish bank settlement or withdrawable cash/i);
assert.match(payoutAccess, /revoke all[\s\S]*from public, anon, authenticated/i);
assert.match(payoutTests, /cannot read bank-account records/i);
assert.match(payoutPlan, /DESIGN ONLY \/ NOT IMPLEMENTED/i);

// Run 30: all live money movement remains fail-closed; release docs disclose the no-go.
assert.match(read("supabase/functions/create-order/index.ts"), /VENDING_NOT_CONFIGURED/);
assert.match(read("supabase/functions/payment-webhook/index.ts"), /WEBHOOK_NOT_CONFIGURED/);
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED/);
assert.match(readiness, /NOT PRODUCTION READY/i);
assert.match(readiness, /Do not accept customer funds or enable money movement/i);
assert.match(payoutPlan, /Keep all payout and withdrawal operations disabled/i);

console.log("WhipSub Runs 25–30 contracts passed: airtime-to-cash, refund review, support disputes, account privacy, owner reconciliation and production release boundaries. No financial operations activated.");
