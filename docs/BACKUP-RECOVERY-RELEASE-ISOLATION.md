# Backup/Recovery Production Release Isolation

**Branch:** `release/backup-recovery-production-2026-12-28`  
**Base:** `main`  
**Status:** RELEASE CANDIDATE — LATEST CODE CI PASSED; PRODUCTION GATES OPEN  
**PR:** #442  
**Verified code head:** `81bba5cd1244e0837efb911dfda1a02109ac5f89`  
**Current PR head at this documentation update:** documentation-only commit after the verified code head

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

Verified by the latest PR workflow run on release head `090da2d95c370974aa3eb33dcdc171ba7cede19f` (documentation-only commit; production source unchanged):

- RPC Security Contract workflow run `52250912269`: **success**; job “RPC manifest and guard contract” completed successfully, including the repository test suite.
- Deploy Google Apps Script workflow run `52250912176`: validation job **success**, including `npm test`.
- Google Apps Script deployment job: **skipped** because this was a pull-request event. No production deployment is implied.

The snapshot evidence contract test covers repeated success, success followed by failure, failure followed by successful remediation, duplicate/corrupted/empty event IDs, invalid audit details, and fail-closed live validation.

A later documentation-only commit updates this release-control record. It does not alter production source code. CI claims above apply to the verified code head, not to the documentation-only commit.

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

## Explicit exclusions

Do not enable restore. Do not change production Script Properties, canonical monthly datasets, existing backup folders, or production spreadsheet contents during release preparation.

Do not merge or deploy before the remaining release gates and explicit owner approval are complete.

## Current state

PR #442 remains Draft and unmerged. The branch is based on `main` with no commits behind at the latest comparison; GitHub currently reports it mergeable. The exact ahead count is intentionally not pinned here because documentation updates also advance the release branch. CI success does not constitute Apps Script runtime evidence or production approval. This document is a release-control record, not a claim that runtime verification, rollback validation, or production deployment has completed.
