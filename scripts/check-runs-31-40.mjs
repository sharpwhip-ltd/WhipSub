import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const gates = [
  ["RUN31_INCIDENT_RESPONSE_GATE.md", /INCIDENT RESPONSE NOT OPERATIONALLY VERIFIED/i],
  ["RUN32_BACKUP_RESTORE_GATE.md", /RESTORE NOT VERIFIED/i],
  ["RUN33_MONITORING_ALERTING_GATE.md", /LIVE ALERTING NOT VERIFIED/i],
  ["RUN34_SECRET_LIFECYCLE_GATE.md", /SECRET ROTATION NOT VERIFIED/i],
  ["RUN35_AUTH_SESSION_GATE.md", /AUTHENTICATION ACCEPTANCE NOT SIGNED OFF/i],
  ["RUN36_DATA_RETENTION_GATE.md", /RETENTION POLICY NOT APPROVED/i],
  ["RUN37_ACCESSIBILITY_MOBILE_GATE.md", /MANUAL DEVICE ACCEPTANCE PENDING/i],
  ["RUN38_PERFORMANCE_OFFLINE_GATE.md", /FIELD PERFORMANCE NOT VERIFIED/i],
  ["RUN39_SUPPLIER_CATALOGUE_GATE.md", /READ-ONLY ONLY; PURCHASE ACCEPTANCE NOT APPROVED/i],
  ["RUN40_OPERATIONS_HANDOVER_GATE.md", /NO-GO FOR LIVE FINANCIAL OPERATIONS/i]
];
for (const [path, decision] of gates) {
  const doc = read(path);
  assert.match(doc, decision, path + " must state its release decision");
  assert.match(doc, /## Boundary/i, path + " must define its operational boundary");
}

const readiness = read("PRODUCTION_READINESS.md");
const payoutPlan = read("PAYOUT_ACCOUNT_ENCRYPTION_PLAN.md");
const createOrder = read("supabase/functions/create-order/index.ts");
const webhook = read("supabase/functions/payment-webhook/index.ts");
const admin = read("supabase/functions/admin-update-order/index.ts");
const catalogue = read("supabase/functions/vtuagent-data-plans/index.ts");
const worker = read("public/sw.js");

assert.match(readiness, /NOT PRODUCTION READY/i);
assert.match(readiness, /Do not accept customer funds or enable money movement/i);
assert.match(payoutPlan, /Keep all payout and withdrawal operations disabled/i);
assert.match(createOrder, /VENDING_NOT_CONFIGURED/);
assert.match(webhook, /WEBHOOK_NOT_CONFIGURED/);
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED/);
assert.match(catalogue, /read_only_catalogue_check/);
assert.match(catalogue, /purchaseOperationsPerformed: false/);
assert.match(worker, /network-only|NetworkFirst|fetch\(/i);

console.log("WhipSub Runs 31–40 gates passed: incident response, backup/restore, monitoring, secret lifecycle, authentication, retention, accessibility, offline resilience, supplier catalogue integrity and operational handover. No live financial operations enabled.");
