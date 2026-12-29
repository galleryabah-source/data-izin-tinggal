# Backup/Recovery Production Release Isolation

**Branch:** `release/backup-recovery-production-2026-12-28`  
**Base:** `main`  
**Status:** RELEASE CANDIDATE — LATEST CODE/TEST CI PASSED; RUNTIME UAT AND INDEPENDENT REVIEW OPEN; NOT APPROVED FOR PRODUCTION  
**PR:** #442  
**Last CI-verified code/test head:** `3f2b0a8edd030ac46f70b923ff264c165a1cfbf0`  
**Latest documentation/PR head at this update:** `3f2b0a8edd030ac46f70b923ff264c165a1cfbf0`

## Objective

Prepare a narrowly scoped release candidate directly from `main`, avoiding the inherited multi-feature branch stack behind PR #441. This branch is deliberately created from `main`; it does not contain the 157-commit development stack.

## Required production code scope

The candidate is limited to the minimum coherent set of changes required for backup/recovery integrity:

- Snapshot creation serialization and authorization.
- Snapshot verification serialization and source-stability checks.
- Explicit dataset routing for Residence, Passport monthly, and Passport 2025.
- Manifest uniqueness, identity, schema, checksum, and row-count validation.
- Audit event correlation and live evidence revalidation.
- Verification audit lifecycle: the latest appended event for a snapshot is authoritative; older attempts remain in the append-only audit history, and a latest failed attempt cannot be masked by an older success. Event IDs must be non-empty and globally unique.
- Recovery Center read-only readiness reporting; restore remains disabled.
- Contract tests for the above behavior.

Only selected hunks were ported. The full source diff was reviewed for scope; unrelated Daily Input, Import, Dataset, Office Reference, Period Closing, Source Connector, and UI features are excluded.

## Dependency audit

Source-level dependency mapping has been completed for the release candidate.

- Existing dependencies on `main` include the active dataset contract lookup, permission enforcement, audit log schema, and backup configuration.
- Release-local helpers cover manifest fingerprinting, source fingerprinting, configured-folder membership validation, verification locking, and live evidence correlation.
- Passport 2025 retains its historical literal backslash-n checksum separator; Passport monthly retains its newline separator. These formats must not be normalized.
- The recovery reader validates live source, snapshot, manifest, schema, and folder evidence. Audit correlation alone cannot certify integrity.

## Automated verification

Verified on PR source/test head `1bf699ae25a7402c82b85c6f911191501a46d295`:

- RPC Security Contract workflow run `52251645064`: **success**; job “RPC manifest and guard contract” and all steps completed successfully.
- Deploy Google Apps Script workflow run `52251645065`: validation job “validate” and `npm test` completed successfully; deploy job was **skipped** for the pull-request event.
- Earlier code/test-head runs `52251580579` and `52251580657` also passed. The latest workflow pair above ran on documentation/PR head `3f8834d5d3fc202d897daf87cfc43b11e9193553`; the current documentation-only commit does not change executable source or tests and did not create another workflow run.
- Google Apps Script deployment is not authorized by this PR event and has not been performed.

The snapshot evidence contract test now includes both fail-closed negative cases and a positive Residence fixture that exercises matching live source, snapshot, manifest fingerprint, schema signature, row counts, audit correlation, and configured-folder membership. The fixture asserts that every evidence check is true and the result is `INTEGRITY_REVALIDATED_LIVE`.

## Deployment trigger and release hazard

The current `.github/workflows/deploy-gas.yml` deploy job runs only for a push to `refs/heads/main` when the validation job detects deployable Apps Script source changes. A merge of this PR into `main` can therefore trigger the production deployment workflow automatically; merging is not a documentation-only action and must be treated as a production release operation. The deploy job uses the GitHub `production` environment, configures clasp credentials from repository secrets, pushes Apps Script source, creates a version, and updates the configured deployment. Do not merge until the owner has explicitly authorized that production release and the runtime/rollback gates above are satisfied.

The workflow records a deployment evidence artifact after a successful deploy, but this does not replace pre-release capture of the currently active production version and a validated rollback path.

## Release gates

- [x] Source-level dependency map completed.
- [x] Only selected Backup/Recovery hunks ported and scope reviewed.
- [x] Contract tests included in the canonical `npm test` suite.
- [x] Latest Backup/Recovery code head passes CI.
- [x] Source-level review by the implementation owner completed.
- [ ] Independent review by another reviewer completed.
- [ ] Runtime Apps Script verification completed in an approved non-production or controlled environment.
- [ ] Existing production Apps Script version/deployment recorded for rollback.
- [ ] Rollback procedure and evidence validated.
- [ ] Production configuration and canonical datasets confirmed unchanged by the release.
- [ ] Owner explicitly authorizes production release after reviewing the exact PR diff.

## Cross-dataset verification coverage review

The automated evidence-reader suite currently has a positive live-revalidation fixture for Residence. It also exercises fail-closed behavior, repeated successful attempts, success followed by failure, failure followed by remediation, duplicate/corrupted event IDs, and malformed details using the reader harness. Static contract assertions confirm explicit Passport monthly and Passport 2025 routes and preserve their distinct checksum separators. However, this is not equivalent to positive end-to-end live fixtures for both Passport datasets, nor does it establish Google Apps Script runtime behavior. Keep runtime verification open until controlled-environment checks exercise all three dataset routes against real Apps Script/Drive/Sheets services without modifying canonical production data.

## Operational preflight checklist (read-only)

Before any production release, capture and independently verify:

- Current Apps Script deployment ID, active version number, deployment description, and current production source/version mapping.
- Current retained Apps Script version count and the exact rollback target.
- GitHub production environment protection rules and required reviewers (these settings were not verified through the available repository connection).
- Backup folder ID and access/membership behavior in a controlled environment, without moving or modifying production backup files.
- Canonical dataset identifiers, schema signatures, row counts, and checksums before/after the controlled release rehearsal.
- A rollback rehearsal that restores the prior deployment version without changing canonical spreadsheet data or Script Properties.

Do not treat the existence of a `production` environment declaration in workflow YAML as proof that required reviewers or approval gates are configured in GitHub settings.

## Explicit exclusions

Do not enable restore. Do not change production Script Properties, canonical monthly datasets, existing backup folders, or production spreadsheet contents during release preparation.

Do not merge or deploy before the remaining release gates and explicit owner approval are complete.

## Current state

PR #442 remains Draft and unmerged. At the latest comparison, the branch is 58 commits ahead and 0 behind `main`; GitHub reports it mergeable. CI passed for executable code/test head `bc456065630f6d9945630918856f6961fed96cd1`. The subsequent explicit-finalization-ownership correction at `848a2174e224f619cde4d4a8167980c44b0ba8a7` changes executable source and a contract test; workflow results for that correction have not yet appeared in the GitHub workflow-run query. Do not describe the latest head as CI-verified until both required workflows pass. CI success does not constitute Apps Script runtime evidence or production approval. This document is a release-control record, not a claim that runtime verification, rollback validation, or production deployment has completed.

## Latest cross-dataset fixture and CI update

On test commit `fdcd76c7cdae22c340fdd661a8743087950e015f`, the first CI run exposed a test-harness source-string escaping error in the newly added Passport positive fixtures. The production Apps Script source was not changed by that correction. The test factory string was corrected in commit `0270d152ecc18e1c23dc1fda3cdeb198492d1b0c`.

For head `0270d152ecc18e1c23dc1fda3cdeb198492d1b0c`:
- RPC Security Contract run `52252425813`: **success**.
- Deploy Google Apps Script run `52252425764`: validation and `npm test` **success**; deploy job **skipped** because this was a pull-request event.
- Positive live-evidence reader fixtures now cover Residence, Passport monthly, and Passport 2025. Passport monthly uses the canonical newline separator; Passport 2025 uses the historical literal backslash-n separator. These are Node.js contract fixtures, not real Apps Script/Drive/Sheets runtime verification.

No production deployment occurred. Independent review, controlled Apps Script runtime verification, production version capture, rollback validation, and explicit owner release authorization remain open.


## Snapshot selection and finalization hardening — 2026-12-28

- Snapshot candidate ordering in `getLatestSnapshotHealth_` now uses Drive creation time (`getDateCreated()`) rather than mutable last-modified time. Equal creation timestamps use the Drive file ID as a deterministic tie-breaker. This prevents edits to an older snapshot from promoting it ahead of a newer-created snapshot.
- The integrity-status contract asserts immutable creation-time ordering, the deterministic tie-break, and absence of the former mutable last-updated ordering.
- Added `gas/snapshot-finalization-failure-contract.test.js` to the canonical `npm test` command. It covers successful finalization ordering, create-audit failure with successful cleanup, create-audit failure with cleanup failure requiring reconciliation, final-audit failure, and failure to mark the manifest COMPLETE.
- These are Node.js contract tests with stubs. They do not prove actual Google Drive trash behavior, Apps Script runtime behavior, or production rollback.

Latest change sequence:
- `b351fa4666c31119551ca6a3a8378dbf3b7071f2`: immutable snapshot creation-time selection.
- `a711b210dee15bacde1335ab1acc604f04319036`: contract assertions for snapshot ordering.
- `7930b19e0eafff61f0a501b6134181da7fcc0892`: finalization interruption and cleanup failure contract.
- `cea879aad500fde9ed7a41139233b741ced837d4`: register the finalization contract in `npm test`.

The CI run for the snapshot ordering changes passed:
- RPC Security Contract run `52252835171`: **success**.
- Deploy Google Apps Script run `52252835489`: validation and `npm test` **success**; deployment job **skipped** for the pull-request event.

The latest finalization-test commits are awaiting workflow discovery/completion. Do not treat them as CI-verified until the new head has successful workflow results.

## Current release gate state

PR #442 remains Draft and unmerged. No production deployment, production RPC, restore activation, production Script Properties change, or canonical dataset mutation was performed. Independent review, controlled Apps Script runtime verification, production deployment/version capture, rollback rehearsal, and explicit owner release authorization remain open.


## Explicit finalization ownership correction — 2026-12-28

A source review after CI passed identified that the three snapshot creators distinguished pre-finalization errors from finalizer-owned errors by parsing error-message prefixes. This was unnecessarily fragile. The creators now use an explicit `finalizationStarted` flag: it is set immediately before invoking the finalizer, and any subsequent exception is rethrown because the finalizer owns rollback/reconciliation. Failures before that point invoke pre-finalization artifact invalidation. This avoids both accidental duplicate cleanup and reliance on error text.

Affected functions:
- `createResidencePermitSnapshotLocked_`
- `createPassportServiceSnapshotLocked_`
- `createPassportServiceMonthly2025SnapshotLocked_`

The serialization contract test now requires the explicit flag and rejects the old message-regex heuristic. This change is source/test hardening only; no production artifacts or canonical data were touched. CI for this new head must pass before this correction is treated as verified.


## CI finding on explicit finalization ownership — 2026-12-28

The first CI attempt after introducing `finalizationStarted` failed in `snapshot-create-serialization-contract.test.js`: its older declaration assertion still expected the exact text `let manifest=null;`. The source now correctly declares `let manifest=null,finalizationStarted=false;`. This was a stale test assertion, not a runtime failure in the snapshot implementation. The assertion was updated in commit `6651a715fb745fdab73e86dcf4b30f189429001a`. The corrected head is awaiting fresh workflow results; do not mark the finalization ownership correction CI-verified until both required workflows pass.


## Snapshot handle initialization coverage — 2026-12-28

A further source review found that `SpreadsheetApp.create(filename)` was inside the cleanup try/catch, but the subsequent `getId()` and `getSheets()[0]` handle initialization occurred just before that guard. The three creators now begin the guard immediately after `SpreadsheetApp.create`; ID and sheet-handle initialization occur inside it. This means a failure while obtaining the initial sheet handle can still enter the cleanup path using the already acquired spreadsheet ID. The serialization contract now asserts this ordering. This remains source-level/Node contract coverage; actual Apps Script runtime behavior is still unverified.


## Artifact cleanup contract coverage — 2026-12-28

Added `gas/snapshot-artifact-cleanup-contract.test.js` to the canonical `npm test` chain. It exercises the actual `trashSnapshotArtifactV1_` helper with stubs and verifies:
- successful Drive lookup, `setTrashed(true)`, and Spreadsheet flush return true;
- Drive lookup failure returns false;
- Drive trash failure returns false;
- Spreadsheet flush failure returns false.

This closes a Node-level behavioral coverage gap around cleanup outcomes. It does not prove live Drive deletion semantics or establish an orphan-reconciliation worker. The current implementation still relies on a surfaced backup ID when cleanup cannot be confirmed; there is no independent automated orphan scanner/reconciler in this release scope. Do not claim orphan reconciliation is implemented. The latest test/package head must pass both CI workflows before this test is treated as verified.


## CI finding — snapshot handle-state assertion — 2026-12-28

The first workflow pair after registering the artifact cleanup test failed at the existing snapshot creation serialization contract. The implementation's declaration had been expanded to include `backupId` and `dataSheet` in the same `let` statement, while the test still searched for the earlier exact substring `let manifest=null,finalizationStarted=false;`. The assertion was stale; the failure occurred before the new cleanup helper test ran. Updated the assertion to match the complete handle-state declaration while retaining the checks for try/catch placement, ordering, and finalization ownership. No production Apps Script logic was changed for this correction. Fresh CI is required.


## Read-only orphan/reconciliation inventory preview — 2026-12-28

Added `getBackupSnapshotReconciliationPreviewV1()` as a protected, read-only RPC (`audit.read`) and classified it in `RpcManifest.js`. It enumerates backup-named files in the configured folder, caps the returned inventory at 200 items, and inspects manifest identity/status without modifying Drive or Sheets.

Current classifications deliberately remain review-only:
- missing or unreadable manifest;
- duplicate manifest keys;
- dataset identity mismatch;
- spreadsheet ID mismatch;
- incomplete/non-COMPLETE manifest;
- COMPLETE manifest that still requires live verification evidence.

The response declares `readOnly:true`, `restoreEnabled:false`, and `PREVIEW_ONLY_NO_DELETE_NO_REPAIR`. It performs no trash, delete, manifest repair, audit append, or spreadsheet write. A COMPLETE manifest is not treated as proof of integrity. This is an inventory preview, not an automated orphan detector or reconciler; manual/external Drive files outside the configured folder and files whose names do not match the known prefixes are not enumerated. CI and UI integration remain pending.


## Recovery Center UI integration — 2026-12-28

The read-only reconciliation preview is now exposed in `gas/index.html` as a manually triggered “Snapshot Reconciliation Preview” panel. The scan is not automatic on page load; an authorized operator explicitly invokes it. The UI displays file name, dataset, manifest status, classification/reason, creation timestamp, spreadsheet ID, and the 200-item truncation indicator. UI contract assertions were added to the reconciliation preview test. No deletion, repair, restore, or audit mutation is exposed.


## Snapshot audit lifecycle correlation — 2026-12-28

The read-only reconciliation inventory now builds an in-memory index of existing audit rows for `BACKUP_SNAPSHOT_CREATE`, `BACKUP_SNAPSHOT_FINALIZE`, and `BACKUP_SNAPSHOT_VERIFY`, keyed by dataset and snapshot spreadsheet ID (`batch_id`). Each inventory item exposes event count and the latest observed status for each lifecycle action. The Recovery Center displays this summary. Missing audit rows are reported as no matching events; an unreadable or incompatible audit log is reported as unavailable. This is correlation metadata only: it does not establish snapshot integrity, replace the live verification evidence reader, or automatically classify/delete/repair an orphan. No audit rows or snapshot artifacts are modified.


## Audit correlation fail-closed hardening — 2026-12-28

The audit correlation index now requires the `event_id` column and excludes lifecycle rows whose event ID is blank or not globally unique in the audit sheet. It reports invalid and duplicate event-ID counts separately. Per-action status is derived from the last physical matching row because the audit log is append-only; timestamps are displayed as metadata and are not used to override physical append order. The UI exposes the invalid/duplicate counters so operators can see correlation quality limitations.

Added `gas/snapshot-audit-correlation-contract.test.js` with behavioral fixtures for valid lifecycle correlation, success followed by failure, out-of-order timestamps, duplicate event IDs, blank IDs, missing audit sheet, incompatible schema, and audit read failure. Registered the test in the canonical `npm test` script. These are Node.js helper-level fixtures, not live Apps Script audit-sheet tests. Invalid/duplicate events are excluded from correlation and do not certify snapshot integrity.


## Snapshot lifecycle assessment — 2026-12-28

The reconciliation preview now evaluates audit lifecycle completeness against manifest status. It distinguishes unavailable audit, no matching lifecycle events, missing/failed create event, incomplete manifest, missing/failed finalization event for a COMPLETE manifest, failed latest verification, successful audit verification requiring live revalidation, and no successful verification event. The assessment always returns `integrityVerified:false`; audit lifecycle metadata can never independently certify integrity. The Recovery Center displays this assessment and its reason. Behavioral helper tests cover these cases.


## Lifecycle assessment summary — 2026-12-28

The reconciliation response now includes counts grouped by lifecycle assessment status, and the Recovery Center displays the summary alongside audit-ID quality counters. Counts are derived only from the returned inventory (maximum 200 items), so when the scan is truncated they describe the displayed subset, not necessarily every matching file in the folder.


## Manifest identity and metadata assessment — 2026-12-28

The read-only reconciliation preview now checks the required manifest keys (`snapshot_id`, `backup_spreadsheet_id`, `dataset_key`, `schema_version`, `schema_signature`, `source_spreadsheet_id`, `source_sheet`, `row_count`, `content_sha256`, and `status`). It checks snapshot ID and backup spreadsheet ID against the Drive file ID, dataset identity against the filename-derived dataset route, schema version support, non-negative integer row-count representation, and SHA-256 checksum shape. Findings remain review-only. A structurally valid manifest still requires live verification; the preview does not recompute source/snapshot checksums or certify integrity.


## Identity and schema-version contract correction — 2026-12-28

A cross-path review found two preview/live-evidence assumptions that did not match the snapshot creators:

- `snapshot_id` is a logical UUID generated by the application; `backup_spreadsheet_id` is the Google Sheets/Drive file ID. They are distinct identifiers. Reconciliation now requires a non-empty logical ID and compares only `backup_spreadsheet_id` to the opened Drive file ID. Live evidence likewise checks that the logical ID is present and independently binds the backup spreadsheet ID to the opened file.
- Snapshot schema versions are dataset-contract-specific. The preview performs a positive-integer format check instead of hardcoding version `1`; live verification compares the manifest version to the active dataset contract.

The cross-dataset positive Node fixtures now use distinct logical snapshot IDs and Drive IDs, and the manifest preview contract tests this distinction plus malformed schema versions. These remain automated contract fixtures; controlled Apps Script runtime verification is still open.


## Controlled rollback workflow — 2026-12-28

Added `.github/workflows/rollback-gas.yml`, a manual-only workflow that is restricted to dispatch from `main` and binds to the `production` GitHub environment. It requires an explicit existing Apps Script version number and a non-empty incident/change reason. It shares the production deployment concurrency group with `deploy-gas.yml`, validates the selected version against `clasp versions`, captures the current deployment mapping, updates the existing deployment ID to the selected immutable version, then captures and checks the resulting deployment mapping and uploads rollback evidence.

The rollback workflow does not run `clasp push` and does not create a new Apps Script version. It is not invoked by PR events or ordinary pushes. The workflow contract is registered in `npm test`. This source-level test does not validate clasp output against the live Apps Script project; a controlled rehearsal and confirmation of GitHub production environment protection settings are still required. No rollback or production deployment has been executed by this change.

## Current release gate update — 2026-12-28

PR #442 remains Draft and unmerged. The latest verified code/test head before the rollback workflow addition is `f14a34d42ff0fd345c06ceae976bb97538d5fede`: RPC Security Contract run `52256205077` succeeded; Deploy Google Apps Script run `52256205126` validation and `npm test` succeeded, with the deploy job skipped for the pull-request event. The rollback workflow and its contract test were added after that CI pair; their current head requires a fresh workflow run. Production deployment and rollback remain unexecuted. The existence of an `environment: production` declaration does not prove required reviewers are configured; verify GitHub environment protection settings separately.


## Rollback workflow CI result — 2026-12-28

The rollback workflow contract and its registration in `npm test` passed on test commit `5bb450a7b1ee9606d670f3315312e5d12245260f`:

- Deploy Google Apps Script run `52256486383`: validation and `npm test` **success**; production deploy job **skipped** for the pull-request event.
- RPC Security Contract run `52256486254`: **success**.

The subsequent documentation-only head is `e338fc6101aad76ab1ff1b64e1337ad75c73f8b7`. PR #442 remains Draft, unmerged, and mergeable; it is 120 commits ahead and 0 behind `main`. The manual rollback workflow itself has not been dispatched. Its clasp output assumptions and actual GitHub environment approval configuration still require controlled operational validation before it can be relied on for a production incident.


## Rollback precondition hardening — 2026-12-28

The rollback workflow now verifies that the configured production deployment ID appears exactly once in the pre-update `clasp deployments` output before attempting an update. After the update it requires exactly one matching deployment entry and checks that the entry reports the requested target version. The workflow contract test asserts both uniqueness checks. This reduces the risk of proceeding with an unresolved or ambiguous deployment mapping; it does not replace a live controlled rehearsal or independent confirmation of the CLI output format for the connected Apps Script project.


## CI result — rollback precondition hardening — 2026-12-28

For code/test commit `416fba1abea3a14ca0b4cdc4fe37b17d3fc92d9a`:
- Deploy Google Apps Script run `52256729320`: validation and `npm test` **success**; production deploy job **skipped** for the pull-request event.
- RPC Security Contract run `52256729234`: **success**; repository test suite completed successfully.

The latest documentation head is `3aa8d785873bda76a36e5c9b6cfa7ae7433b1b9d`. No production deployment or rollback was executed.


## Production deployment preflight and rollback evidence — 2026-12-28

The production deploy workflow now captures the existing configured deployment mapping before `clasp push`. It requires exactly one matching deployment ID, extracts its numeric immutable version, and confirms that version is still present in `clasp versions`. If the active mapping is ambiguous, non-numeric, or the prior version is no longer retained, deployment stops before source push. The pre-deployment mapping and prior version are uploaded as a separate 90-day artifact before mutation.

After deployment, the workflow reads the deployment list again and requires exactly one matching deployment ID at the newly created version. The final evidence manifest records both the prior and new Apps Script version; the final artifact includes before/after deployment mappings. This provides a concrete rollback target and post-deployment mapping evidence. It does not test web-app behavior, API health, user authorization, or dataset invariants; those require a controlled runtime rehearsal.

The contract test in `gas/rollback-workflow-contract.test.js` now covers both rollback and production deployment evidence controls. On commit `cfecd74fd910f769fd7f86c7b79d830b373da5bc`, RPC Security Contract run `52257068575` completed successfully, including the repository test suite. The Deploy Google Apps Script workflow did not produce a run for this head in the workflow-run query; do not claim its separate validation job was run for this latest workflow-file revision. The RPC contract workflow executes the canonical `npm test` suite, but it does not validate GitHub Actions YAML execution semantics.

No production push, version creation, deployment update, or rollback was performed by this PR work.


## Deployment workflow artifact-path correction — 2026-12-28

A source reinspection found the final deployment artifact `path` had been serialized as literal backslash-n characters rather than a YAML block scalar. This was corrected to a proper multiline `path: |` list. The rollback workflow contract test now asserts the multiline artifact path and verifies that the previous production version is passed into the evidence-manifest step. This was a source-level correction; the latest commit did not return a new Actions run in the available workflow-run lookup, so YAML execution on GitHub Actions remains unverified for this exact head.


## Deployment version parser and YAML contract CI — 2026-12-28

Added `gas/deployment-version-contract.test.js` to exercise the exact `sed -nE` expression extracted from `deploy-gas.yml` against valid numeric, trailing-whitespace, non-numeric, and missing-version deployment mappings. Registered it in `npm test`. Clarified the rollback workflow test to assert binding to the `production` environment without implying that required reviewers have been configured.

The first CI attempt exposed a false-negative in the YAML block-scalar test assertion (the workflow file had a valid multiline YAML block, while the test compared an incorrectly escaped string). The assertion was corrected to a whitespace-tolerant regular expression.

On code/test head `065483b41c6964a86730b600b4812b22d2854baf`:
- Deploy Google Apps Script run `52259090382` (1540): validation and `npm test` **success**; deploy job **skipped** for pull-request event.
- RPC Security Contract run `52259090373` (939): **success**, repository test suite completed.

This validates Node contract behavior and the PR validation job, not live Apps Script deployment mapping, the clasp CLI against production, or runtime application behavior. No production deployment or rollback was executed.


## Runtime UAT plan linked to release gate — 2026-12-28

The isolated runtime plan is now included at `docs/BACKUP-RECOVERY-RUNTIME-UAT-PLAN.md`. It defines 15 UAT cases covering successful snapshot lifecycle, checksum and manifest tampering, folder/identity guards, incomplete/duplicate manifest state, permission denial, failure compensation, concurrent creation, and Recovery Center readiness semantics.

The plan explicitly requires a dedicated UAT deployment, synthetic-only source data, a separate UAT backup folder, and no production identifiers or credentials. It remains **PREPARED — NOT EXECUTED**. No UAT resources were created, no runtime test was run, and no production data or deployment was touched. UAT execution requires separate owner approval and confirmed isolated resource IDs.


## Rollback preflight evidence and shared version parser — 2026-12-28

The manual rollback workflow now uploads a preflight artifact before changing the existing production deployment. It contains the exact pre-rollback deployment mapping and the previously active immutable version. This preserves the pre-mutation evidence even if a later deployment update or post-update verification step fails. The final rollback artifact remains separate and contains the post-update mapping plus the rollback evidence manifest.

The deployment and rollback workflows are now required by the Node contract test to use the same sed version extraction expression. This reduces parser drift between deployment preflight and rollback preflight. It does not validate the output format against a live Apps Script project; controlled CLI/runtime rehearsal is still required.

CI on head df8791c64dd40253cd1dd4f0022593ffff3ef693:
- RPC Security Contract run 52260789147 (952): **success**; repository test suite completed.
- Deploy Google Apps Script run 52260789170 (1553): validation and npm test **success**; deploy job **skipped** for pull-request event.

No production deployment, rollback, restore activation, Script Properties change, or canonical dataset mutation was performed.


## Rollback preflight artifact formatting correction and CI — 2026-12-28

The rollback preflight version file now uses a real newline terminator (rather than a literal backslash-n sequence). The rollback workflow contract test explicitly asserts the exact shell command so this formatting regression is caught before release. The preflight artifact is uploaded before the deployment update and contains both the before-mapping and the prior immutable version.

CI on code/test head 920ad114b19d0b3e777626f88fa51af964349667:
- RPC Security Contract run 52260943473 (955): **success**; repository test suite completed.
- Deploy Google Apps Script run 52260943478 (1556): validation and npm test **success**; production deploy job **skipped** for the pull-request event.

No production deployment or rollback was executed. Runtime UAT remains PREPARED — NOT EXECUTED; the live clasp output contract, isolated Apps Script runtime behavior, independent review, and production environment protection remain open release gates.


## Reverse-rollback retained-version guard and line-boundary correction — 2026-12-28

Rollback preflight now requires both the requested target version and the currently active production version to exist in the retained immutable Apps Script version list. The current version is needed as a verified reverse-rollback target if the rollback itself must be undone.

A source review caught a shell-formatting regression in the new guard: the `printf` format had two backslashes, which would emit a literal `\\n` instead of preserving one output line per version. It has been corrected to `printf '%s\\n' "$versions"`, and `gas/rollback-workflow-contract.test.js` now asserts this exact line-boundary contract.

CI on head `65ee4c6d4411629d7262829006c8aaf6db442285`:
- RPC Security Contract run `52261908041` (960): **success**, repository test suite passed.
- Deploy Google Apps Script run `52261908038` (1561): **success**, validation and `npm test` passed; production deployment job was skipped for the pull-request event.

This verifies the repository contract suite and workflow source assertions. It does not verify actual `clasp versions` / `clasp deployments` output from the live Apps Script project. Runtime UAT remains PREPARED — NOT EXECUTED. No production deployment, rollback, restore activation, or canonical data mutation was performed.


## CI recheck after reverse-rollback guard — 2026-12-28

The current PR head `6b8d70bca2b944eeac99205c758308799c52c41a` was rechecked after the workflow and test changes:
- RPC Security Contract run `52261984609` (961): **success**; repository test suite passed.
- Deploy Google Apps Script run `52261984465` (1562): validation and `npm test` **success**; deploy job **skipped** because this is a pull-request event.

The latest workflow source confirms the rollback guard uses `printf '%s\\n' "$versions"` before the retained-version lookup. The PR is still Draft and unmerged. No independent review is present in the PR review list, and no review threads are currently returned. Runtime UAT and live `clasp` output compatibility remain unverified; no production deployment or rollback was performed.


## Failure-safe workflow execution status — 2026-12-28

A further workflow audit identified an evidence gap: if a deployment/rollback step failed before the final success evidence manifest was written, the preflight artifact could remain but there was no dedicated terminal job-status record. The deploy and rollback workflows now each write and upload a uniquely named `*-run-status` artifact under `if: always()`. This record captures job status, run ID/attempt, commit SHA, and ref, and explicitly points to the detailed success evidence manifest when present. It does not claim that a failed run's deployment mapping was verified; the preflight evidence remains separate.

The status-record shell output uses real newline delimiters and has a contract assertion. CI on head `b74d810e48b88cf6e93b7ab1f96342d39bd74f74`:
- Deploy Google Apps Script run `52262472610` (1565): **success**; `npm test` passed; production deploy job skipped on PR.
- RPC Security Contract run `52262472678` (964): **success**; repository test suite passed.

PR #442 remains Draft, open, unmerged, and GitHub currently reports mergeable. Runtime UAT, live `clasp` output compatibility, and independent review remain outstanding. No production deployment, rollback, restore, or canonical data mutation was performed.


## Release status reconciliation — 2026-12-28

This section supersedes older interim status statements above where their head SHAs, commit counts, or CI run numbers are no longer current.

- Current PR head at this reconciliation: `3f2b0a8edd030ac46f70b923ff264c165a1cfbf0`.
- RPC Security Contract run `52262550257` (965): **success**.
- Deploy Google Apps Script run `52262550219` (1566): validation and `npm test` **success**; production deploy job **skipped** because the event was a pull request.
- PR #442 is still Draft, open, and unmerged. GitHub reported mergeable at the last read. The branch comparison reported 173 commits ahead and 0 behind `main` at the previous head check; refresh before any merge action.
- No independent review has been submitted. No review threads were returned.
- Runtime UAT is still **NOT EXECUTED**. No dedicated UAT Apps Script deployment, synthetic source spreadsheet, or isolated backup folder is provisioned through the available connected tools. Live `clasp versions` / `clasp deployments` output compatibility has not been established.
- The production deploy workflow is push-to-main triggered for deployable Apps Script source. Merging this PR is therefore a production release operation, not merely code integration.

**Current decision:** keep PR Draft and do not merge/deploy until isolated runtime UAT and independent review are complete, production version mapping and rollback target are confirmed, and the owner has reviewed the exact final diff. No production deployment, rollback, restore activation, Script Properties change, or canonical dataset mutation has occurred.

## Release status reconciliation — latest CI refresh — 2026-12-28

This entry supersedes the earlier reconciliation above for the current PR/CI state.

- Current PR #442 head: `f6750ee203293ac68f8c969dbdb85e2349a01c99`.
- RPC Security Contract run `52262856797`: **success**; the repository test-suite job completed successfully.
- Deploy Google Apps Script run `52262856820`: **success**; validation and `npm test` completed successfully. The production `deploy` job was **skipped** because this run was triggered by a pull request.
- GitHub currently reports PR #442 as **open, Draft, unmerged, and mergeable**. The PR contains 174 commits and 25 changed files at this refresh.
- No independent review submission or inline review thread is present.
- Runtime UAT remains **PREPARED — NOT EXECUTED**. Dedicated isolated Apps Script deployment, synthetic source spreadsheet, and isolated backup folder are not available through the connected tools. Live `clasp versions` and `clasp deployments` output compatibility is therefore still unverified.
- The production deployment workflow is triggered by qualifying pushes to `main`. Merging this PR with deployable Apps Script changes would initiate a production deployment path; PR CI itself did not deploy production.

**Release decision:** retain Draft status. Do not merge or deploy until isolated runtime UAT, independent review, live deployment/version mapping verification, rollback rehearsal, and owner review of the exact final diff are complete. No production deployment, rollback, restore activation, Script Properties change, or canonical dataset mutation was performed by this refresh.

## Verification exception audit hardening — 2026-12-28

A source-level review found that verification outcomes represented as integrity mismatches were appended to the audit log, but exceptions raised before result construction (for example, missing snapshot or runtime access failure) could escape without a correlated FAILED verification event. This could leave a prior successful verification as the newest persisted event until live revalidation detected the current problem.

The three snapshot verification entrypoints now execute through a shared failure-audit wrapper while holding the existing Script Lock. When an authorized verification operation throws, the wrapper attempts to append a correlated `BACKUP_SNAPSHOT_VERIFY` event with FAILED status, the dataset/snapshot identity, actor, timestamp, and exception reason, then rethrows the original exception. If audit persistence itself fails, the original verification exception is preserved; therefore the failure event is best-effort and not guaranteed when AUDIT_LOG is unavailable.

A dedicated contract test exercises exception propagation, failed-event correlation, and actor capture. The existing source contract was updated to assert all three wrappers use the new failure-audit path.

CI on code/test head `ca5ff5baa09ace22947b30b5073cc4ef0f1ba8b3`:
- RPC Security Contract run `52263755799`: **success**; repository test suite passed.
- Deploy Google Apps Script run `52263755844`: validation and `npm test` **success**; production deploy job **skipped** for the pull-request event.

This remains contract-level verification, not live Apps Script runtime UAT. Runtime UAT, independent review, live clasp output compatibility, and rollback rehearsal remain open. No production deployment, rollback, restore activation, Script Properties change, or canonical dataset mutation was performed.


## Release status reconciliation — current repository refresh — 2026-12-28

This entry supersedes prior PR-head and workflow-run references above. The workflow runs below are attached to the code/test head stated here; a subsequent documentation-only commit did not trigger a new run because no executable source or test files changed.

- Last code/test head verified by CI: `9158678453116d2bbd1546e91a899f8d90d04357`.
- The subsequent documentation reconciliation commit does not modify executable source or tests. PR remains OPEN, DRAFT, UNMERGED, and mergeable; its commit count increased by the documentation-only update.
- RPC Security Contract run [52263822529](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52263822529): **success**.
- Deploy Google Apps Script run [52263822348](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52263822348): validation and `npm test` **success**; production `deploy` job **skipped** for the pull-request event.
- No submitted independent review and no inline review threads are present.
- Runtime UAT remains **PREPARED — NOT EXECUTED**. No isolated Apps Script deployment, synthetic source spreadsheet, or dedicated UAT backup folder has been confirmed.
- The `clasp versions` / `clasp deployments` parsing assumptions remain unverified against live output from the target Apps Script project.
- Rollback workflow contract tests pass, but no live rollback rehearsal has been executed.

A further source review confirmed that the failure-audit wrapper preserves and rethrows the original verification exception. The append helper generates the persisted audit event ID and writes it into the serialized details object before appending. Failure-audit persistence is intentionally best-effort: if `AUDIT_LOG` access or append fails, the verification exception remains primary and a durable FAILED event cannot be guaranteed.

**Current decision:** retain Draft status; do not merge or deploy. The latest CI results establish repository-level contract/test success only. They do not establish Google Apps Script runtime behavior, live Drive/Sheets permissions, production deployment mapping, or rollback success. No production deployment, rollback, restore activation, Script Properties change, or canonical dataset mutation was performed by this refresh.


## Scope clarification — Recovery Center UI — 2026-12-28

The final diff includes a small, intentional UI addition in `gas/index.html`: a read-only Snapshot Reconciliation Preview panel and manual scan action. This is part of the Backup/Recovery scope because it exposes `getBackupSnapshotReconciliationPreviewV1` to authorized operators. It is not a general UI redesign or unrelated application feature. The panel renders inventory and review classifications only; it does not delete, repair, restore, or mutate snapshots. The PR description's previous blanket exclusion of all UI changes was too broad and has been corrected.


## Logical snapshot identity validation — 2026-12-28

A source audit found that the three live snapshot verifiers validated the Drive file ID and content evidence but did not reject a missing or malformed logical `snapshot_id` in the manifest. The verifier could therefore accept an otherwise matching snapshot whose logical identity field was not a UUID.

The release branch now validates `snapshot_id` as a canonical UUID in Residence, Passport monthly, and Passport 2025 verification. Live evidence revalidation applies the same rule, and the read-only reconciliation preview classifies malformed logical IDs as `MANIFEST_SNAPSHOT_ID_INVALID`. A dedicated contract test covers valid, uppercase, blank, malformed, and overlong values, plus all three verifier integrations.

This is source-level hardening only. Runtime Apps Script UAT remains NOT EXECUTED; no production data or Script Properties were changed.


## CI result — logical snapshot identity hardening — 2026-12-28

The first CI attempt exposed two fixture integration gaps: the reconciliation contract harness did not inject the shared UUID validator, and the evidence-reader fixtures still used pre-hardening non-UUID logical IDs. Both test harnesses were corrected; no production or runtime resources were involved.

Final code/test head `aa2c423911350dee9bc67090280bfc21e016e80d`:
- RPC Security Contract run [52267278294](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52267278294): **success**. Repository test suite passed, including Snapshot Verification Evidence Reader and Snapshot Logical ID contracts.
- Deploy Google Apps Script run [52267278211](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52267278211): validation and `npm test` **success**; production deployment job **skipped** for pull-request event.

The failed intermediate CI runs are superseded by these successful runs. Runtime UAT, live clasp output compatibility, independent review, and rollback rehearsal remain outstanding. No production deployment or canonical dataset mutation occurred.


## UUID structural validation and runtime case expansion — 2026-12-29

A follow-up review tightened the logical snapshot identifier contract beyond the generic hexadecimal 8-4-4-4-12 shape. The validator now requires a canonical UUID layout with a supported version nibble (1–8) and RFC variant nibble (8, 9, a, or b). This rejects nil-shaped and malformed version/variant values while retaining case-insensitive matching.

The runtime UAT plan now includes BR-UAT-16 for blank, malformed, invalid-version, invalid-variant, and valid UUID cases. This remains a planned test only; no runtime UAT has been executed.


## CI result — UUID version/variant enforcement — 2026-12-29

The canonical UUID version/variant validator and expanded logical snapshot ID contract passed the full repository test suite at code/test head `14156f30e6229e9c67eb2231dc6bc9be9aaa4fbf`.

- RPC Security Contract run [52417273507](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52417273507): **success**.
- Deploy Google Apps Script run [52417273509](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52417273509): validation and `npm test` **success**; production deployment job **skipped** because this was a pull-request event.
- The test log confirms Read-only Snapshot Reconciliation, Snapshot Verification Evidence Reader, and Snapshot Logical ID contracts passed.

Runtime UAT remains NOT EXECUTED. No production deployment, source mutation, backup-folder mutation, or canonical dataset write occurred.


## Bounded reconciliation inventory scan — 2026-12-29

Source review found that the reconciliation preview capped returned snapshot rows at 200 but still traversed every file in the configured Drive folder. The manual scan now also caps total Drive iterator visits at 5,000 and returns `filesVisited` plus `truncated=true` when the bound is reached. This limits worst-case Apps Script execution time in folders containing many unrelated files. The preview remains read-only; it does not delete, repair, or restore artifacts.


## CI result — bounded reconciliation inventory — 2026-12-29

The reconciliation preview now has a hard limit of 5,000 Drive file iterator visits in addition to the 200 returned-snapshot cap. It reports `filesVisited` and marks the response `truncated` when the scan bound is reached. A behavioral contract fixture exercises a 6,000-file folder and verifies traversal stops at 5,000.

Code/test head `3814973ff91055cf1545a17d3bd3cdaa43474e42`:
- RPC Security Contract run [52418392056](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52418392056): **success**.
- Deploy Google Apps Script run [52418391890](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52418391890): validation and full `npm test` **success**; production deploy job **skipped** for pull-request event.

The first test attempt exposed a test-harness newline escaping issue; the harness was corrected and the subsequent full CI passed. No production deployment or data mutation occurred.


## Reconciliation scan coverage surfaced in Recovery Center — 2026-12-29

The Recovery Center now displays the number of Drive files visited and explicitly warns when the inventory is truncated by either the 200 returned-snapshot limit or the 5,000-file traversal bound. This avoids presenting a bounded partial scan as a complete folder inventory.


## CI result — Recovery Center scan coverage UI — 2026-12-29

The Recovery Center now reports `filesVisited` and explicitly labels the inventory as truncated when the 200-snapshot display cap or 5,000-file traversal cap is reached. The UI contract and full repository test suite passed.

- RPC Security Contract run [52418523403](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52418523403): **success**.
- Deploy Google Apps Script run [52418523438](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52418523438): validation and `npm test` **success**; production deployment job **skipped** for pull-request event.

No production deployment or canonical data mutation occurred.


## Audit correlation identity correction — 2026-12-29

Source audit found that snapshot CREATE and FINALIZE events stored the logical UUID in `AUDIT_LOG.batch_id`, while verification events and Drive reconciliation keyed the same lifecycle by the backup spreadsheet's Drive file ID. This prevented a reliable join across lifecycle events. CREATE, FINALIZE, and invalidation/failure events now use the Drive spreadsheet ID as the canonical `batch_id`; the logical UUID remains explicit in event details as `snapshotId`, alongside `backupSpreadsheetId`. Contract coverage asserts both identities and the join key. Existing historical rows are not rewritten; older events may remain uncorrelated until manually reconciled.


## Legacy audit correlation compatibility — 2026-12-29

The audit correlation index now resolves the canonical Drive snapshot ID from `details.backupSpreadsheetId` or `details.snapshotSpreadsheetId` when present, falling back to the historical `batch_id`. This allows historical CREATE/FINALIZE rows whose batch ID was the logical UUID to correlate with verification rows keyed by Drive ID, without rewriting AUDIT_LOG. Contract coverage combines two legacy lifecycle rows with a current Drive-ID verification row.


## CI result — lifecycle audit identity and legacy correlation — 2026-12-29

The audit lifecycle join key is now the backup Drive spreadsheet ID for new CREATE, FINALIZE, and failure events. The logical UUID remains in event details. The reconciliation index also reads historical `backupSpreadsheetId` / `snapshotSpreadsheetId` fields from event details to correlate older rows whose `batch_id` contains the logical UUID, without rewriting historical audit records.

Code/test head `43d6763b57220963a2b0190117e490aed77f8c76`:
- RPC Security Contract run [52419913168](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52419913168): **success**.
- Deploy Google Apps Script run [52419913160](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52419913160): validation and full `npm test` **success**; production deploy job **skipped** for pull-request event.

The first test attempt exposed a newline escaping defect in the new harness; the harness was corrected and the subsequent full CI passed. No historical AUDIT_LOG rows were rewritten and no production data was changed.


## Audit identity conflict rejection — 2026-12-29

Legacy audit compatibility now distinguishes a legitimate logical UUID `batch_id` from an identity conflict. If a non-UUID batch ID disagrees with `details.backupSpreadsheetId` / `snapshotSpreadsheetId`, the row is excluded from correlation and counted in `identityMismatchCount`. This prevents malformed or contradictory audit details from silently attaching an event to another Drive artifact. The reconciliation response surfaces the mismatch count. No historical audit rows are modified.


## CI result — audit identity conflict rejection — 2026-12-29

The reconciliation audit index now rejects a row when a non-UUID `batch_id` conflicts with the Drive identity in event details. Legitimate legacy logical UUID batch IDs remain compatible. The reconciliation summary exposes `identityMismatchCount`.

Code/test head `9791630a02b69122268e3a0caa6fd69b747e1b19`:
- RPC Security Contract run [52420328203](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52420328203): **success**.
- Deploy Google Apps Script run [52420328198](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52420328198): validation and full `npm test` **success**; production deploy job **skipped** for pull-request event.

The preceding attempt at code/test head `e8d2f709317f85a1204f62fb9f9f7af6cddcdc2f` failed because the isolated contract harness did not inject the canonical UUID validator dependency. The harness was corrected; the latest full CI is green. No production data or historical audit rows were changed.


## Audit identity conflict visibility — 2026-12-29

The Recovery Center status line now exposes the `identityMismatchCount` from the reconciliation API as "konflik identitas", alongside empty and duplicate audit event IDs. The UI contract asserts the new field is rendered so conflicting audit joins are visible to operators.


## CI result — operator visibility for audit identity conflicts — 2026-12-29

Recovery Center now renders the audit `identityMismatchCount` as an explicit "konflik identitas" indicator. Its UI contract and full repository tests passed.

Code/test head `251cf81957c761db937445d8cb3149533adae70d`:
- RPC Security Contract run [52420490165](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52420490165): **success**.
- Deploy Google Apps Script run [52420490182](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52420490182): validation and full `npm test` **success**; production deploy job **skipped** for pull-request event.

No production deployment, historical audit rewrite, or canonical dataset mutation occurred.


## Unknown-handle artifact compensation — 2026-12-29

Snapshot filenames now include the logical snapshot UUID, making the Drive title unique per creation attempt. `SpreadsheetApp.create(filename)` is inside the guarded try block. If a creation call returns no usable Drive ID, cleanup performs an exact Drive title search and trashes an artifact only when exactly one non-trashed match exists. Zero matches or multiple matches fail closed and surface reconciliation-required status; ambiguous files are never deleted. Known Drive IDs continue to use direct ID cleanup first. This is source/contract hardening only; actual Apps Script Drive search and permission behavior remains a required runtime UAT case.


## Runtime UAT extension — unknown-handle cleanup — 2026-12-29

Added BR-UAT-17 to inject the failure mode where spreadsheet creation may leave a Drive file but no usable handle/ID is returned. The test verifies exact unique-name lookup, single-match cleanup, zero-match handling, duplicate-match fail-closed behavior, and non-deletion of ambiguous files. This case remains NOT RUN until isolated UAT resources are supplied and approved.


## CI result — unknown-handle artifact compensation — 2026-12-29

The three supported snapshot creators now include the unique logical UUID in the Drive filename and execute `SpreadsheetApp.create(filename)` inside the compensation guard. When no usable Drive ID is available, cleanup searches the exact unique title and only trashes a single match. Missing or ambiguous matches fail closed. The error surfaces the Drive ID when known or the exact unique filename when not.

Code/test head `c641c83aa0cabb70eb3f11718cf55a5096b38b1e`:
- RPC Security Contract run [52421192967](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52421192967): **success**.
- Deploy Google Apps Script run [52421192887](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52421192887): full validation and `npm test` **success**; production deploy job **skipped** for pull-request event.

Earlier CI attempts exposed outdated source assertions and a newline escape defect in the new test harness; both were corrected before the successful runs. This is source-level/contract evidence only. Apps Script Drive search, permissions, and actual orphan cleanup remain unverified until BR-UAT-17 executes in isolated UAT. No production files or canonical data were changed.


## Compensation evidence completeness — 2026-12-29

Rollback/cleanup is no longer reported as fully successful merely because the Drive artifact was trashed. The compensation result now records three independent outcomes: manifest invalidation, failure-audit persistence, and artifact cleanup. The caller reports a completed rollback only when all applicable outcomes succeed. If the file was removed but the failure audit or manifest marker could not be persisted, the operation is reported as reconciliation-required rather than a clean rollback. This closes the prior false-positive "rolled back" outcome when audit persistence silently failed.


## CI result — compensation evidence completeness — 2026-12-29

The invalidation helper now returns independent `manifestMarked`, `auditRecorded`, and `cleanupSucceeded` outcomes. A rollback is described as complete only when all applicable outcomes are true. This prevents an artifact cleanup from being reported as a full rollback when the failure audit or manifest status could not be persisted. The failure path now retains the unique filename when the Drive ID is unavailable.

Code/test head `0a07d57aaa9c43e4ce5453e464c9aa59ac0839d9`:
- RPC Security Contract run [52421889984](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52421889984): full repository test suite **success**.
- Deploy Google Apps Script run [52421890005](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52421890005): validation and full `npm test` **success**; production deployment job **skipped** for pull-request event.

A prior intermediate attempt at head `ae95eb36ae6dff55d8efefdf8fa808ebf07f0f68` failed because the finalizer test harness had not yet injected the new completion classifier. The harness was corrected and the subsequent complete test run passed. No production data or files were modified.


## Cleanup search scope restriction — 2026-12-29

The unknown-handle compensation fallback now requires the configured backup folder ID and searches only for an exact title match inside that folder (`'<folderId>' in parents`). It refuses to search or delete by filename when the folder ID is absent. All three snapshot creation paths pass the configured folder into compensation. Contract coverage asserts the parent-folder query constraint. This is still a source/contract result; Apps Script Drive query semantics and permissions require execution in the deployed environment.


## CI result — folder-scoped orphan cleanup — 2026-12-29

Code/test head `26d15647e3f8570c39cfa2b5a03affe3202e62af`:
- RPC Security Contract run [52423389449](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52423389449): **success**; full repository test suite passed.
- Deploy Google Apps Script run [52423389486](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52423389486): validation and full `npm test` **success**; production deploy job **skipped** for pull-request event.

The initial implementation run exposed stale assertions in the snapshot creator contract. Assertions were updated to require the configured folder ID. The successful rerun verifies the folder-scoped query and fail-closed behavior for the source/test contract. It does not exercise Google Drive runtime permissions or live folder membership.


## CI result — folder-scoped cleanup boundary — 2026-12-29

Code/test head `272022d65f3b9251d9a872eee57698e18ac3d63d`:
- RPC Security Contract run [52423514525](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52423514525): **success**; full repository test suite passed.
- Deploy Google Apps Script run [52423514561](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52423514561): validation and full `npm test` **success**; production deploy job **skipped** for pull-request event.

The cleanup contract now also proves that missing folder identity prevents any global Drive search. Runtime behavior remains unverified because the repository connection has no Google Apps Script/Drive execution capability. No production deployment, RPC, or canonical dataset mutation occurred.


## Exact deployment identity and version matching — 2026-12-29

Source review found that deploy and rollback workflows selected deployment mappings with substring matching and verified versions with substring checks. This could accept a deployment ID that merely contains the configured ID, or accept version `12` when the intended version is `1`.

Both workflows now select mapping rows by exact second-column identity (`awk '$2 == id'`) for preflight and postflight. Postflight extracts the numeric immutable version and compares it as an exact string to the requested version. Contract tests cover ID prefix/suffix collisions, missing IDs, and exact numeric version comparisons.

Code/test head `7d890d3931ed40ace9603a6092e3a5e93e2b9107`:
- RPC Security Contract run [52424437285](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52424437285): **success**; full repository test suite passed.
- Deploy Google Apps Script run [52424437356](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52424437356): validation and full `npm test` **success**; production deployment job **skipped** for pull-request event.

The first two attempts exposed an assertion syntax issue in the new Node contract test. It was corrected, and the successful head above reran the complete suite. Live `clasp deployments` output and actual Apps Script project mapping remain unverified. No production deployment or data mutation occurred.


## Shell version parser execution coverage — 2026-12-29

A follow-up review found that the newly added exact-version checks had double-escaped the shell `printf` newline and `sed` capture-group expressions. The deployment and rollback postflight checks could therefore fail to extract the numeric version correctly. Both workflow expressions are corrected to use a real newline format and a single sed capture backreference.

The deployment-version contract now executes the same shell parser shape with representative `clasp deployments` mappings for versions 1, 12, and 123, trailing metadata, and nonnumeric values. It also asserts that deployment and rollback share the exact parser expression.

Final code/test head: `c71014b11bfd42c2ae45104e13a71deed354cf5b`.
- [Deploy Google Apps Script validation run 52425250039](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52425250039): **success**; full `npm test` passed. Production deployment job skipped for PR event.
- [RPC Security Contract run 52425250057](https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52425250057): **success**; full repository test suite passed.

No live `clasp` CLI output, Google Apps Script deployment mapping, or runtime backup/restore operation was exercised. No production deployment, rollback, restore, or canonical data mutation occurred.
