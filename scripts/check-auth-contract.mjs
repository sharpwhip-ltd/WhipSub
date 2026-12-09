import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("public/app.js", "utf8");
const html = readFileSync("public/index.html", "utf8");

assert.match(app, /function authErrorMessage\(/, "customer-safe auth error mapper must exist");
for (const phrase of [
  "The email address or password is incorrect.",
  "Please verify your email address before signing in.",
  "Too many attempts. Please wait a little before trying again.",
  "Authentication could not be completed. Please try again."
]) assert.ok(app.includes(phrase), "missing safe customer message: " + phrase);

assert.match(app, /authErrorMessage\(err\)/, "authentication failures must use safe messages");
assert.match(app, /authErrorMessage\(err, "Could not request a verification email/, "verification failures must use safe messages");
assert.doesNotMatch(app, /message\(err\.message/, "raw provider errors must not be shown in the auth dialog");
assert.match(app, /Sign-in status unavailable\./, "session lookup failure must fail closed");
assert.match(app, /await loadReceipts\(null\);[\s\S]*?await loadOwnerDashboard\(null\);/, "session lookup failure must clear private customer and owner data");
assert.match(app, /setAttribute\("aria-busy", "true"\)/, "auth form must announce pending work");
assert.match(app, /removeAttribute\("aria-busy"\)/, "auth form must clear pending state");
assert.match(html, /role="group" aria-label="Choose account access mode"/, "auth mode controls need an accessible group label");
assert.match(html, /id="email"[^>]*aria-describedby="authMessage"/, "email input must reference its status message");
assert.match(html, /id="password"[^>]*aria-describedby="authMessage"/, "password input must reference its status message");
assert.match(html, /id="accountMessage" role="status" aria-live="polite"/, "account status must be announced accessibly");

console.log("WhipSub customer authentication safety contract passed.");
