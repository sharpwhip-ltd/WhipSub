import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("public/app.js", "utf8");
const html = readFileSync("public/index.html", "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
const uniqueIds = new Set(ids);

assert.equal(uniqueIds.size, ids.length, "HTML element IDs must be unique");
const referencedIds = [...app.matchAll(/\$\("([^"]+)"\)/g)].map(match => match[1]);
const missingIds = [...new Set(referencedIds.filter(id => !uniqueIds.has(id)))];
assert.deepEqual(missingIds, [], "every JavaScript ID lookup must exist in the page");

const buttons = [...html.matchAll(/<button\b([^>]*)>/g)].map(match => match[1]);
const buttonsWithoutType = buttons.filter(attributes => !/\btype="(?:button|submit|reset)"/.test(attributes));
assert.equal(buttonsWithoutType.length, 0, "every button must declare an explicit type to prevent accidental form submission");

assert.match(html, /<html\b[^>]*\blang="en"/i, "document must declare its language");
assert.match(html, /<meta\b[^>]*name="viewport"/i, "mobile viewport metadata must be present");
assert.match(html, /<main\b[^>]*\bid="mainContent"/i, "page must provide a main landmark and skip-link target");
assert.match(html, /<nav\b[^>]*\baria-label="Primary navigation"/i, "primary navigation must have an accessible name");

const authDialog = html.match(/<dialog\b([^>]*)>/i);
assert.ok(authDialog, "authentication dialog must exist");
const labelledBy = authDialog[1].match(/\baria-labelledby="([^"]+)"/i)?.[1];
assert.ok(labelledBy && uniqueIds.has(labelledBy), "authentication dialog must reference an existing accessible title");

const ariaReferences = [...html.matchAll(/\baria-(?:labelledby|describedby|controls)="([^"]+)"/g)]
  .flatMap(match => match[1].split(/\s+/));
const missingAriaReferences = [...new Set(ariaReferences.filter(id => !uniqueIds.has(id)))];
assert.deepEqual(missingAriaReferences, [], "ARIA ID references must resolve to existing elements");

const labelTargets = [...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/gi)].map(match => match[1]);
const missingLabelTargets = [...new Set(labelTargets.filter(id => !uniqueIds.has(id)))];
assert.deepEqual(missingLabelTargets, [], "explicit label targets must resolve to existing form controls");

console.log("WhipSub DOM wiring, landmarks, labels and button semantics contract passed.");
