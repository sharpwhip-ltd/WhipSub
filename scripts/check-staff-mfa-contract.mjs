import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("public/app.js", "utf8");
const migration = readFileSync("supabase/migrations/202612090009_staff_mfa_enforcement.sql", "utf8");
const tests = readFileSync("supabase/tests/owner_access.test.sql", "utf8");
const onboarding = readFileSync("OWNER_ONBOARDING.md", "utf8");

assert.match(migration, /auth\.jwt\(\)\s*->>\s*'aal'/,
  "database staff-role helper must inspect the signed JWT assurance claim");
assert.match(migration, /'aal2'/, "database staff-role access must require AAL2");
assert.match(migration, /coalesce\([\s\S]*?false\)/,
  "a missing JWT assurance claim must return false rather than NULL");
assert.match(migration, /revoke all on function public\.has_admin_role\(text\[\]\) from public, anon/i,
  "staff role helper must remain unavailable to public and anonymous callers");
assert.match(app, /client\.auth\.mfa\.getAuthenticatorAssuranceLevel\(\)/,
  "owner dashboard must verify Supabase Auth MFA assurance");
assert.match(app, /currentLevel !== "aal2"/,
  "owner dashboard must fail closed unless current assurance is AAL2");
const mfaGate = app.indexOf('currentLevel !== "aal2"');
const financialQuery = app.indexOf('from("owner_financial_summary")');
const notificationQuery = app.indexOf('from("owner_notifications")');
assert.ok(mfaGate >= 0 && financialQuery > mfaGate && notificationQuery > mfaGate,
  "MFA assurance must be checked before any privileged financial or notification query");
assert.match(app, /Private notifications are hidden until multi-factor authentication is verified/,
  "staff notifications must remain hidden before MFA verification");
assert.match(tests, /select plan\(12\)/, "owner RLS test plan must include MFA denial assertions");
assert.match(tests, /"aal":"aal1"/, "RLS tests must include an AAL1 staff identity");
assert.match(tests, /AAL claim is missing/, "RLS tests must include an absent-assurance-claim case");
assert.match(tests, /"aal":"aal2"/, "RLS tests must use AAL2 for permitted staff access");
assert.match(tests, /owner role does not grant privileged access without verified AAL2/,
  "RLS tests must prove AAL1 staff access is denied");
assert.match(onboarding, /assurance level AAL2/i, "adult owner onboarding must explain the MFA requirement");

console.log("WhipSub privileged staff MFA and AAL2 RLS contract passed.");
