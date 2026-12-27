# WhipSub UX Contract

## Product context

- Audience: Customers using WhipSub to explore services and manage their own account.
- Primary jobs: Understand sign-in and email verification, update profile name, request password reset, share a referral code, and request account deletion review.
- Target market(s): Nigeria.
- Active locales: English (Nigeria-facing copy, NGN where relevant).
- Language/content register: Direct, calm, plain English; no unsupported service or payment promises.
- Timezone/calendar policy: Browser-local display for account timestamps; no account timestamp editing in this workflow.
- Accessibility target: WCAG 2.2 AA baseline.

## Business-context sources

| Domain / scope | Authoritative source | Source type | Reviewed date |
|---|---|---|---|
| Customer account and profile ownership | `supabase/migrations/202612050001_whipsub_core.sql`, customer profile RLS policies and current account queries | Schema / permission policy | 2026-12-27 |
| Deletion request lifecycle | `supabase/migrations/202612230001_customer_account_controls.sql` and `supabase/tests/customer_account_controls.test.sql` | Migration / pgTAP | 2026-12-27 |
| Release and service availability | `PRODUCTION_READINESS.md` | Release policy | 2026-12-27 |
| Password recovery | Supabase Auth usage in `public/app.js` | API integration evidence | 2026-12-27 |

## Visual contract

- Project `DESIGN.md`.
- Token ownership: Existing CSS in `public/styles.css` and `public/whipsub-compat.css` remains canonical; `DESIGN.md` documents its values.
- Runtime design-system source: CSS custom properties in `public/styles.css`; account-specific components in `public/whipsub-compat.css`.
- Mapping: semantic account classes map to existing gold, charcoal, blue, purple, teal and muted values.
- Supported theme: dark.
- Review policy: update this contract when account ownership, deletion lifecycle or security action changes.

## Canonical UI Map

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
|---|---|---|---|---|
| Form | Native labelled HTML form plus account-specific inline validation in `public/app.js` | This contract | Profile edit | DOM contract + keyboard QA |
| Dialog | Existing app-owned `#actionConfirmDialog` | `public/app.js` | Destructive request confirmation | DOM contract + browser QA |
| CRUD | Profile update and deletion-request submission in `public/app.js` | RLS + customer account migration | Edit / request review | pgTAP + static contract |
| Toast/status | Inline `role=status` and `role=alert` feedback | This contract | Account/security/form | Static contract + browser QA |

## Component behavior

| Component | Default | Focus | Disabled | Busy | Error |
|---|---|---|---|---|---|
| Account button | Text label | Visible focus ring | Dimmed, no action | Stable dimensions | Inline status |
| Profile input | Label and helper | Visible focus ring | n/a | Preserves value | aria-invalid + associated error |
| Password reset | Explicit email-link action | Visible focus ring | Disabled while request pending | aria-busy + status | Recovery message |
| Deletion request | Inside privacy disclosure | Visible summary/button focus | Hidden when signed out | Disabled while submitting | Inline status; dialog remains confirmation gate |

## Flow ledger

| Operation | Trigger | Pending | Success destination | Success feedback | Failure recovery | Focus outcome | Source ref |
|---|---|---|---|---|---|---|---|
| Edit profile | Save profile | Button busy; entered name preserved | Same account panel | Account name updated | Inline message; retain entered value | Input remains available | `public/app.js` |
| Password reset | Email reset link | Button disabled + aria-busy | Same account panel; email handled privately | Check inbox message | Retry after session/network check | Button remains in place | `public/app.js` |
| Request deletion | Submit in privacy disclosure | App-owned confirmation, then button busy | Same privacy panel | Request submitted for review | Keep request action available on error | Return to disclosure action | `public/app.js` |

## Navigation and responsive behavior

- Account remains anchored at `#account`; existing sidebar/mobile navigation is preserved.
- Account panel grid becomes one column on narrow screens and uses natural document scrolling.
- Email and referral code values may wrap; no hidden horizontal overflow.
- Sticky UI must not obscure focus.

## Overlays and feedback

- Dialog primitive: existing native `<dialog>` opened by `showModal()`, with app-owned buttons and close handling.
- Destructive action level: explicit confirmation before submitting a review request; the request is not account deletion.
- Status messages use existing inline live regions; do not expose raw backend errors.

## Async and resilience

- Mutations are pessimistic; disable the triggering control while pending.
- Prevent duplicate password-reset requests with an in-memory lock.
- Preserve profile text on failure; never clear non-sensitive input on request error.
- If session cannot be confirmed, fail closed and do not mutate account data.
- No account profile data is added to local storage or service-worker caches.

## Validation

- Profile name length: 2–80 characters after trimming.
- Use `novalidate` and app-owned inline validation; associate error text with the input and focus the invalid input.
- Do not expose passwords, one-time codes, tokens or provider secrets in the account dashboard.

## Permission and clipboard

- Profile updates use the authenticated session user ID; RLS remains authoritative.
- Deletion requests can only be submitted for the current session user; the existing unique-open-request index prevents duplicate pending requests.
- Referral-code copy is user initiated; clipboard failure provides selectable fallback text.
- Do not infer account deletion completion from request submission.

## Verification

- Required static commands: `node --check public/app.js`; `node scripts/check-customer-dashboard-contract.mjs`; existing development validation and isolated database tests.
- Browser/device matrix: Android narrow viewport and desktop; offline/session-expiry states require manual QA.
- Accessibility: keyboard focus, labels, inline error association, live feedback and reduced-motion styles.
- Known gap: CI static checks do not replace real browser, screen-reader, email delivery or production Supabase verification.
