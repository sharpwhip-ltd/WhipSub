import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const html = read("public/index.html");
const app = read("public/app.js");
const config = read("public/config.js");
const css = read("public/styles.css");
const compatCss = read("public/whipsub-compat.css");
const createOrder = read("supabase/functions/create-order/index.ts");
const webhook = read("supabase/functions/payment-webhook/index.ts");
const admin = read("supabase/functions/admin-update-order/index.ts");
const deploy = read(".github/workflows/deploy.yml");
const readiness = read("PRODUCTION_READINESS.md");
const payoutPlan = read("PAYOUT_ACCOUNT_ENCRYPTION_PLAN.md");
const payoutAccess = read("supabase/migrations/202612090012_lock_payout_account_access.sql");
const payoutTests = read("supabase/tests/payout_account_privacy.test.sql");
const orderGuards = read("supabase/migrations/202612090011_order_event_chronology.sql");
const orderTests = read("supabase/tests/order_verification_guards.test.sql");
const transactionAuth = read("supabase/migrations/202612090010_customer_transaction_auth.sql");
const transactionConsume = read("supabase/migrations/202612090013_atomic_transaction_consumption.sql");
const transactionConsumeTests = read("supabase/tests/transaction_confirmation_consumption.test.sql");

// Preserve the six customer-facing dashboard improvements and the existing Supabase auth wiring.
assert.match(html, /<section class="welcome-row" id="dashboard"/i);
assert.match(css + compatCss, /--gold:\s*#d8b56d/i);
assert.match(css + compatCss, /\.welcome-row[\s\S]*?linear-gradient/i);
const grid = html.match(/<div class="service-grid"[^>]*>([\s\S]*?)<\/section>/i);
assert.ok(grid, "service catalogue grid must exist");
const cards = [...grid[1].matchAll(/<article class="service-card"([\s\S]*?)<\/article>/gi)];
assert.equal(cards.length, 16, "all proposed service cards must remain present");
for (const [index, [, card]] of cards.entries()) {
  assert.match(card, /class="service-icon"/i, `service card ${index + 1} must have a visible icon`);
  assert.match(card, /Coming soon|Not activated/i, `service card ${index + 1} must not imply an active service`);
}
assert.match(html, /WHIPSUB WALLET[\s\S]*?Not activated[\s\S]*?Wallet funding and withdrawals are disabled/i);
assert.match(html, /id="activity"[\s\S]*?id="transactionList"/i);
assert.match(html, /id="account"[\s\S]*?id="accountEmail"/i);
assert.match(html, /<nav class="mobile-nav"[\s\S]*?href="#account"/i);

assert.match(html, /id="guestBrowsePanel"/);
assert.match(html, /id="startGuestBrowse"/);
assert.match(html, /id="endGuestBrowse"/);
assert.match(html, /30 minutes of inactivity/i);
assert.ok(app.includes("const guestIdleLimitMs = 30 * 60 * 1000"));
assert.ok(app.includes("sessionStorage.setItem(guestSessionKey"));
assert.ok(app.includes("sessionStorage.removeItem(guestSessionKey"));
assert.ok(app.includes("clearGuestBrowse("));
assert.match(html, /does not unlock supplier plans, account data, saved orders, wallet functions or purchases/i);
assert.ok(compatCss.includes(".guest-browse-panel"));
assert.match(read("public/sw.js"), /whipsub-shell-v21/);
assert.match(compatCss, /@media\s*\(max-width:\s*680px\)[\s\S]*?\.mobile-nav\{display:flex\}/i);
for (const id of ["authOpen", "heroAuth", "accountSignIn", "authDialog", "authForm"]) {
  assert.match(html, new RegExp(`id="${id}"`));
}
assert.match(config, /sb_publishable_/);
assert.doesNotMatch(config, /service_role|secret|private_key/i);

// Financial release boundary remains closed until approved providers and adult-owner release checks.
assert.match(createOrder, /VENDING_NOT_CONFIGURED[\s\S]*?503/);
assert.match(webhook, /WEBHOOK_NOT_CONFIGURED[\s\S]*?503/);
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED[\s\S]*?503/);
assert.match(deploy, /branches:\s*\["main"\]/);
assert.match(deploy, /if:\s*github\.ref == 'refs\/heads\/main'/);
assert.match(readiness, /NOT PRODUCTION READY/i);
assert.match(readiness, /customer-facing website shell is published; keep all financial operations disabled/i);

assert.match(payoutAccess, /revoke all[\s\S]*?from public, anon, authenticated/i);
assert.match(payoutAccess, /grant[\s\S]*?to service_role/i);
assert.match(payoutTests, /cannot read bank-account records/i);
assert.match(readiness, /PAYOUT_ACCOUNT_ENCRYPTION_PLAN\.md/);
assert.match(payoutPlan, /DESIGN ONLY \/ NOT IMPLEMENTED/i);
assert.match(payoutPlan, /still contains plaintext/i);
assert.match(payoutPlan, /Keep all payout and withdrawal operations disabled/i);
assert.match(orderGuards, /Verified payment evidence is immutable[\s\S]*?Confirmed supplier delivery evidence is immutable/i);
assert.match(orderGuards, /supplier_delivered_at < new.payment_verified_at/i);
assert.match(orderTests, /cannot be swapped[\s\S]*?cannot be rewritten/i);
assert.match(transactionAuth, /pin_hash like[\s\S]*?webauthn_public_key/i);
assert.match(transactionConsume, /security definer[\s\S]*?for update[\s\S]*?verified_at[\s\S]*?expires_at[\s\S]*?awaiting_payment[\s\S]*?consumed_at/i);
assert.match(transactionConsume, /revoke all on function[\s\S]*?from public, anon, authenticated[\s\S]*?grant execute[\s\S]*?to service_role/i);
assert.match(transactionConsumeTests, /browser roles cannot consume transaction approvals[\s\S]*?retries cannot create a duplicate order/i);
assert.match(readiness, /152 pgTAP tests across 12 SQL test files passed/i);
assert.match(readiness, /21 SQL migration files and 12 SQL test files/i);
assert.match(readiness, /PR #47 workflow run/i);
assert.match(readiness, /atomic, service-role-only function now consumes a server-verified/i);

// Consequential customer security/account actions use the app-owned accessible dialog.
assert.ok(html.includes('<dialog id="actionConfirmDialog" aria-labelledby="actionConfirmTitle" aria-describedby="actionConfirmDescription"'));
assert.ok(html.includes('id="actionConfirmCancel" type="button" autofocus'));
assert.ok(html.includes('id="actionConfirmAccept"'));
assert.ok(html.includes('href="./whipsub-compat.css?v=run17-support-tracking-1"'));
assert.ok(html.includes('src="./app.js?v=run20-referral-reward-history-1"'));
assert.ok(html.includes('id="dataPlanControls"'));
assert.ok(html.includes('id="dataPlanSearch"'));
assert.ok(html.includes('id="dataPlanFilters"'));
assert.ok(html.includes('id="dataPlanEmpty"'));
assert.ok(html.includes('id="dataCatalogueResults"'));
assert.doesNotMatch(html, /dataPlanHighlights|Featured MTN and Airtel/);
assert.ok(app.includes("function renderDataPlans(plans, diagnostics = {})"));
assert.ok(app.includes("const groups = new Map()"));
assert.ok(app.includes('item.className = "data-plan-item"'));
assert.doesNotMatch(app, /renderFeaturedDataPlans|dataPlanHighlights|data-plan-highlight/);
assert.ok(app.includes("function applyDataPlanFilters()"));
assert.ok(app.includes("function renderDataPlanFilters()"));
assert.ok(app.includes("Validity not supplied by VTUAgent"));
assert.ok(app.includes("diagnostics.validityFieldTypeCounts"));
assert.ok(app.includes("Missing validity is not estimated"));
assert.ok(html.includes("DStv, GOtv and StarTimes"));
assert.ok(html.includes("KEDCO, AEDC, IBEDC"));
assert.ok(html.includes("No verified supplier integration is configured for this service"));
assert.ok(html.includes("This page collects no bank or phone details"));
assert.ok(css.includes(".provider-readiness-grid"));
assert.ok(css.includes(".data-plan-filters"));
assert.ok(compatCss.includes("#actionConfirmDialog") && compatCss.includes(".action-confirm-actions"));
assert.ok(app.includes('function confirmAction({ title, description, confirmLabel = "Continue" })'));
assert.ok(app.includes("dialog.showModal()"));
assert.ok(app.includes('$("actionConfirmDialog").addEventListener("close"'));
assert.ok(app.includes('title: "Remove authenticator?"') && app.includes("At least one other verified authenticator must remain."));
assert.ok(app.includes('title: "Request account deletion?"') && app.includes("will not be deleted immediately."));
assert.ok(!app.includes("window.confirm("), "native browser confirmation dialogs must not be used");

assert.ok(html.includes('id="pwaInstallButton"'));
assert.ok(html.includes('id="connectionNotice"'));
assert.ok(html.includes('id="pwaInstallStatus"'));
assert.ok(html.includes('id="pwaUpdateNotice"'));
assert.ok(html.includes('id="pwaUpdateReload"'));
assert.ok(html.includes("A WhipSub update is ready."));
assert.ok(app.includes("beforeinstallprompt"));
assert.ok(app.includes("Add to Home screen"));
assert.ok(app.includes('addEventListener("online", updateConnectionNotice)'));
assert.ok(app.includes('addEventListener("offline", updateConnectionNotice)'));
assert.ok(app.includes('addEventListener("appinstalled"'));
assert.ok(app.includes('addEventListener("controllerchange"'));
assert.ok(app.includes('if (!hadController || updateNoticeShown) return;'));
assert.ok(app.includes("window.location.reload()"));
assert.ok(app.includes("const hadController = Boolean(navigator.serviceWorker.controller)"));
assert.ok(html.includes("A WhipSub update is ready."));
const pwaWorkerSource = read("public/sw.js");
assert.ok(pwaWorkerSource.includes("whipsub-shell-v21"));
assert.ok(pwaWorkerSource.includes("Dynamic same-origin pages and API responses may contain private data: never cache them"));

console.log("WhipSub dashboard, mobile navigation, transaction approval consumption and production release-boundary contracts passed; financial operations remain disabled.");
