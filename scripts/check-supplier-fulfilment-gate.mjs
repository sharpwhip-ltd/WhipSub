import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const catalogue = read("supabase/functions/vtuagent-data-plans/index.ts");
const architecture = read("SUPPLIER_ADAPTER_ARCHITECTURE.md");
const spec = read("SUPPLIER_FULFILMENT_GATE.md");

assert.ok(catalogue.includes('req.method !== "GET"'), "supplier catalogue must remain GET-only");
assert.ok(catalogue.includes('method: "GET"'), "catalogue must use supplier GET only");
assert.ok(catalogue.includes("https://api.vtuagent.com/v1/data/plans"), "catalogue must be limited to documented plan retrieval");
assert.ok(catalogue.includes('mode: "read_only_catalogue_check"'), "catalogue response must declare read-only mode");
assert.ok(catalogue.includes("purchaseOperationsPerformed: false"), "catalogue must explicitly report no purchase operation");
for (const forbidden of ['method: "POST"', "/purchase", "/order", "wallet/debit", "create-order"]) {
  assert.ok(!catalogue.includes(forbidden), "catalogue must not implement supplier write operation: " + forbidden);
}
assert.ok(architecture.includes("Supplier adapter runtime: **NOT IMPLEMENTED."), "supplier write adapter must remain unimplemented");
assert.ok(architecture.includes("A provider timeout after submission is an unknown outcome"), "timeouts must be treated as unknown");
assert.ok(architecture.includes("Never automatically submit the same paid order to a second supplier"), "unknown outcomes must not trigger duplicate failover");
assert.ok(architecture.includes("Only `fulfilled` may produce a successful customer receipt"), "receipt must require final fulfilment");
for (const required of ["stable idempotency key bound to the order and supplier operation", "original supplier", "reconciliation_required", "authoritative final completion evidence", "Run 20 — supplier-fulfilment gate"]) {
  assert.ok(spec.includes(required), "missing supplier safety requirement: " + required);
}
assert.ok(spec.includes("NO SUPPLIER PURCHASES"), "supplier purchases must remain disabled");

console.log("Run 20 supplier-fulfilment gate passed: only the authenticated read-only catalogue exists; supplier writes, fulfilment and receipts remain disabled.");
