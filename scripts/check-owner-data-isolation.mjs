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

const financeRoleGate = loader.indexOf('if (roleRow.role === "owner" || roleRow.role === "finance")');
const financeRoleLimit = loader.indexOf('Financial reports are limited to owner and finance roles.');
assert.ok(financeRoleGate >= 0 && financialQuery > financeRoleGate && financeRoleLimit > financialQuery,
  "financial summary queries must be inside the owner/finance-only role branch");
const mfaSuccess = loader.indexOf('await loadOwnerMfaFactors(requestId);');
assert.ok(mfaSuccess >= 0 && notificationQuery > mfaSuccess,
  "owner notifications must load only after successful AAL2 verification");

const rendererStart = app.indexOf("function renderOwnerNotifications(rows)");
const rendererEnd = app.indexOf("function clearOwnerMfaSetup()", rendererStart);
assert.ok(rendererStart >= 0 && rendererEnd > rendererStart, "owner notification renderer must exist");
const renderer = app.slice(rendererStart, rendererEnd);
assert.match(renderer, /title\.textContent = item\.title/);
assert.match(renderer, /messageText\.textContent = item\.message/);
assert.match(renderer, /status\.textContent = item\.verified \? "Verified source" : "Not verified"/);
assert.doesNotMatch(renderer, /\.innerHTML|insertAdjacentHTML/,
  "provider-sourced notification fields must never be inserted as HTML");

console.log("WhipSub owner/finance DOM isolation and stale-data clearing contract passed.");
