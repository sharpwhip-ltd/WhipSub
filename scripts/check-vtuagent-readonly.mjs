import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const endpoint = readFileSync("supabase/functions/vtuagent-data-plans/index.ts", "utf8");
const config = readFileSync("supabase/config.toml", "utf8");
const workflow = readFileSync(".github/workflows/whipsub-branch-checks.yml", "utf8");

assert.match(endpoint, /Deno\\.env\\.get\\("VTUAGENT_API_KEY"\\)/);
assert.ok(endpoint.includes("Authorization: `Bearer ${supplierKey}`"));
assert.match(endpoint, /https:\\/\\/api\\.vtuagent\\.com\\/v1\\/data\\/plans/);
assert.match(endpoint, /method: "GET"/);
assert.ok(endpoint.includes("https://sharpwhip-ltd.github.io"));
assert.match(endpoint, /Access-Control-Allow-Methods/);
assert.match(endpoint, /supabase\\.auth\\.getUser\\(\\)/);
assert.match(endpoint, /purchaseOperationsPerformed: false/);
assert.doesNotMatch(endpoint, /\\/airtime\\/purchase|\\/data\\/purchase|\\/cabletv\\/purchase|\\/electricity\\/purchase/);
assert.doesNotMatch(endpoint, /console\\.(log|error).*supplierKey|console\\.(log|error).*authorization/i);
assert.match(config, /\\[functions\\.vtuagent-data-plans\\][\\s\\S]*?verify_jwt = true/);
assert.match(workflow, /Check VTUAgent read-only integration contract[\\s\\S]*?check-vtuagent-readonly\\.mjs/);

assert.match(endpoint, /Unable to verify the signed-in session/);
assert.match(endpoint, /candidate: unknown/);
assert.ok(endpoint.includes("Array.isArray(candidate)"));

console.log("VTUAgent read-only catalogue endpoint contract passed; no purchase route or wallet debit is present.");
