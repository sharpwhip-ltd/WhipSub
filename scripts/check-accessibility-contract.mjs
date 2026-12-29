import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("public/styles.css", "utf8");
const html = readFileSync("public/index.html", "utf8");

assert.match(css, /a:focus-visible, button:focus-visible, input:focus-visible[\s\S]*?outline: 3px solid/, "interactive controls must have a visible keyboard focus indicator");
assert.match(css, /@media \(prefers-reduced-motion: reduce\)/, "stylesheet must respect reduced-motion preferences");
const reducedMotionStart = css.indexOf("@media (prefers-reduced-motion: reduce)");
const reducedMotion = css.slice(reducedMotionStart);
assert.match(reducedMotion, /scroll-behavior: auto/, "reduced-motion mode must disable smooth scrolling");
assert.match(reducedMotion, /transition-duration: 0\.01ms/, "reduced-motion mode must minimise transitions");
assert.match(reducedMotion, /animation-duration: 0\.01ms/, "reduced-motion mode must minimise animations");
assert.match(reducedMotion, /transform: none/, "reduced-motion mode must remove hover movement");
assert.match(html, /class="skip-link" href="#mainContent"/, "main page must provide a keyboard skip link");
assert.match(html, /name="viewport" content="width=device-width, initial-scale=1"/,
  "mobile viewport must use the device width and a stable initial scale");
const compat = readFileSync("public/whipsub-compat.css", "utf8");
assert.match(compat, /:where\\(a,button,input,select,textarea,summary,\\[tabindex\\]:not\\(\\[tabindex="-1"\\]\\)\\):focus-visible/,
  "all keyboard-focusable controls must receive a visible focus treatment");
assert.match(compat, /\\.filter-chip\\{min-height:44px\\}/,
  "catalogue filter controls must meet the 44px touch-target baseline");
assert.match(compat, /\\.mobile-nav a\\{min-width:44px;min-height:44px/,
  "mobile navigation targets must meet the 44px touch-target baseline");
console.log("WhipSub accessibility and reduced-motion contract passed.");
