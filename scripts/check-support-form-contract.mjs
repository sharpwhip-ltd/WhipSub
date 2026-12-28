import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync("public/index.html", "utf8");
const app = readFileSync("public/app.js", "utf8");
const css = readFileSync("public/styles.css", "utf8");
assert.match(html, /id="supportTicketSubject"[^>]*maxlength="120"[^>]*aria-describedby="supportSubjectCount"/);
assert.match(html, /id="supportSubjectCount"[^>]*aria-live="polite"/);
assert.match(html, /id="supportTicketMessage"[^>]*maxlength="4000"[^>]*aria-describedby="supportMessageCount"/);
assert.match(html, /id="supportMessageCount"[^>]*aria-live="polite"/);
assert.match(html, /Do not share passwords, OTPs, payment PINs, card details or full bank-account information/);
assert.match(app, /updateSupportCharacterCount\("supportTicketSubject", "supportSubjectCount", 120\)/);
assert.match(app, /updateSupportCharacterCount\("supportTicketMessage", "supportMessageCount", 4000\)/);
assert.match(app, /if \(supportTicketSubmitting\) return;/);
assert.match(app, /supportTicketSubmitting = false;/);
assert.match(app, /supportSubjectCount"\)\.textContent = "0 \/ 120 characters"/);
assert.match(app, /supportMessageCount"\)\.textContent = "0 \/ 4,000 characters"/);
assert.match(css, /\.support-character-count[\s\S]*?text-align: right/);
console.log("WhipSub support-form accessibility, length and duplicate-submit contract passed.");

assert.match(html, /id="supportTicketHistory"/);
assert.match(html, /id="supportTicketList" aria-live="polite"/);
assert.match(html, /id="refreshSupportTickets"[^>]*type="button"/);
assert.match(html, /staff replies are not available in this view yet/);
assert.match(app, /\.select\("id,subject,message,status,created_at"\)/);
assert.match(app, /Reference WS-/);
assert.match(app, /statusLabels = \{/);
for (const label of ["Open", "Pending", "In progress", "Resolved", "Closed"]) {
  assert.ok(app.includes(label), "Missing safe support status label: " + label);
}
assert.match(app, /statusLabels\[ticket\.status\] \|\| "Submitted"/);
assert.match(app, /supportTicketVerified && supportTicketSession/);
assert.match(app, /loadSupportTickets\(supportTicketSession, true\)/);
assert.match(app, /subject\.textContent = ticket\.subject/);
assert.match(app, /body\.textContent = ticket\.message/);
assert.match(css, /\.support-ticket-history-heading/);
assert.match(css, /\.support-ticket-meta/);
console.log("Run 17 support-ticket tracking assertions passed.");
