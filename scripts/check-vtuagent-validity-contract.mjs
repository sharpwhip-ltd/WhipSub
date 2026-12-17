import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const endpoint = readFileSync("supabase/functions/vtuagent-data-plans/index.ts", "utf8");
const frontend = readFileSync("public/app.js", "utf8");

// The supplier has not yet confirmed its validity schema. Accept only the
// currently documented integration field; do not infer aliases or units.
assert.match(
  endpoint,
  /validity:\s*typeof plan\.validity === "string" && plan\.validity\.length <= 60\s*\? plan\.validity\s*:\s*null/
);
assert.doesNotMatch(endpoint, /validity_days|validity_period|duration|valid_for/i);
assert.match(frontend, /plan\.validity\s*\?\s*String\(plan\.validity\)\s*:\s*"Validity not supplied"/);
assert.match(frontend, /Read-only catalogue; purchases remain disabled/);

// The customer UI must never turn missing validity into a fabricated duration.
assert.doesNotMatch(frontend, /Validity not supplied.{0,100}(day|hour|week|month)/i);

console.log("VTUAgent validity contract passed: only the validity property is displayed; missing or invalid values remain explicitly unavailable.");
