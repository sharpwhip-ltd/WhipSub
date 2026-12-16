import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const production = readFileSync("PRODUCTION_READINESS.md", "utf8");
const provider = readFileSync("PROVIDER_INTEGRATION_READINESS.md", "utf8");
const transaction = readFileSync("TRANSACTION_SAFETY_SPECIFICATION.md", "utf8");
const combined = [production, provider, transaction].join("\n");

for (const document of [production, provider, transaction]) {
  assert.match(document, /PR #18/);
  assert.match(document, /merged/i);
}
assert.doesNotMatch(production, /PR #18 is open/i);
assert.doesNotMatch(provider, /PR #18 is adding/i);
assert.match(combined, /Supabase[\s\S]{0,100}(deployment|redeployment)/i);
assert.match(production, /NO LIVE CHECKOUT|keep all financial operations disabled/i);
assert.match(provider, /read-only catalogue/i);
assert.match(transaction, /NO LIVE CHECKOUT/);

console.log("Release documentation is consistent: PR #18 is merged, Edge Function redeployment is separate, and financial operations remain disabled.");
