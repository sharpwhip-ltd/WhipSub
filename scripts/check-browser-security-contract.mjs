import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = readFileSync("public/config.js", "utf8");
const html = readFileSync("public/index.html", "utf8");

assert.match(config, /supabaseUrl:\s*"https:\/\//, "browser Supabase endpoint must use HTTPS");
assert.match(config, /supabaseAnonKey:\s*"sb_publishable_[A-Za-z0-9_-]+"/, "browser must use a Supabase publishable key");
assert.doesNotMatch(config, /service[_-]?role|secret[_-]?key|access[_-]?token|refresh[_-]?token/i, "privileged credentials and session tokens must not be committed to browser config");

const csp = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
assert.ok(csp, "main page must declare a Content Security Policy");
const directives = Object.fromEntries(csp.split(";").map(part => part.trim()).filter(Boolean).map(part => {
  const [name, ...values] = part.split(/\s+/);
  return [name.toLowerCase(), values];
}));
assert.ok(directives["default-src"]?.includes("'self'"), "default policy must be same-origin");
assert.ok(directives["object-src"]?.includes("'none'"), "plugin/object content must be blocked");
assert.ok(directives["base-uri"]?.includes("'self'"), "base URL must be restricted");
assert.ok(directives["form-action"]?.includes("'self'"), "form destinations must be same-origin");
assert.ok(directives["script-src"]?.includes("'self'"), "scripts must allow same-origin resources");
assert.ok(!directives["script-src"]?.includes("*"), "wildcard script sources are forbidden");
assert.ok(!directives["script-src"]?.includes("'unsafe-eval'"), "unsafe-eval is forbidden");
assert.ok(directives["connect-src"]?.includes("https://kymzqwnhviwouggtuilc.supabase.co"), "Supabase API origin must be explicitly allowed");
assert.ok(directives["connect-src"]?.includes("wss://kymzqwnhviwouggtuilc.supabase.co"), "Supabase realtime origin must be explicitly allowed");

const externalScripts = [...html.matchAll(/<script\b[^>]*\bsrc="(https?:\/\/[^"]+)"[^>]*>/gi)].map(match => match[1]);
assert.deepEqual(externalScripts, ["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"], "external scripts must remain explicitly pinned to the reviewed CDN package path");

console.log("WhipSub browser configuration and CSP contract passed.");
