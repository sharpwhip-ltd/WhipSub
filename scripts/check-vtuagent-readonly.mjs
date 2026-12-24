import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const endpoint = readFileSync("supabase/functions/vtuagent-data-plans/index.ts", "utf8");
const config = readFileSync("supabase/config.toml", "utf8");
const workflow = readFileSync(".github/workflows/whipsub-branch-checks.yml", "utf8");

assert.match(endpoint, /Deno\.env\.get\("VTUAGENT_API_KEY"\)/);
assert.ok(endpoint.includes("Authorization: \`Bearer \${supplierKey}\`"));
assert.match(endpoint, /https:\/\/api\.vtuagent\.com\/v1\/data\/plans/);
assert.match(endpoint, /method: "GET"/);
assert.ok(endpoint.includes("https://sharpwhip-ltd.github.io"));
assert.match(endpoint, /Access-Control-Allow-Methods/);
assert.match(endpoint, /supabase\.auth\.getUser\(\)/);\nassert.match(endpoint, /if \(!user\.email_confirmed_at && !user\.confirmed_at\)[\s\S]*?Email verification required[\s\S]*?403/, "supplier catalogue must enforce verified email server-side");
assert.match(endpoint, /purchaseOperationsPerformed: false/);
assert.doesNotMatch(endpoint, /\/airtime\/purchase|\/data\/purchase|\/cabletv\/purchase|\/electricity\/purchase/);
assert.doesNotMatch(endpoint, /console\.(log|error).*supplierKey|console\.(log|error).*authorization/i);
assert.match(config, /\[functions\.vtuagent-data-plans\][\s\S]*?verify_jwt = true/);
assert.match(workflow, /Check VTUAgent read-only integration contract[\s\S]*?check-vtuagent-readonly\.mjs/);

assert.match(endpoint, /Unable to verify the signed-in session/);
assert.match(endpoint, /function isSafePlan\(candidate: unknown\)/);
assert.match(endpoint, /MAX_RESPONSE_BYTES = 1_000_000/);
assert.match(endpoint, /MAX_PLANS = 500/);
assert.match(endpoint, /totalBytes > MAX_RESPONSE_BYTES/);
assert.match(endpoint, /response.body.getReader\(\)/);
assert.match(endpoint, /Number\(plan\.price\) <= 0/);
assert.match(endpoint, /plan\.name\.length > 120/);
assert.match(endpoint, /plan\.is_active !== true/);
assert.match(endpoint, /invalid catalogue response/);
assert.match(endpoint, /catalogue contains too many plans/);

console.log("VTUAgent read-only catalogue contract passed: authenticated, bounded, validated, and no purchase route or wallet debit.");
