import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("public/index.html", "utf8");
const app = readFileSync("public/app.js", "utf8");
const ownerStart = html.indexOf('<section class="owner-section" id="ownerDashboard"');
const ownerEnd = html.indexOf("</section>", ownerStart);
assert.ok(ownerStart >= 0 && ownerEnd > ownerStart, "owner dashboard section must exist");
const owner = html.slice(ownerStart, ownerEnd);
const financialStart = owner.indexOf('<div id="ownerFinancialArea"');
const monthlyIndex = owner.indexOf('id="ownerMonthlyActivity"');
const notificationsIndex = owner.indexOf('<div class="owner-notifications">');
assert.ok(financialStart >= 0 && monthlyIndex > financialStart && monthlyIndex < notificationsIndex,
  "monthly financial activity must remain inside the owner/finance-only financial area");

const loaderStart = app.indexOf("async function loadOwnerDashboard(session)");
const loaderEnd = app.indexOf("async function refreshSession()", loaderStart);
assert.ok(loaderStart >= 0 && loaderEnd > loaderStart, "owner dashboard loader must exist");
const loader = app.slice(loaderStart, loaderEnd);
const roleLookup = loader.indexOf("let roleResult;");
assert.ok(roleLookup > 0, "owner role lookup must exist");
for (const id of ["ownerDailyActivity", "ownerMonthlyActivity", "ownerNotificationList"]) {
  const clearIndex = loader.indexOf('$("' + id + '").replaceChildren();');
  assert.ok(clearIndex >= 0 && clearIndex < roleLookup,
    id + " must be cleared before the next account/role is checked");
}
const mfaGate = loader.indexOf('currentLevel !== "aal2"');
const financialQuery = loader.indexOf('from("owner_financial_summary")');
const notificationQuery = loader.indexOf('from("owner_notifications")');
assert.ok(mfaGate >= 0 && financialQuery > mfaGate && notificationQuery > mfaGate,
  "private financial and notification queries must follow successful MFA verification");
console.log("WhipSub owner/finance DOM isolation and stale-data clearing contract passed.");
