import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const app = readFileSync("public/app.js", "utf8");
const html = readFileSync("public/index.html", "utf8");
const css = readFileSync("public/styles.css", "utf8");
const worker = readFileSync("public/sw.js", "utf8");

// MTN, Airtel and every other supplier network share one consistent catalogue.
// No duplicate featured panel or separately styled 10/7 block is rendered.
assert.match(html, /id="dataCatalogueResults" class="data-catalogue-results"/);
assert.doesNotMatch(html, /dataPlanHighlights|Featured MTN and Airtel/);
assert.doesNotMatch(app, /renderFeaturedDataPlans|dataPlanHighlights|data-plan-highlight/);
assert.match(app, /function renderDataPlans\(plans, diagnostics = \{\}\)/);
assert.match(app, /const groups = new Map\(\)/);
assert.match(app, /groups\.forEach\(\(networkPlans, network\) =>/);
assert.match(app, /item\.className = "data-plan-item"/);
assert.match(app, /item\.dataset\.network = network/);
assert.match(app, /plan\.plan_id, plan\.validity, plan\.price, network/, "catalogue search must include plan ID, supplier-provided validity and price");
assert.match(app, /value !== null && value !== undefined && String\(value\)\.trim\(\) !== ""/, "catalogue search must safely omit missing optional values");
assert.match(app, /Validity not supplied by VTUAgent/);
assert.match(app, /currentDataPlans\.length\} active plans retrieved/);
assert.match(app, /Number\.isInteger\(diagnostics\.validitySuppliedCount\)/);
assert.doesNotMatch(app, /innerHTML\s*=\s*plan\.(name|plan_name|validity)/);
for (const token of [".data-plan-list", ".data-plan-item", ".data-plan-network[hidden]"]) {
  assert.ok(css.includes(token), "Missing unified catalogue style: " + token);
}
assert.match(worker, /whipsub-shell-v20/);
console.log("Unified data catalogue contract passed: all supplier networks use the same plan-card layout, with network filters, search, truthful supplier validity and no separate MTN/Airtel highlight block.");
