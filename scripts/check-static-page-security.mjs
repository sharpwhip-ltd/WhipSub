import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const pages = [
  "public/404.html",
  "public/privacy.html",
  "public/terms.html",
  "public/refunds.html",
  "public/support.html",
  "public/status.html",
  "public/security.html"
];
const requiredDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
  "script-src 'none'",
  "connect-src 'none'",
  "upgrade-insecure-requests"
];

for (const path of pages) {
  const html = readFileSync(path, "utf8");
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i);
  assert.ok(csp, path + " must define a Content Security Policy");
  for (const directive of requiredDirectives) {
    assert.ok(csp[1].includes(directive), path + " is missing CSP directive: " + directive);
  }
  assert.match(html, /<meta name="referrer" content="strict-origin-when-cross-origin">/i,
    path + " must use a restrictive referrer policy");
}
console.log("WhipSub static-page security-header contract passed.");
