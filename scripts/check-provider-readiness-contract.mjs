import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const provider = readFileSync("PROVIDER_INTEGRATION_READINESS.md", "utf8");
const production = readFileSync("PRODUCTION_READINESS.md", "utf8");

assert.match(provider, /VTUAgent is the selected supplier integration path/i/i);
assert.match(provider, /VTU\.ng is an alternative researched supplier, not the active integration/i);
assert.match(provider, /Only after verified payment does the server submit the VTUAgent supplier request/i,
  "future transaction sequence must name the selected supplier, not the alternative provider");
assert.doesNotMatch(provider, /submit the VTU\.ng supplier request/i,
  "the alternative provider must not be described as the active supplier in the transaction sequence");
assert.match(provider, /VTUAgent: authenticated read-only catalogue only/i);
assert.match(provider, /VTU\.ng: no account approval/i);
assert.match(production, /Paystack and VTUAgent integration status \(VTU\.ng is an alternative research option\)/i,
  "production readiness must link to the selected supplier status accurately");
assert.match(production, /Latest inspected \x60main\x60 commit: \x60fc94391202cd3a7f09cddaa29774c2bee43ea7f4\x60/i);
assert.match(production, /run \[#51373002869\].*both \x60validate\x60 and \x60database-tests\x60 passed/i);
assert.match(production, /run \[#51373041487\].*successfully/i);
assert.match(production, /no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals/i);

console.log("WhipSub provider selection and release-checkpoint documentation contract passed.");
