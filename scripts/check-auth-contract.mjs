import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("public/app.js", "utf8");
const html = readFileSync("public/index.html", "utf8");

assert.match(app, /function authErrorMessage\(/, "customer-safe auth error mapper must exist");
for (const phrase of [
  "The email address or password is incorrect.",
  "Please verify your email address before signing in.",
  "Too many attempts. Please wait a little before trying again.",
  "Authentication could not be completed. Please try again."
]) assert.ok(app.includes(phrase), "missing safe customer message: " + phrase);

assert.match(app, /authErrorMessage\(err\)/, "authentication failures must use safe messages");
assert.match(app, /authErrorMessage\(err, "Could not request a verification email/, "verification failures must use safe messages");
assert.doesNotMatch(app, /message\(err\.message/, "raw provider errors must not be shown in the auth dialog");
assert.match(app, /Sign-in status unavailable\./, "session lookup failure must fail closed");
assert.match(app, /setDataCatalogueSession\(verified \? session : null\)/, "unverified email sessions must not access the supplier catalogue");
assert.match(app, /Verify email to view supplier plans/, "unverified customers must receive a clear email-verification instruction");
assert.match(app, /profileForm"\)\.hidden = !verified/, "unverified customers must not edit profile details before confirming their email");
assert.match(app, /Verify your email to unlock profile updates and supplier catalogue access\./, "unverified customers must receive a clear account verification message");
const refreshSessionStart = app.indexOf("async function refreshSession()");
const refreshSessionEnd = app.indexOf("async function resendVerificationEmail", refreshSessionStart);
assert.ok(refreshSessionStart >= 0 && refreshSessionEnd > refreshSessionStart, "session refresh implementation must exist");
const refreshSessionBody = app.slice(refreshSessionStart, refreshSessionEnd);
for (const fragment of [
  "setDataCatalogueSession(null);",
  '$("profileForm").hidden = true;',
  '$("requestAccountDeletion").hidden = true;',
  '$("referralArea").hidden = true;'
]) assert.ok(refreshSessionBody.includes(fragment), "session lookup failure must clear private UI: " + fragment);
for (const fragment of [
  '$("profileFullName").value = "";',
  '$("accountDeletionStatus").textContent = "";'
]) assert.ok(refreshSessionBody.includes(fragment), "session lookup failure must clear stale customer state: " + fragment);
assert.match(app, /await loadReceipts\(null\);[\s\S]*?await loadOwnerDashboard\(null\);/, "session lookup failure must clear private customer and owner data");
assert.match(app, /setAttribute\("aria-busy", "true"\)/, "auth form must announce pending work");
assert.match(app, /removeAttribute\("aria-busy"\)/, "auth form must clear pending state");
assert.match(app, /details\.includes\("new passwords do not match"\)/, "password confirmation errors need a useful customer message");
assert.match(app, /\$\("password"\)\.value = "";[\s\S]*?\$\("confirmPassword"\)\.value = "";/, "password fields must be cleared after submission");
assert.match(app, /accountResendVerification[\s\S]*?if \(error\) throw error;[\s\S]*?catch \(error\)/, "account verification resend must handle session lookup failures");
assert.match(html, /id="serviceSearch"[^>]*aria-controls="serviceGrid"/, "catalogue search must identify the results region");
assert.match(html, /class="service-filters"[^>]*aria-controls="serviceGrid"/, "category filters must identify the results region");
assert.match(html, /id="serviceEmpty" role="status" aria-live="polite"/, "empty search state must be announced");
assert.match(html, /id="confirmPassword"[^>]*aria-describedby="authMessage"/, "password confirmation must reference validation feedback");
assert.match(html, /role="group" aria-label="Choose account access mode"/, "auth mode controls need an accessible group label");
assert.match(html, /id="email"[^>]*aria-describedby="authMessage"/, "email input must reference its status message");
assert.match(html, /id="password"[^>]*aria-describedby="authMessage"/, "password input must reference its status message");
assert.match(html, /id="accountMessage" role="status" aria-live="polite"/, "account status must be announced accessibly");


assert.match(app, /await resendVerificationEmail\(email, "account"\)/, "account verification resend must report in the account area");
assert.match(app, /sessionResult = await client\.auth\.getSession\(\);[\s\S]*?Your private account and receipt information has been hidden/, "thrown session lookup failures must fail closed");
assert.match(app, /Receipt history could not be reached\. Please try refreshing\./, "receipt network exceptions need safe feedback");
assert.match(app, /roleResult = await client\.from\("admin_users"\)[\s\S]*?Private workspace access could not be checked\./, "owner permission lookup exceptions must not expose private data");

assert.match(app, /if \(value === null \|\| value === undefined \|\| value === ""\) return "Amount unavailable"/, "receipt amounts must not turn missing values into zero");
assert.match(app, /if \(!Number\.isSafeInteger\(amount\)\) return "Amount unavailable"/, "financial display must reject non-integer or unsafe kobo values");
assert.match(app, /if \(value === null \|\| value === undefined \|\| value === ""\) return "Date unavailable"/, "missing timestamps must not display as a real date");
assert.match(app, /receipt\.supplier_reference \?\? "Not provided"/, "missing supplier references need a safe display fallback");
assert.match(app, /receipt\.receipt_number \?\? "Receipt number unavailable"/, "missing receipt numbers need a safe display fallback");


const authCallbackStart = app.indexOf("client.auth.onAuthStateChange(event =>");
const authCallbackEnd = app.indexOf("});", authCallbackStart);
assert.ok(authCallbackStart >= 0 && authCallbackEnd > authCallbackStart, "auth state callback must be present");
const authCallback = app.slice(authCallbackStart, authCallbackEnd);
assert.match(authCallback, /window\.setTimeout\(\(\) => \{ void refreshSession\(\); \}, 0\)/, "session refresh must run after the auth callback returns");
assert.equal((authCallback.match(/refreshSession\(\);/g) || []).length, 1, "auth callback must contain only the deferred session refresh");


const closeHandlerStart = app.indexOf('$("authDialog").addEventListener("close"');
const closeHandlerEnd = app.indexOf("});", closeHandlerStart);
assert.ok(closeHandlerStart >= 0 && closeHandlerEnd > closeHandlerStart, "auth dialog must clear sensitive fields when closed");
const closeHandler = app.slice(closeHandlerStart, closeHandlerEnd);
assert.match(closeHandler, /\$\("password"\)\.value = ""/, "closing auth dialog must clear password");
assert.match(closeHandler, /\$\("confirmPassword"\)\.value = ""/, "closing auth dialog must clear confirmation password");
assert.match(closeHandler, /\$\("fullName"\)\.value = ""/, "closing auth dialog must clear personal registration data");


assert.match(app, /function displayReportPeriod\(value, options, fallback\)/, "owner report periods must use a validated date formatter");
assert.match(app, /displayReportPeriod\(day\.business_date \+ "T00:00:00", \{ dateStyle: "medium" \}, "Date unavailable"\)/, "invalid daily report dates must show a safe fallback");
assert.match(app, /displayReportPeriod\(month\.business_month \+ "T00:00:00", \{ month: "long", year: "numeric" \}, "Month unavailable"\)/, "invalid monthly report dates must show a safe fallback");


const receiptRendererStart = app.indexOf("function renderReceipts(receipts)");
const receiptRendererEnd = app.indexOf("async function loadReceipts", receiptRendererStart);
assert.ok(receiptRendererStart >= 0 && receiptRendererEnd > receiptRendererStart, "customer receipt renderer must exist");
const receiptRenderer = app.slice(receiptRendererStart, receiptRendererEnd);
assert.match(receiptRenderer, /printButton\.setAttribute\("aria-label", "Print or save receipt /, "receipt print action needs a receipt-specific accessible label");
assert.match(receiptRenderer, /share\.setAttribute\("aria-label", "Share receipt /, "WhatsApp share action needs a receipt-specific accessible label");
assert.match(receiptRenderer, /share\.rel = "noopener noreferrer"/, "external WhatsApp share must prevent opener access");
assert.match(receiptRenderer, /encodeURIComponent\(shareText\)/, "receipt text must be URL-encoded before opening WhatsApp");
const shareTextStart = receiptRenderer.indexOf("const shareText = [");
const shareTextEnd = receiptRenderer.indexOf("].join", shareTextStart);
assert.ok(shareTextStart >= 0 && shareTextEnd > shareTextStart, "receipt share text block must exist");
const shareTextBlock = receiptRenderer.slice(shareTextStart, shareTextEnd);
assert.doesNotMatch(shareTextBlock, /customer_reference|supplier_reference/, "WhatsApp shares must not expose customer or supplier references");
assert.match(app, /function escapeHtml\(value\)/, "printed receipt fields must use HTML escaping");
assert.match(app, /escapeHtml\(receipt\.customer_reference/, "customer reference must be escaped in printed receipts");
assert.match(app, /escapeHtml\(receipt\.supplier_reference/, "supplier reference must be escaped in printed receipts");

assert.match(app, /client\.auth\.resetPasswordForEmail\(email,\s*\{\s*redirectTo: window\.location\.origin \+ window\.location\.pathname/,
  "password-reset email must use the current approved site URL as its recovery redirect");
assert.match(app, /client\.auth\.signUp\(\{[\s\S]*?emailRedirectTo: window\.location\.origin \+ window\.location\.pathname/,
  "signup confirmation email must return to the current WhipSub site path");
assert.match(app, /event === "PASSWORD_RECOVERY"[\s\S]*?openAuth\("updatePassword"\)/,
  "a recovery callback must open the new-password form");
assert.match(app, /client\.auth\.updateUser\(\{ password \}\)/,
  "recovery form must update the password through Supabase Auth");
assert.match(app, /password !== \$\("confirmPassword"\)\.value/,
  "new password must be confirmed before submission");
assert.match(app, /if \(password\.length < 8\)/,
  "new password must enforce the existing minimum length");
assert.match(app, /if \(mode === "forgot"\)[\s\S]*?resetPasswordForEmail/,
  "forgot-password mode must send a recovery email rather than attempting sign-in");

console.log("WhipSub customer authentication safety contract passed.");

assert.match(app, /async function resendVerificationEmail\(email, feedbackTarget = "auth"\)/, "verification resend must support account-area feedback");
assert.match(app, /profileResult = await client\.from\("profiles"\)[\s\S]*?profile details could not be loaded/, "profile lookup exceptions must not interrupt the signed-in account");
assert.match(app, /Financial reports could not be reached\. Figures remain hidden/, "financial query exceptions must keep figures hidden");
assert.match(app, /Notifications could not be reached\. Please refresh later\./, "owner notification exceptions need safe feedback");
