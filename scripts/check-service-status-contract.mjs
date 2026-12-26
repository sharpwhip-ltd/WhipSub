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
