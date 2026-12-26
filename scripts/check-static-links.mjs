import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve, relative, sep } from "node:path";

const pages = [
  "public/index.html",
  "public/404.html",
  "public/privacy.html",
  "public/terms.html",
  "public/refunds.html",
  "public/support.html",
  "public/status.html",
  "public/security.html"
];
const htmlByPath = new Map(pages.map(path => [path, readFileSync(path, "utf8")]));
const origin = "https://whipsub.test/";

function resolveLocalTarget(sourcePath, rawValue) {
  let url;
  try {
    url = new URL(rawValue, new URL(sourcePath.slice("public/".length), origin));
  } catch {
    assert.fail(sourcePath + " contains an invalid local URL: " + rawValue);
  }
  if (url.origin !== new URL(origin).origin) return null;
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    assert.fail(sourcePath + " contains an invalid encoded path: " + rawValue);
  }
  const target = resolve("public", "." + pathname);
  const rel = relative(resolve("public"), target);
  assert.ok(rel !== ".." && !rel.startsWith(".." + sep) && !rel.startsWith(sep),
    sourcePath + " must not link outside the public directory: " + rawValue);
  const finalPath = target === resolve("public") ? resolve("public/index.html") : target;
  assert.ok(existsSync(finalPath), sourcePath + " links to a missing local file: " + rawValue);
  return { path: finalPath, fragment: decodeURIComponent(url.hash.slice(1)) };
}

let checked = 0;
for (const [sourcePath, html] of htmlByPath) {
  for (const match of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi)) {
    const raw = match[1].trim();
    if (!raw || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) continue;
    const target = resolveLocalTarget(sourcePath, raw);
    if (!target) continue;
    checked += 1;
    if (target.fragment && target.path.endsWith(".html")) {
      const targetHtml = readFileSync(target.path, "utf8");
      const anchor = target.fragment;
      const hasAnchor = ["id", "name"].some(attribute =>
        targetHtml.includes(attribute + '="' + anchor + '"') ||
        targetHtml.includes(attribute + "='" + anchor + "'")
      );
      assert.ok(hasAnchor, sourcePath + " links to a missing page anchor: " + raw);
    }
  }
}
assert.ok(checked > 0, "static-page link checker must inspect local references");
console.log("WhipSub static-page local links and anchors passed (" + checked + " references).");
