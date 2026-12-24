import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("public/app.js", "utf8");
const migration = readFileSync("supabase/migrations/202612090009_staff_mfa_enforcement.sql", "utf8");
const tests = readFileSync("supabase/tests/owner_access.test.sql", "utf8");
const onboarding = readFileSync("OWNER_ONBOARDING.md", "utf8");
const html = readFileSync("public/index.html", "utf8");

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
assert.match(tests, /select plan\(14\)/, "owner RLS test plan must include MFA denial assertions");
assert.match(tests, /"aal":"aal1"/, "RLS tests must include an AAL1 staff identity");
assert.match(tests, /AAL claim is missing/, "RLS tests must include an absent-assurance-claim case");
assert.match(tests, /"aal":"aal2"/, "RLS tests must use AAL2 for permitted staff access");
assert.match(tests, /admin cannot read owner-only notifications/,
  "RLS tests must prove admin notifications are role-isolated");
assert.match(tests, /admin cannot read financial account definitions/,
  "RLS tests must prove admin roles cannot read owner/finance-only accounts");
assert.match(tests, /owner role does not grant privileged access without verified AAL2/,
  "RLS tests must prove AAL1 staff access is denied");
assert.match(onboarding, /assurance level AAL2/i, "adult owner onboarding must explain the MFA requirement");

console.log("WhipSub privileged staff MFA and AAL2 RLS contract passed.");

assert.match(html, /id="ownerMfaSetup" hidden/, "MFA setup panel must start hidden");
for (const id of ["ownerMfaEnroll", "ownerMfaEnrollment", "ownerMfaQr", "ownerMfaSecret", "ownerMfaCode", "ownerMfaVerify", "ownerMfaMessage"]) {
  assert.ok(html.includes('id="' + id + '"'), "MFA UI is missing " + id);
}
for (const method of ["mfa.listFactors()", "mfa.enroll(", "mfa.challenge(", "mfa.verify("]) {
  assert.ok(app.includes(method), "staff MFA flow is missing " + method);
}
assert.match(app, /data\.totp\.qr_code/, "TOTP enrollment must display the Supabase-provided QR code");
assert.match(app, /data\.totp\.secret/, "TOTP enrollment must offer the manual setup key");
assert.match(app, /clearOwnerMfaSetup\(\)/, "MFA QR, setup key and code must be cleared when dashboard context changes");
assert.match(app, /The authenticator code could not be verified/, "MFA failures must use safe customer-facing feedback");

assert.ok(app.includes('if (!/^\\d{6}$/.test(code))'), "MFA verification must validate exactly six numeric digits");

assert.match(html, /id="ownerMfaManagement" hidden/, "verified-factor management must start hidden");
assert.match(html, /id="ownerMfaFactorList"/, "verified-factor list must exist");
assert.match(app, /mfa\.unenroll\(\{ factorId: factor\.id \}\)/, "factor removal must use the Supabase Auth MFA API");
assert.match(app, /verifiedFactors\.length <= 1/, "the last verified factor must never be removable");
assert.match(app, /confirmAction\(\{ title: "Remove authenticator\\?", description: "At least one other verified authenticator must remain\\."/ , "factor removal must require explicit in-app confirmation");
assert.match(app, /await client\.auth\.refreshSession\(\)/, "factor removal must refresh the assurance session");
