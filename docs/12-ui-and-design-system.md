# UI and design system

The owner's later TerraShade reference supersedes this initial purple palette for the application. See [guide 32](32-terrashade-theme.md) for current navy/cyan/violet tokens, bundled typography, behavior boundaries and actual release state. This file and its standalone preview retain the original design history.

Updated 26 October 2026 from the user's chosen reference: `example-project-tsm-manager-hub-main/tsm-manager-hub-main/`. This visual direction applies to the planned Arm Wrestling SaaS; it is not a redesign of either original source project.

Open the [clickable local preview](design-preview/index.html) to explore the promoter overview, tournament workspace, event controls and signup. The preview uses sample information and makes no network requests, account registrations or live scoring changes. It is a design artifact; application implementation remains a separate milestone.

## Reference characteristics to carry forward

The exact brand colors come from the reference's `client/src/index.css`: purple `#4b45a1`, lighter purple `#6c63d6`, darker purple `#352f85`. Its `.panel` uses white/gray dark-mode surfaces, rounded corners, a subtle border and small shadow. `AppShell.tsx` provides a compact fixed-width sidebar, active purple navigation, a sticky header and content up to 1500px wide. `DataTable` uses restrained, compact typography with muted labels. These are verified source characteristics, not an assumed screenshot match.

Use these ingredients consistently rather than copying the reference's customer-success terminology. Tournament operators should recognize Registration, Brackets, Tables & Announcer and Live Display immediately. Keep ordinary administration calm and readable; reserve stronger color and larger type for current match calls, winners and actions requiring attention. Dark appearance is the default per the user's latest decision; light appearance remains an explicit choice. The first demo organization is **Ozark Mountain Arm Wrestling**; event names such as Ozark Open remain separate.

## Design tokens

| Token | Initial value | Purpose |
|---|---|---|
| Brand | `#4b45a1` | Primary actions, active navigation, links and key accents. |
| Brand hover | `#352f85` | Hover/pressed primary action. |
| Brand light | `#6c63d6` | Decorative highlights and selected indicators; check contrast before small text use. |
| Brand tint | `#eeedf8` | Soft selected backgrounds; pair with dark brand text. |
| Optional light page | `#f7f8fc` | Neutral canvas when the user chooses light appearance. |
| Optional light surface | `#ffffff` | Cards, forms, sidebar and header in light appearance. |
| Text / secondary | `#202334` / `#727789` | Main copy / supporting labels; validate contrast at final size. |
| Border | `#e9eaf1` | Quiet visual separation, not the sole focus/selection indicator. |
| Default dark page / surface | `#111827` / `#1f2937` | Initial appearance throughout the app, based on reference gray surfaces. |
| Dark text / brand link | `#f3f4f6` / `#bcb5ff` | Readable light text and purple accents on dark surfaces. |
| Success / warning | Deep green on pale green / deep amber on pale amber | Explicit text badges plus color; do not imply green always means the same business state. |
| Card radius | 16px | Panels and large surfaces; controls approximately 8px. |
| Spacing | 4px base, usually 8/12/16/24/32 | Predictable form, card and navigation rhythm. |
| Type | System sans; 12–14px data, 24–30px page headings | Familiar Windows rendering; no remote font dependency. |

These are initial tokens, not a claim of completed accessibility certification. Use larger touch controls in live operations and verify WCAG AA contrast and zoom/keyboarding in implemented screens. The preview has compact dashboard controls; production live winner buttons should be at least 44px high with generous separation.

## Screen plan

| Area | Layout and key content |
|---|---|
| Public event discovery | Clean page header, event filters and cards, promoter/location/date, explicit registration state. Purple primary registration action. |
| Athlete account | Profile and My Tournaments navigation, registrations by event/arm, confirmation/check-in status, results. Private contact editing stays in account settings. |
| Promoter overview | Organization switcher, event summary cards, next event, tournament table and preparation checklist. Count labels distinguish athletes from division entries. |
| Event workspace | Persistent event identity and time zone; Registration, Check-in & Weigh-in, Brackets, Tables & Announcer, Results and Settings destinations. Organization/event identity remains visible when scoring. |
| Registration | Searchable grouped roster, assisted walk-in entry, multiple classes with independent right/left checks, stable-athlete highlighting and clear duplicate/eligibility errors. |
| Brackets | Separate winners and losers round lanes, joined to the grand final and conditional reset; class/hand filters, graph/list view, horizontal scroll/full screen, athlete tracing, optional loss paths and top finishers. Production retains byes, show/hide and authorized undo/reset/cancel. |
| Tables & announcer | Large per-table current athletes, class/hand/round, quick winner action, current/next queue and call state. Manual and automatic assignments share athlete-conflict checks. |
| Public display | Event title, table panels, current athletes, bracket tracking, loss-colored roster with textual status, shared on-deck preview, winner overlay and completed top-three cards. Larger type and reduced motion. |
| Platform administration | Same design tokens; clear privileged context, reason entry and audit detail. No MFA setup/challenge during the deferred period. |

Registration, brackets and display eventually need more controls than shown in the small concept. A polished prototype is not evidence that L01–L20 are implemented; the roadmap parity checklist remains authoritative.

## Nonsocial account flow

Create Account shows display name, email, country code/cell number, password and confirmation. Explain next to the cell field: **Private contact information. You'll sign in with your email.** Provide email confirmation and email password recovery. Passwords are handled by the identity provider; phone values go into private contact storage, not public profile data or token metadata. Family members can share a contact number without their identities being merged.

Google, Facebook and Microsoft appear **above** the email form, with equal prominence, colored provider icons and full action labels. An **Or register with email** divider leads into the existing email/private-cell/password form. Icon provenance is in the [asset notes](design-preview/assets/README.md). On social signup, collect missing contact/profile information through a short completion step and retain the same identity. Social connection is not permission to manage an organization. Do not require authenticator enrollment, a text-message challenge or a cell number as a login name.

## Registration sharing view

Event control includes **Share registration** and **Share & QR**. Use a copyable registration address and phone sharing/print actions beside a plain black-on-white QR card. The code stays white-backed in both app themes; print layout contains only public event details, the QR, a written link and scan instructions. PNG/SVG saves and browser printing work locally in the preview. The example destination is visibly marked not live, including on paper. Users can supply an existing published URL in the local utility; production uses the selected event's server-derived address. See [15](15-registration-sharing.md).

The preview validates ordinary form shape and password matching only to illustrate UX, then discards values. It does not simulate successful account creation, send verification emails or implement authentication. Sample social buttons explain their preview state instead of attempting external sign-in.

## Component and expansion rules

Build a shared AppShell, organization/event selector, PageHeader, Panel, MetricCard, StatusBadge, DataTable, filters, form fields, empty/loading/error states, confirmation/impact dialogs, bracket canvas, table match card and display panel. Use the reference colors with reviewed shadcn primitives where useful. Design tokens live centrally; avoid per-feature copies of entire stylesheets.

Add a new feature as a module and navigation destination with a permission-aware route, common page header, shared controls and consistent empty/error states. Preserve URL/event scope through navigation. Phone/private profile fields must never be added to generic tables automatically. Use a table caption and real links/buttons for keyboard navigation; dialogs manage focus and return it on close.

Initial appearance is **dark**, including a fresh browser and account/signup pages. Light appearance is available through the theme toggle; the production app can remember an explicit user selection. A system light preference must not override the initial dark default. Responsive navigation must stay available on phones: the reference hides its desktop sidebar at smaller widths, so the new app needs a deliberate mobile menu. Keep wide bracket/table content scrollable without making the whole page overflow.

## Bracket and results reference update

The user chose [this AERS event](https://www.aersarm.com/tournament/2026-10-24-2026-arizona-state-fair-armwrestling-championship) as a visual reference. Its rendered bracket uses separate winners/losers bands with round columns leading to finals, hand/division/weight filters, top finishers, bracket/list views and horizontal scrolling/full screen. It explicitly labels estimated reconstruction from recorded matches; the new application must display its saved draw directly and retain provenance for incomplete historic imports. The [US Armwrestling results page](https://usarmwrestling.com/tournament-results) points visitors to AERS; the initial web text alone did not expose a second independent bracket implementation.

The [updated bracket preview](design-preview/index.html#brackets) uses an internally consistent eight-athlete fixture with 15 possible match nodes: winners rounds, losers rounds, a grand final and conditional reset. Its controls can show first-loss paths, trace an athlete across both lanes, switch hand/division labels, open a match list, preview a required reset and display completed top-three results. Demo filters reuse a synthetic fixture; production draws remain independent per division/arm. These are visual demonstrations, not production scoring commands.

The supplied IFA rulebook is recorded in [14](14-bracket-rules-and-references.md). The preview preserves the existing double-elimination final-reset concept, without claiming all rules have been implemented or certified.

The user's local `bracket-screenshots/` references refine the chart style: compact athlete name bars, gold winner text/background, subdued opponents, thin orthogonal connectors, an upper/lower dashed divider, a champion strip/terminal and win–loss figures beside top finishers. The app shell remains purple and dark by default. Match IDs remain available, and each noninitial athlete slot identifies its originating winner/loser match in the tooltip. The paper example demonstrates staged entry into the losers rounds; its exact seed order and field size are not copied into the eight-athlete fixture. Production layout must derive from the actual bracket graph rather than assume the preview's fixed coordinates or round labels fit every field.

## Preview review checklist

- [ ] Purple palette and restrained reference style match the desired direction.
- [ ] Dashboard labels and organization/event hierarchy are clear.
- [ ] Event-day information remains prominent at laptop/tablet size.
- [ ] Email/cell/password form and optional social choices read correctly.
- [ ] Mobile navigation, dark appearance and keyboard focus are acceptable.
- [ ] Production parity features are implemented and tested before any local-app replacement; this item cannot be approved from a visual preview alone.
