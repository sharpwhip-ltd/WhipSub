import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("public/app.js", "utf8");
const fn = readFileSync("supabase/functions/guest-session/index.ts", "utf8");
const config = readFileSync("supabase/config.toml", "utf8");

assert.match(fn, /GUEST_SESSION_SIGNING_SECRET/, "server signing secret must be required");
assert.match(fn, /GUEST_SESSION_ALLOWED_ORIGINS/, "public endpoint must require an explicit origin allowlist");
assert.match(fn, /secret\.length < 32/, "short signing secrets must fail closed");
assert.match(fn, /SESSION_TTL_SECONDS = 30 \* 60/, "server tokens must expire after 30 minutes");
assert.match(fn, /crypto\.subtle\.sign\("HMAC"/, "tokens must use Web Crypto HMAC signatures");
assert.match(fn, /constantTimeEqual/, "signature comparison must be constant-time");
assert.match(fn, /GUEST_SESSION_NOT_CONFIGURED/, "unconfigured service must fail closed");
assert.match(fn, /GUEST_SESSION_INVALID_OR_EXPIRED/, "invalid and expired tokens must be rejected");
assert.match(fn, /Cache-Control": "no-store"/, "session responses must not be cached");
assert.match(fn, /request\.method !== "POST"/, "session endpoint must reject non-POST requests");
assert.doesNotMatch(fn, /createClient|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEYS|\b(?:supabase|admin|client)\.from\(/,
  "guest tokens must not use database access or privileged Supabase keys");
assert.match(config, /\[functions\.guest-session\]\s+verify_jwt = false/,
  "the public-only guest endpoint must be explicitly configured for anonymous invocation");
assert.match(app, /sessionStorage\.setItem\(guestServerTokenKey, guestServerToken\)/,
  "the signed guest token must be stored only in tab session storage");
assert.match(app, /client\.functions\.invoke\("guest-session"/,
  "the browser must call the server guest-session endpoint when configured");
assert.match(app, /Local-only guest browsing is active in this tab only/,
  "the UI must clearly disclose local-only fallback when the server endpoint is unavailable");
assert.match(app, /Server-issued, public-only guest browsing/,
  "the UI must distinguish a server-issued guest session from local-only browsing");
assert.match(app, /guestServerRefreshIntervalMs = 10 \* 60 \* 1000/,
  "active guest sessions must refresh before the 30-minute server expiry");
assert.doesNotMatch(app, /localStorage\.setItem\(guestServerTokenKey/,
  "guest tokens must not persist beyond the current tab");

console.log("WhipSub guest-session contract passed.");
