import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const html = read("public/index.html");
const createOrder = read("supabase/functions/create-order/index.ts");
const paymentWebhook = read("supabase/functions/payment-webhook/index.ts");
const adminUpdate = read("supabase/functions/admin-update-order/index.ts");
const core = read("supabase/migrations/202612050001_whipsub_core.sql");
const ledger = read("supabase/migrations/202612090003_financial_ledger.sql");
const orderGuards = read("supabase/migrations/202612090004_order_verification_guards.sql");
const providerEvents = read("supabase/migrations/202612090005_provider_event_processing.sql");
const financeOps = read("supabase/migrations/202612090006_finance_operations.sql");
const financeTests = read("supabase/tests/financial_controls.test.sql");

// Customer wallet remains visibly inactive; never display a fabricated balance or offer funding.
assert.match(html, /id="walletBalance">Not activated/);
assert.match(html, /Wallet funding and withdrawals are disabled/);
assert.doesNotMatch(html, /id="(?:fundWallet|addFunds|withdrawFunds|walletTopUp)"/i);

// Payment and order endpoints must stay closed until adult account-holder/provider release gates.
assert.match(createOrder, /supabase\.auth\.getUser\(\)/);
assert.match(createOrder, /VENDING_NOT_CONFIGURED[\s\S]*?503/);
assert.match(paymentWebhook, /WEBHOOK_NOT_CONFIGURED[\s\S]*?503/);
assert.match(adminUpdate, /ADMIN_FLOW_NOT_CONFIGURED[\s\S]*?503/);
for (const [name, source] of [["payment-webhook", paymentWebhook], ["admin-update-order", adminUpdate]]) {
  assert.doesNotMatch(source, /fetch\s*\(|\.insert\s*\(|\.update\s*\(|\.rpc\s*\(/,
    name + " must not call providers or mutate financial records while disabled");
}

// Wallet records have non-negative balances and unique, positive ledger entries.
assert.match(core, /balance_kobo bigint not null default 0 check \(balance_kobo >= 0\)/);
assert.match(core, /amount_kobo bigint not null check \(amount_kobo > 0\)/);
assert.match(core, /reference text not null unique/);

// Double-entry journals are idempotent and append-only; trusted server role only.
assert.match(ledger, /idempotency_key text not null unique/);
assert.match(ledger, /financial_journal_source_event_unique/);
assert.match(ledger, /financial_journal_entries_immutable/);
assert.match(ledger, /financial_journal_lines_immutable/);
assert.match(ledger, /on conflict \(idempotency_key\) do nothing/);
assert.match(ledger, /grant execute on function public\.post_financial_journal[\s\S]*?to service_role/);
assert.match(financeTests, /customers cannot post financial journals/);
assert.match(financeTests, /both journal tables have append-only mutation guards/);

// Order evidence and provider events have duplicate protection and trusted server-only processing.
assert.match(orderGuards, /orders_payment_provider_reference_unique/);
assert.match(orderGuards, /orders_supplier_reference_unique/);
assert.match(providerEvents, /unique\(provider, event_id\)/);
assert.match(providerEvents, /grant execute on function public\.claim_provider_event[\s\S]*?to service_role/);
assert.match(providerEvents, /grant execute on function public\.complete_provider_event[\s\S]*?to service_role/);
assert.match(financeOps, /idempotency_key text not null unique/);
assert.match(financeOps, /finance_operations_settlement_event_unique/);
assert.match(financeOps, /grant execute on function public\.confirm_finance_operation_settlement[\s\S]*?to service_role/);

console.log("WhipSub Run 3 foundation checks passed: wallet schema and ledger controls are present; all customer payment, webhook, purchase and payout operations remain disabled.");
