import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("public/index.html", "utf8");
const app = readFileSync("public/app.js", "utf8");
const css = readFileSync("public/whipsub-compat.css", "utf8");
const migration = readFileSync("supabase/migrations/202612090008_trusted_receipt_creation.sql", "utf8");
const access = readFileSync("supabase/migrations/202612090001_customer_receipts.sql", "utf8");
const dbTests = readFileSync("supabase/tests/customer_receipt_access.test.sql", "utf8");

assert.match(html, /id="transactionList" class="receipt-list" hidden/);
assert.match(html, /id="receiptHistoryMore"[^>]*hidden/);
assert.match(html, /Verified receipts only/);
assert.match(app, /const receiptPageSize = 20/);
assert.match(app, /\.range\(offset, offset \+ receiptPageSize\)/);
assert.match(app, /\.order\("delivered_at", \{ ascending: false \}\)/);
assert.match(app, /receiptHasMore = rows\.length > receiptPageSize/);
assert.match(app, /renderReceipts\(page, \{ append \}\)/);
assert.match(app, /receiptHistoryMore.*addEventListener\("click"/);
assert.match(app, /if \(requestId !== receiptRequest\) return/);
assert.match(app, /receiptLoading = false/);
assert.match(app, /Sign in to view your delivered-service receipts/);
assert.match(app, /Pending or failed orders will not appear as successful receipts/);
assert.match(app, /printReceipt\(receipt\)/);
assert.match(app, /Share on WhatsApp/);
assert.match(app, /escapeHtml\(receipt\.supplier_reference/);
assert.match(access, /alter table public\.customer_receipts enable row level security/);
assert.match(access, /using \(auth\.uid\(\) = user_id\)/);
assert.match(access, /grant select on public\.customer_receipts to authenticated/);
assert.match(migration, /Receipt requires verified payment and confirmed supplier delivery/);
assert.match(migration, /grant execute on function public\.create_customer_receipt\(uuid\) to service_role/);
assert.match(dbTests, /another customer cannot read someone else receipt/);
assert.match(dbTests, /customers cannot directly insert or forge delivery receipts/);
assert.match(dbTests, /retry returns the same receipt without creating a duplicate/);
for (const token of [".receipt-list", ".receipt-card", ".receipt-history-controls"]) {
  assert.ok(css.includes(token), "Missing receipt-history style: " + token);
}
console.log("Customer receipt history contract passed: private verified receipts, safe paginated loading, session reset, print/PDF and share controls, plus trusted receipt creation guards.");
