import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const html = read("public/index.html");
const config = read("public/config.js");
const createOrder = read("supabase/functions/create-order/index.ts");
const webhook = read("supabase/functions/payment-webhook/index.ts");
const admin = read("supabase/functions/admin-update-order/index.ts");
const deploy = read(".github/workflows/deploy.yml");
const readiness = read("PRODUCTION_READINESS.md");

assert.match(html, /WHIPSUB WALLET[\s\S]*?Not activated[\s\S]*?Wallet funding and withdrawals are disabled/i,
  "customer wallet must remain visibly inactive");
const grid = html.match(/<div class="service-grid"[^>]*>([\s\S]*?)<\/section>/i);
assert.ok(grid, "service catalogue grid must exist");
const cards = [...grid[1].matchAll(/<article class="service-card"[\s\S]*?<\/article>/gi)];
assert.equal(cards.length, 16, "all 16 proposed service cards must remain present");
for (const [index, [card]] of cards.entries()) {
  assert.match(card, /Coming soon|Not activated/i, `service card ${index + 1} must not imply an active service`);
}
assert.match(createOrder, /VENDING_NOT_CONFIGURED[\s\S]*?503/, "order creation must remain disabled");
assert.match(webhook, /WEBHOOK_NOT_CONFIGURED[\s\S]*?503/, "payment webhook must remain disabled");
assert.match(admin, /ADMIN_FLOW_NOT_CONFIGURED[\s\S]*?503/, "admin mutations must remain disabled");
assert.match(config, /sb_publishable_/, "browser config must use a publishable Supabase key");
assert.doesNotMatch(config, /service_role|secret|private_key/i, "browser config must not contain privileged credentials");
assert.match(deploy, /branches:\s*\["main"\]/, "automatic deployment must be restricted to main");
assert.match(deploy, /if:\s*github\.ref == 'refs\/heads\/main'/, "manual deployment must be restricted to main");
assert.match(readiness, /NOT PRODUCTION READY/i, "release documentation must state current production status");
assert.match(readiness, /keep the development branch unpublished and all financial operations disabled/i,
  "release documentation must preserve the no-live-finance boundary");

console.log("WhipSub production release-boundary contract passed; financial operations remain disabled.");
