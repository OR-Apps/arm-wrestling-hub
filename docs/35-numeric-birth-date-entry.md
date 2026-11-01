# Numeric birth-date entry candidate

This work is on `codex/numeric-birth-date-fields`. It is not a released or deployed application change. Production remains the recorded v0.8.1; no version tag or applied migration has changed.

## Implemented registration control

Tournament registration and its existing-entry editing path now use a single numeric text input in `MMDDYYYY` order, for example `07041990`. The visible control retains only ASCII digits, limits input to eight characters, requests a numeric phone keyboard, includes a linked format hint and has no native date-picker dropdown. A pasted formatted US date has its separators removed before applying the length limit.

Partial and impossible dates fail browser validation. The same pure conversion runs before registration submission, checking month/day bounds and Gregorian leap years without timezone-dependent date parsing. Optional blank values remain optional. The server continues to receive its existing ISO `YYYY-MM-DD` value, with unchanged API date/age/eligibility validation. Existing private entrant dates convert back to eight digits when loaded. No registration or stored birth-date records are rewritten by changing this presentation.

The reusable input lives in `saas/src/components/birth-date-input.tsx`; pure date conversion is in `saas/src/domain/birth-date.ts`. Purpose comments explain the API representation, calendar validation and formatted-paste handling. Existing profile visibility, contact privacy, consent, guardian rules and access boundaries remain unchanged.

## Profile scope awaiting clarification

The owner requested registration and profile controls. Inspection found an existing birth-date picker only in tournament registration. Current signup, My profile and puller-profile editing do not collect a birth date. An asynchronous clarification asks whether to add a new optional private birth date to My profile and reuse it for registration, or only replace the existing registration control.

No new account/profile birth-date storage, endpoint, signup field or migration has been added while that scope is undecided. Reusing an account birth date must not expose it through public puller profiles, account-name search or unrelated promoter access. A profile addition would require its own private data/API design, reviewed additive migration and privacy tests; the current candidate does not silently introduce those changes. The initial commentary's signup/profile replacement plan was refined after inspecting the actual fields.

## Actual local validation

- Reviewed skill installation/verification passes for ten packages and 139 files, with zero installed writes.
- Production build, type check, ESLint and format checks pass.
- All 224 unit cases pass, including 18 new calendar/format cases and the unchanged 132 frozen Flask graphs.
- All 134 existing local database checks plus historical imports pass. These use isolated local services, not hosted data.
- Both focused registration browser flows and the complete 21-flow browser suite pass. The extended flow checks letters, extra digits, an incomplete year, an invalid leap day, formatted paste, actual ISO persistence, reloaded numeric display and absence of the birth date in the public tournament payload.

These are local candidate checks, not online-release evidence. Hosted records, credentials, account roles, pending signup, mail worker, deferred MFA/signup-confirmation/follow-email settings and applied migrations are untouched. A deployment/version decision follows resolution of the profile scope and the normal checked PR/tagged-release process.
