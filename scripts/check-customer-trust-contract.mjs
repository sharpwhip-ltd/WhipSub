import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(path, "utf8");
const home = read("public/index.html");
const catalogue = home.match(/<div class="service-grid"[^>]*>([\s\S]*?)<\/section>/i);
assert.ok(catalogue, "service catalogue must exist");
const cards = [...catalogue[1].matchAll(/<article class="service-card"[^>]*>([\s\S]*?)<\/article>/gi)];
assert.equal(cards.length, 16, "all 16 proposed catalogue services must remain visible");
for (const [index, match] of cards.entries()) {
  const card = match[1];
  assert.match(card, /<(?:span|strong)[^>]*class="tag"[^>]*>\s*(?:Coming soon|Not activated)/i,
    "catalogue card " + (index + 1) + " must visibly disclose unavailable status");
  assert.doesNotMatch(card, /<button\b|<form\b|href=/i,
    "catalogue card " + (index + 1) + " must not offer a live purchase action");
}
assert.match(home, /Wallet funding and withdrawals are disabled\./i,
  "wallet must explicitly state that funding and withdrawals are disabled");
assert.match(home, /<span class="wallet-status">● Disabled<\/span>/i,
  "wallet must retain its disabled status");
for (const [path, title] of [
  ["public/privacy.html", /privacy notice/i],
  ["public/terms.html", /terms of service/i],
  ["public/refunds.html", /refund policy/i]
]) {
  const page = read(path);
  assert.match(page, /Draft only\. Not approved and not effective\./i, path + " must remain explicitly draft-only");
  assert.match(page, /LEGAL DOCUMENT — REVIEW REQUIRED/i, path + " must disclose review requirement");
  assert.match(page, /TO BE COMPLETED|LEGAL REVIEW REQUIRED/i, path + " must retain completion placeholders");
  assert.match(page, title, path + " must contain its expected document title");
}
const support = read("public/support.html");
assert.match(support, /not yet published a verified customer-support email address or phone number/i,
  "support page must not invent or imply a verified contact channel");
assert.match(support, /not accepting tickets/i, "support page must disclose that tickets are not active");
assert.match(support, /No message is collected or submitted/i, "support page must not imply a working contact form");
assert.doesNotMatch(support, /<form\b|mailto:|tel:/i, "support page must not expose an unconfigured contact route");
for (const target of ["privacy.html", "terms.html", "refunds.html", "support.html"]) {
  assert.ok(home.includes('href="./' + target + '"'), "homepage must link to " + target);
}
console.log("WhipSub customer-facing trust, draft-policy and disabled-service contract passed.");
