import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
assert.equal(manifest.name, "WhipSub", "PWA name must match the product");
assert.equal(manifest.short_name, "WhipSub", "PWA short name must be recognisable");
assert.equal(manifest.display, "standalone", "PWA should use standalone display mode");
assert.equal(manifest.start_url, "./", "PWA start URL must remain inside its deployment scope");
assert.equal(manifest.scope, "./", "PWA scope must remain relative to its deployment directory");
assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i, "PWA theme colour must be a valid hex colour");
assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i, "PWA background colour must be a valid hex colour");
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, "PWA must declare at least one icon");

for (const icon of manifest.icons) {
  assert.ok(icon.src && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(icon.src), "PWA icon must use a same-origin relative path");
  const iconPath = resolve("public", icon.src);
  assert.ok(iconPath.startsWith(resolve("public") + "/"), "PWA icon must stay inside public assets");
  assert.ok(existsSync(iconPath), "PWA icon asset must exist: " + icon.src);
  if (icon.type === "image/svg+xml") {
    assert.match(readFileSync(iconPath, "utf8"), /<svg\b[\s\S]*?viewBox=/i, "SVG PWA icon must declare a viewBox");
  }
}
const html = readFileSync("public/index.html", "utf8");
assert.match(html, /<link\s+rel="manifest"\s+href="\.\/manifest\.webmanifest"/i, "main page must link the PWA manifest");
assert.match(html, /<meta\s+name="theme-color"/i, "main page must declare the browser theme colour");
console.log("WhipSub PWA manifest and icon contract passed.");
