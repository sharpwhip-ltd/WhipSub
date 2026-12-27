---
version: alpha
name: "WhipSub"
description: "A Nigerian digital-services dashboard with a dark glass workspace, restrained gold identity and clear service-state communication."
colors:
  background: "#090A0C"
  surface: "#121419"
  surfaceRaised: "#20242D"
  primary: "#D8B56D"
  primarySoft: "#F0D79E"
  text: "#F7F6F2"
  muted: "#999DA7"
  border: "#292D35"
  success: "#36C99A"
  info: "#398CFF"
  accentPurple: "#A879FF"
  accentTeal: "#21D6C5"
typography:
  sans:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
  display:
    fontFamily: "Georgia, ui-serif, serif"
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace"
rounded:
  sm: "0.5rem"
  md: "0.75rem"
  lg: "1rem"
  DEFAULT: "0.75rem"
spacing:
  content-max: "72.5rem"
  account-panel-gap: "0.75rem"
components:
  button: {}
  card: {}
  input: {}
  dialog: {}
---

# WhipSub Design System

## Overview

### Creative North Star

A secure service counter built from smoked glass, brushed gold hardware and precise instrument labels. The interface should feel like a carefully engineered Nigerian digital utility, not a speculative bank or a crypto trading terminal.

### Product context and register

- **Audience and primary job:** Customers exploring digital services, managing their account and reviewing service availability.
- **Target market(s) and evidence:** Nigeria; NGN pricing and Nigerian mobile networks/services are explicit product requirements.
- **Locale(s) and language policy:** English UI, Nigerian naira formatting; use clear language and avoid invented provider promises.
- **Usage scene:** Mobile-first use on Android phones with variable network quality, plus desktop review.
- **Register:** Product dashboard with a restrained brand shell.
- **Memorable signature:** A small brushed-gold identity mark set against layered charcoal glass, with teal/blue/purple accents reserved for distinct functional categories.
- **Restraint:** Forms, security status and destructive actions remain calm, readable and familiar; avoid decorative 3D on controls.
- **Anti-references:** Generic fintech account balance screens, neon crypto dashboards, dense admin tables and oversold “instant” service claims.
- **Token ownership/runtime mapping:** Existing runtime CSS remains canonical. This file records the established values in `public/styles.css` and `public/whipsub-compat.css`; new account components use existing gold, charcoal, muted, blue, purple and teal roles. Review token drift when shared CSS variables change.

## Colors

Charcoal (#090A0C) is the page foundation; surface (#121419) and raised glass (#20242D) create hierarchy without bright panels. Gold (#D8B56D / #F0D79E) is the brand accent, not a universal success color. Verified/success states use green; security guidance may use blue; referral uses purple; privacy uses teal. Muted text and borders preserve separation without competing with content. Status is always communicated with text as well as color.

## Typography

Inter/system sans is used for product labels, form controls and body copy. Georgia is reserved for the editorial hero. Monospaced text is used only for technical references such as referral codes. Use sentence case for customer actions and short uppercase eyebrow labels for navigation context. Keep line lengths short on phones and allow email addresses and references to wrap.

## Layout

The public dashboard uses a 1160px maximum shell, a desktop workspace sidebar and a compact mobile navigation. The overview uses two columns when space permits and collapses to one column at tablet/mobile widths. Account settings use a two-column panel grid on wide screens and a single natural-height column on phones. Do not constrain the page to viewport height; long account forms scroll with the document.

## Elevation & Depth

Use low-contrast layered gradients, fine borders and restrained inset highlights to suggest smoked glass. Elevation belongs to primary cards and the account workspace, not to every input. Avoid strong blur behind text and avoid shadows that obscure focus indicators.

## Shapes

Cards use 12–16px radii; controls use 8–10px radii; small status markers are rounded pills. Focus rings are visible and distinct from semantic borders. Destructive actions are outlined and visually separated from ordinary saves.

## Components

### Foundational visual states

Buttons retain their dimensions when busy, use visible focus rings and visibly dim when disabled. Status text uses polite live regions; actionable validation errors use alert text associated with the input. Reduced-motion preferences suppress nonessential transitions.

### Buttons and actions

Gold filled buttons are reserved for the main safe action. Neutral outline buttons handle routine settings. Privacy/destructive requests use a muted danger outline and an explicit confirmation dialog. Labels name the result of the action.

### Navigation and data display

Navigation uses real anchors. Account panels have clear headings, concise helper text and natural document scrolling. Statuses are never conveyed by color alone.

### Forms and overlays

Forms use explicit labels, inline validation and preserved input values. Password reset is performed by a private email link; passwords and one-time codes are never displayed or stored by the account page. The existing app-owned confirmation dialog is used for deletion requests.

### Iconography

The established interface uses small typographic symbols and CSS-drawn icon containers; keep visible text labels beside unfamiliar symbols.

### Motion

Use short transitions for reversible hover feedback only. Respect `prefers-reduced-motion`; never animate account status or destructive actions for decoration.

### Content and data visualization

Use direct, neutral language. Distinguish website availability from service availability and account verification from purchase permission. Do not imply wallet balances, successful payments or supplier fulfilment where none exists.

## Do's and Don'ts

- **Do:** Keep identity, security, profile and privacy actions in distinct labelled panels.
- **Do:** Show the reason when an action is unavailable.
- **Don't:** Turn a deletion request into a client-side deletion operation.
- **Don't:** Present disabled wallet or service features as usable balances or completed transactions.
