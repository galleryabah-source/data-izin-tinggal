# Backup/Recovery Production Release Gate

**Status:** BLOCKED — NOT APPROVED FOR PRODUCTION  
**Scope:** PR stack #433–#441 and the canonical Google Apps Script deployment workflow.  
**Timezone:** Asia/Jakarta.

## 1. Current repository topology

The backup/recovery work is not a single PR directly targeting `main`. It is a dependent branch stack:

| PR | Head branch | Base branch | State |
|---|---|---|---|
| #433 | `security/snapshot-create-serialization-2026-12-28` | `security/backup-folder-config-lock-2026-12-28` | Open, Draft |
| #434 | `security/snapshot-integrity-status-2026-12-28` | PR #433 head | Open, Draft |
| #435 | `docs/backup-recovery-runtime-uat-plan-2026-12-28` | PR #434 head | Open, Draft |
| #436 | `security/snapshot-manifest-uniqueness-2026-12-28` | PR #435 head | Open, Draft |
| #437 | `security/snapshot-verification-consistency-2026-12-28` | PR #436 head | Open, Draft |
| #439 | `security/snapshot-verification-serialization-2026-12-28` | PR #437 head | Open, Draft |
| #440 | `design/trusted-snapshot-verification-evidence-2026-12-28` | PR #439 head | Open, Draft |
| #441 | `feat/audit-event-correlation-id-2026-12-28` | PR #440 head | Open, Draft |

PR #438 is a sibling correction branch based on PR #437. Its test correction was incorporated into the later verification-serialization work; do not merge the sibling branch blindly.

At the recorded audit, PR #441 head was `f7db9f044a4890021049928bb0141ba0472e8f16`, and its latest observed RPC Security Contract workflow run #831 passed. No PR in the stack was merged. No PR review submissions or inline review threads were present.

## 2. Main divergence and scope warning

Comparing PR #441 head to `main` showed 154 commits ahead and 0 behind. The comparison included changes outside the backup/recovery feature, including Daily Input, Import, Dataset, Office Reference, Period Closing, Source Connector, UI, and import-idempotency work.

This is not a safe basis for merging PR #441 directly into `main`. Before production release, the owner/reviewer must identify the intended complete release scope, map every inherited commit to an approved PR, and exclude unrelated or unreviewed changes. Do not merge the entire branch stack as a shortcut.

## 3. Production workflow behavior

The canonical workflow is `.github/workflows/deploy-gas.yml` on `main`.

- Pushes to `main` that change deployable `gas/**` source trigger validation and production deployment.
- The deploy job targets the canonical Apps Script deployment ID and GitHub Environment `production`.
- The workflow runs `npm test`, verifies clasp ignore rules, checks Apps Script version capacity, pushes source, creates an immutable Apps Script version, and updates the canonical deployment.
- The workflow uploads a deployment evidence manifest.
- `workflow_dispatch` is declared, but the deploy job condition requires a push to `refs/heads/main`; manually dispatching the workflow does not satisfy that condition.
- No separate UAT deployment target exists in this workflow.

Never use the production workflow to provision UAT. Never alter production secrets or Script Properties as part of UAT preparation.

## 4. Mandatory release gates

A production release is blocked until all of these have evidence:

1. **Scope isolation:** release branch/PR targets `main` and contains only explicitly approved changes.
2. **Review:** independent code review completed; all review threads resolved; owner approval recorded.
3. **CI:** latest head commit has successful required workflows; no later source changes remain untested.
4. **Runtime UAT:** isolated Apps Script project, synthetic spreadsheet, dedicated Drive folder, and UAT-only Script Properties exist; 22 scenarios are executed independently across all three supported datasets where applicable.
5. **Integrity positive and negative paths:** a synthetic valid snapshot passes live verification; mutations to source, snapshot, manifest, folder, schema, and audit evidence fail closed.
6. **Operational safety:** authorization, lock behavior, execution limits, error handling, and Recovery Center status are verified in Apps Script runtime.
7. **Rollback:** previous production Apps Script version and deployment configuration are recorded; owner-approved rollback procedure is tested or otherwise evidenced; retained version capacity is confirmed.
8. **Data boundary:** no canonical monthly dataset, production snapshot, production Script Property, or production audit record is modified during testing.
9. **Deployment evidence:** after explicit production release approval, capture GitHub run ID, commit SHA, Apps Script version, deployment ID, timestamp, and post-deploy smoke-test results.

## 5. Runtime UAT status

The UAT setup guide is `BACKUP-RECOVERY-UAT-ENVIRONMENT-SETUP.md`; the test plan is `BACKUP-RECOVERY-RUNTIME-UAT-PLAN.md`.

At this audit:
- UAT Apps Script project: NOT CREATED / NOT VERIFIED.
- Synthetic UAT spreadsheet: NOT CREATED / NOT VERIFIED.
- UAT Drive folder: NOT CREATED / NOT VERIFIED.
- UAT-only Script Properties: NOT CONFIGURED / NOT VERIFIED.
- UAT deployment/version: NOT CREATED / NOT VERIFIED.
- Runtime scenarios: NOT EXECUTED.
- Restore: DISABLED.

A passing Node.js contract test is not evidence of Apps Script runtime success.

## 6. Release decision

**Decision: NO-GO for production deployment.**

Reason: the dependent PR stack remains Draft/unmerged, PR #441 is not directly based on `main`, its branch comparison contains 154 commits across multiple feature areas, runtime UAT has not been executed, and rollback readiness is not evidenced.

Next permitted work: provision the isolated UAT resources; run and record runtime tests; then create a narrowly scoped, reviewed release PR to `main`. Only after every gate passes and the owner explicitly approves production release may the canonical `main` deployment workflow run.

This document records repository and workflow findings. It does not authorize a production deployment and does not claim that UAT or rollback has been completed.
