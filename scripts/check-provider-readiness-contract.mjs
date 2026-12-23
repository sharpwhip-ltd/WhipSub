import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const provider = readFileSync("PROVIDER_INTEGRATION_READINESS.md", "utf8");
const production = readFileSync("PRODUCTION_READINESS.md", "utf8");
const architecture = readFileSync("SUPPLIER_ADAPTER_ARCHITECTURE.md", "utf8");

assert.match(provider, /VTUAgent is the selected supplier integration path/i);
assert.match(provider, /\*\*VTU\.ng\*\* is an alternative researched supplier, not the active integration/i);
assert.match(provider, /Only after verified payment does the server submit the VTUAgent supplier request/i,
  "future transaction sequence must name the selected supplier, not the alternative provider");
assert.doesNotMatch(provider, /submit the VTU\.ng supplier request/i,
  "the alternative provider must not be described as the active supplier in the transaction sequence");
assert.match(provider, /VTUAgent: authenticated read-only catalogue only/i);
assert.match(provider, /repository implementation of `vtuagent-data-plans` calls only/i);
assert.match(provider, /historical signed-in website test returned 144 active plans/i);
assert.doesNotMatch(provider, /The deployed `vtuagent-data-plans` function calls only/i, "documentation must not imply current hosted source/version is attested");
assert.match(architecture, /READ-ONLY VTUAgent CATALOGUE CONNECTED IN CODE/i);
assert.match(architecture, /VTUAgent is the selected supplier path/i);
assert.match(architecture, /does not establish that supplier purchase credentials/i);
assert.match(architecture, /144 active plans/i);
assert.match(architecture, /VTU\.ng: \*\*ALTERNATIVE RESEARCH ONLY/i);
assert.match(provider, /VTU\.ng: no account approval/i);
assert.match(production, /Paystack and VTUAgent integration status \(VTU\.ng is an alternative research option\)/i,
  "production readiness must link to the selected supplier status accurately");
assert.match(production, /Latest inspected \x60main\x60 commit: \x60fc94391202cd3a7f09cddaa29774c2bee43ea7f4\x60/i);
assert.match(production, /run \[#51373002869\].*both \x60validate\x60 and \x60database-tests\x60 passed/i);
assert.match(production, /run \[#51373041487\].*successfully/i);
assert.match(production, /no live checkout, no customer funds, no supplier purchases, no refunds and no withdrawals/i);

console.log("WhipSub provider selection and release-checkpoint documentation contract passed.");
