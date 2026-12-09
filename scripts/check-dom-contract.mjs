import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("public/app.js", "utf8");
const html = readFileSync("public/index.html", "utf8");
const ids = [...html.matchAll(/\\bid="([^"]+)"/g)].map(match => match[1]);
const uniqueIds = new Set(ids);

assert.equal(uniqueIds.size, ids.length, "HTML element IDs must be unique");
const referencedIds = [...app.matchAll(/\\$\\("([^"]+)"\\)/g)].map(match => match[1]);
const missingIds = [...new Set(referencedIds.filter(id => !uniqueIds.has(id)))];
assert.deepEqual(missingIds, [], "every JavaScript ID lookup must exist in the page");

const buttons = [...html.matchAll(/<button\\b([^>]*)>/g)].map(match => match[1]);
const buttonsWithoutType = buttons.filter(attributes => !/\\btype="(?:button|submit|reset)"/.test(attributes));
assert.equal(buttonsWithoutType.length, 0, "every button must declare an explicit type to prevent accidental form submission");

console.log("WhipSub DOM wiring and button semantics contract passed.");
