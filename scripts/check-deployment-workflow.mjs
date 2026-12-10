import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const workflow = readFileSync(".github/workflows/deploy.yml", "utf8");
assert.match(workflow, /push:\s*\n\s*branches:\s*\[\s*["']main["']\s*\]/,
  "GitHub Pages automatic deployment must be restricted to main");
assert.match(workflow, /if:\s*github\.ref\s*==\s*['"]refs\/heads\/main['"]/,
  "manual deployment dispatches must also be restricted to main");
assert.match(workflow, /contents:\s*read[\s\S]*pages:\s*write[\s\S]*id-token:\s*write/,
  "Pages workflow must retain its documented least-privilege permission set");

const match = workflow.match(/^\s{10}node <<'NODE'\r?\n([\s\S]*?)^\s{10}NODE\s*$/m);
assert.ok(match, "deployment workflow must contain its Node validation block");
const script = match[1].split(/\r?\n/).map(line => line.startsWith("          ") ? line.slice(10) : line).join("\n");
const result = spawnSync(process.execPath, ["-e", script], { encoding: "utf8" });
assert.equal(result.status, 0,
  "embedded deployment validation must execute successfully:\n" + (result.stderr || result.stdout));
console.log("WhipSub GitHub Pages deployment workflow guard passed.");
