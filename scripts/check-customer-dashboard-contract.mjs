import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync("public/index.html", "utf8");
const app = fs.readFileSync("public/app.js", "utf8");
const css = fs.readFileSync("public/whipsub-compat.css", "utf8");

const requiredIds = [
  "account", "customerAccountTitle", "accountState", "accountStatusMark",
  "accountEmail", "accountVerification", "accountSecurityPanel",
  "accountPasswordReset", "accountSecurityStatus", "profileForm",
  "profileFullName", "profileNameError", "profileUnavailableNote",
  "referralArea", "myReferralCode", "accountPrivacyDetails",
  "requestAccountDeletion", "accountDeletionStatus", "accountMessage"
];
for (const id of requiredIds) assert.match(html, new RegExp('id="' + id + '"'), "Missing account control: " + id);
const idCounts = [...html.matchAll(/\bid="([^"]+)"/g)].reduce((counts, match) => {
  counts[match[1]] = (counts[match[1]] || 0) + 1;
  return counts;
}, {});
for (const [id, count] of Object.entries(idCounts)) assert.equal(count, 1, "Duplicate HTML id: " + id);
assert.match(html, /<form id="profileForm"[^>]*novalidate/i);
assert.match(html, /for="profileFullName"/);
assert.match(html, /aria-describedby="profileNameHelp profileNameError"/);
assert.match(html, /<details[^>]*id="accountPrivacyDetails"/);
assert.match(html, /role="status" aria-live="polite"/);

assert.match(app, /client\.from\("profiles"\)[\s\S]{0,240}\.eq\("id", session\.user\.id\)/);
assert.match(app, /client\.auth\.resetPasswordForEmail\(session\.user\.email/);
assert.match(app, /passwordResetInProgress/);
assert.match(app, /setAttribute\("aria-invalid", "true"\)/);
assert.match(app, /profileNameError/);
assert.match(app, /client\.from\("account_deletion_requests"\)[\s\S]{0,260}\.insert\(/);
assert.match(app, /This submits a request for review\. Your account will not be deleted immediately/);
assert.doesNotMatch(app, /client\.from\("profiles"\)[\s\S]{0,300}\.delete\(/);
assert.doesNotMatch(app, /client\.from\("account_deletion_requests"\)[\s\S]{0,300}\.delete\(/);
for (const token of [".account-settings-grid", ".account-status-mark.is-verified", ".account-field-error", ":focus-visible", "prefers-reduced-motion"]) assert.ok(css.includes(token), "Missing account style: " + token);
console.log("Customer dashboard contract passed: profile, account security, deletion-request boundary, unique IDs, feedback and responsive styles.");
