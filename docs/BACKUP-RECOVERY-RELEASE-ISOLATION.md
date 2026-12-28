# Backup/Recovery Production Release Isolation

**Branch:** `release/backup-recovery-production-2026-12-28`  
**Base:** `main`  
**Status:** RELEASE CANDIDATE — SELECTED IMPLEMENTATION PORTED; REVIEW REQUIRED  
**Decision:** No production deployment until the selected code has passed CI and source-level dependency review.

## Objective

Prepare a narrowly scoped release candidate directly from `main`, avoiding the inherited multi-feature branch stack behind PR #441. This branch is deliberately created from `main`; it does not contain the 157-commit development stack.

## Required production code scope

The candidate must be limited to the minimum coherent set of changes required for backup/recovery integrity:

- Snapshot creation serialization and authorization.
- Snapshot verification serialization and source-stability checks.
- Explicit dataset routing for Residence, Passport monthly, and Passport 2025.
- Manifest uniqueness, identity, schema, checksum, and row-count validation.
- Audit event correlation and live evidence revalidation.
- Verification audit lifecycle: the latest appended event for a snapshot is authoritative; older attempts remain in the append-only audit history, and a latest failed attempt cannot be masked by an older success. Event IDs must be non-empty and globally unique.
- Recovery Center read-only readiness reporting; restore remains disabled.
- Contract tests for the above behavior.

Potential source files include `gas/AuditService.gs`, `gas/BackupService.gs`, `gas/BackupRecoveryService.gs`, `gas/DatasetHealthService.gs`, and `gas/PassportGovernanceService.gs`. These are not yet approved for wholesale copying: each file must be diff-reviewed because the development branch also modifies Daily Input, Import, Dataset, Office Reference, Period Closing, Source Connector, `Code.gs`, and UI.

## Dependency audit required before porting

For each candidate change, record:
1. Exact source commit and hunk from the development branch.
2. Required helper, permission, schema, or RPC dependency.
3. Whether that dependency already exists on `main`.
4. Whether the dependency itself contains unrelated feature changes.
5. Corresponding automated test.
6. Production behavior and data-boundary impact.

Do not copy an entire changed file from the development branch unless its full diff against `main` is approved as part of this release.

## Release gates

- [ ] Source-level dependency map completed.
- [ ] Only approved backup/recovery hunks ported.
- [ ] Contract tests added to the canonical `npm test` suite.
- [ ] Latest release-branch CI passes.
- [ ] Independent review completed.
- [ ] Existing production Apps Script version/deployment recorded for rollback.
- [ ] Production configuration and canonical datasets confirmed unchanged by the release.
- [ ] Owner explicitly authorizes production release after reviewing the exact PR diff.

## Explicit exclusions

Do not include unrelated Daily Input, Import, Dataset, Office Reference, Period Closing, Source Connector, or UI changes unless a documented dependency is proven and separately approved.

Do not enable restore. Do not change production Script Properties, canonical monthly datasets, existing backup folders, or production spreadsheet contents during release preparation.

## Current state

The branch was created from `main`. Selected Backup/Recovery source files and contract tests have since been ported. The release PR is #442. This document is a release-control record, not a claim that runtime verification, rollback validation, or production deployment has completed.
