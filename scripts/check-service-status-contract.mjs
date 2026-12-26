import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const status = read("public/status.html");
const home = read("public/index.html");
const required = [
  /Website published · Financial services not active/,
  /Authenticated, read-only supplier plan retrieval/,
  /cannot place an order, charge a customer or debit a supplier wallet/,
  /customer purchases and supplier fulfilment are not enabled/,
  /Checkout, wallet funding, wallet debits, refunds and withdrawals remain disabled/,
  /staffed response service and verified public email or phone channel have not been established/,
  /documents remain drafts/,
  /manually maintained information page, not a live uptime monitor/i,
  /reviewed on 26 December 2026/
];
for (const pattern of required) assert.match(status, pattern, "service status page must retain accurate disclosure: " + pattern);
assert.match(status, /script-src 'none'; connect-src 'none'/, "status page must remain static and unable to make network requests");
assert.match(status, /<main[^>]*id="mainContent"/, "status page must provide a main landmark");
assert.match(home, /href="\.\/status\.html">Service status<\/a>/, "homepage must link to the status page");
assert.doesNotMatch(status, /<form\b|mailto:|tel:/i, "status page must not imply unconfigured support or transaction actions");
console.log("WhipSub public service-status accuracy and release-boundary contract passed.");

const safety = read("public/security.html");
assert.ok(safety.includes("WhipSub payments and purchases are not active"));
assert.ok(safety.includes("Never share your password, email verification link, one-time code, payment PIN or recovery code"));
assert.ok(safety.includes("https://sharpwhip-ltd.github.io/WhipSub/"));
assert.ok(safety.includes("script-src 'none'; connect-src 'none'"));
assert.ok(safety.includes("Do not transfer money to a person or account claiming they can activate your wallet"));
assert.ok(home.includes('href="./security.html">Account safety</a>'));
assert.ok(status.includes('href="./security.html">Account safety</a>'));
assert.ok(read("public/support.html").includes('href="./security.html">Account safety</a>'));
console.log("WhipSub account-safety disclosure and navigation contract passed.");
