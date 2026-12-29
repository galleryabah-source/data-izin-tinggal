# Phase 9 — Owner-approved exception activation release

**Release mode:** `OWNER_APPROVED_WITH_EXCEPTIONS`  
**Decision basis:** application-owner authorization recorded in `PHASE-9-DAILY-MEASURE-APPROVAL-TEMPLATE.md` on 2026-10-16.  
**Gate truth:** Gate 9.1 remains `BLOCKED` until all per-measure and cross-cutting decisions are completed. This release does not relabel the gate as PASS.

## Activation contract

The reviewed code release opens the independent code-level kill switch. Runtime activation then requires all of:

1. `DAILY_INPUT_ENABLED=true`
2. Either `DAILY_INPUT_GATE_9_1=PASS` or exact `DAILY_INPUT_OWNER_OVERRIDE=APPROVED_WITH_EXCEPTIONS`
3. An explicitly configured `DAILY_INPUT_SPREADSHEET_ID` different from canonical `SPREADSHEET_ID`
4. Both dedicated ledger and audit tabs with exact expected headers and frozen header row
5. Server-side permission checks and post-lock reauthorization for every mutation

The override is exact-match only. Values such as `true`, `1`, `APPROVED`, or whitespace variants other than surrounding whitespace are rejected. An invalid non-empty override produces a blocker. It cannot bypass the feature flag, code release guard, staging identity/schema checks, RBAC, audit persistence, or mutation lifecycle.

## Visible policy state

When the exception is used, the policy endpoint returns:

- `enabled=true` only if every independent runtime prerequisite passes;
- `gateStatus=BLOCKED` (the gate is never rewritten);
- `ownerOverride=true`;
- `activationMode=OWNER_APPROVED_WITH_EXCEPTIONS`;
- `exceptions=[GATE_9_1_REMAINING_DECISIONS]`.

The UI must display the exception mode and the remaining decisions. Do not show the workspace as standard Gate 9.1 PASS.

## Scope and data protection

- Daily Izin Tinggal and Paspor records remain in the isolated daily staging spreadsheet.
- Existing monthly canonical datasets, monthly import paths, registry identity, and historical baselines are not modified.
- The application uses the owner-approved common counting basis: completed services or issued documents on the original operational date.
- Late entry preserves the original operational date and requires reason and audit evidence.
- The 13 Izin Tinggal and 4 Paspor per-measure definitions and workflow details remain tracked as explicit exceptions for follow-up.
- No daily-to-monthly write-back is authorized by this release.

## Release evidence

Automated contract tests cover exact override matching, standard Gate 9.1 PASS, invalid override values, feature-flag independence, staging identity isolation, and post-lock authorization. Repository CI is required before merge. The project owner has explicitly requested no separate UAT workflow; this does not convert static CI into a claim of live Google Apps Script runtime verification.

## Operational configuration

The production CONFIG store must contain the exact row `DAILY_INPUT_OWNER_OVERRIDE | APPROVED_WITH_EXCEPTIONS` and `DAILY_INPUT_ENABLED | true`. The existing `DAILY_INPUT_GATE_9_1` value is preserved and remains visible. Do not alter canonical monthly data or use the canonical spreadsheet as the daily staging store.
