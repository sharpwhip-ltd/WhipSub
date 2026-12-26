import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const endpoint = readFileSync("supabase/functions/vtuagent-data-plans/index.ts", "utf8");
const frontend = readFileSync("public/app.js", "utf8");

// VTUAgent documents `validity`; the live account response still needs operator verification.
// Accept only that field, trim useful values, and keep blanks unavailable.
assert.match(
  endpoint,
  /validity:\s*typeof plan\.validity === "string" &&\s*plan\.validity\.trim\(\)\.length > 0 &&\s*plan\.validity\.length <= 60\s*\? plan\.validity\.trim\(\)\s*:\s*null/
);
assert.doesNotMatch(endpoint, /validity_days|validity_period|duration|valid_for/i);
assert.match(endpoint, /const validityFieldTypeCounts = \{ string: 0, number: 0, boolean: 0, object: 0, missing: 0 \}/, "supplier validity diagnostics must classify safe plan field types");
assert.match(endpoint, /validityFieldTypeCounts,/, "catalogue response must include validity field type counts");
for (const fragment of [
  'if (value === null || value === undefined) validityFieldTypeCounts.missing += 1;',
  'else if (typeof value === "string") validityFieldTypeCounts.string += 1;',
  'else if (typeof value === "number") validityFieldTypeCounts.number += 1;'
]) assert.ok(endpoint.includes(fragment), "validity diagnostics must classify supplier field types: " + fragment);
assert.match(
  frontend,
  /const validityText = typeof plan\.validity === "string" \? plan\.validity\.trim\(\) : ""/
);
assert.ok(
  frontend.includes('validity.textContent = validityText ? `Validity: ${validityText}` : "Validity not supplied by VTUAgent";'),
  "supplier-provided validity must be labelled; missing values must remain explicit"
);
assert.match(frontend, /diagnostics\.validityMissingCount/);
assert.match(frontend, /diagnostics\.validityFieldTypeCounts/);
assert.match(frontend, /Missing validity is not estimated/);
assert.match(frontend, /function applyDataPlanFilters\(\)/);
assert.match(frontend, /function renderDataPlanFilters\(\)/);
assert.match(
  frontend,
  /currentDataPlans\\.filter\\(plan => typeof plan\\.validity === "string" && plan\\.validity\\.trim\\(\\)\\)//
);
assert.match(frontend, /Read-only catalogue; purchases remain disabled/);

// The customer UI must never turn missing validity into a fabricated duration.
assert.doesNotMatch(frontend, /Validity not supplied.{0,100}(day|hour|week|month)/i);

console.log("VTUAgent validity contract passed: only the validity property is displayed; missing or invalid values remain explicitly unavailable.");
