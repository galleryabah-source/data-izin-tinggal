# Backup and Recovery Runtime UAT Plan

**Status:** PREPARED — NOT EXECUTED  
**Scope:** Isolated Google Apps Script UAT deployment and disposable UAT spreadsheets only.  
**Timezone:** Asia/Jakarta  
**Production posture:** NO PRODUCTION RPC, NO PRODUCTION SNAPSHOT, NO RESTORE, NO CANONICAL DATA WRITE.

## 1. Objective

Prove snapshot creation, manifest finalization, checksum verification, failure compensation, and Recovery Center status at runtime without touching production data.

This plan does not authorize deployment, merge, production execution, or restoration. UAT execution requires separate approval and confirmed isolated resources.

## 2. Mandatory isolation and safety controls

- Dedicated UAT Apps Script deployment/version, not the production /exec deployment.
- Disposable UAT source spreadsheet containing synthetic rows only; no personal data, passport numbers, or production exports.
- Dedicated UAT Drive folder, separate from all production backup folders.
- UAT Script Properties point only to UAT source and UAT backup folder.
- UAT users have only the permissions needed for the test.
- Record UAT deployment URL, source spreadsheet ID, backup folder ID, operator, and timestamp.
- Inventory the source and backup folder before testing; they must contain only test artifacts.
- Do not copy production deployment IDs, spreadsheet IDs, folder IDs, or OAuth credentials into UAT.
- Stop if any identifier resolves to a production resource or cannot be positively distinguished from production.

**Never use the production URL or production deployment for any test in this plan.**

## 3. Test fixtures

Create a synthetic dataset with a fixed header and at least three rows. Include ordinary text, integer measures, an empty optional cell, and a date value if supported by the dataset contract.

Record expected row count, header, and SHA-256 checksum using the same normalization and CSV serialization contract as the application. Keep the source fixture immutable during each verification test.

Use a separate disposable snapshot copy for tampering tests. Never mutate the source fixture to simulate snapshot corruption.

## 3A. Dataset coverage matrix

Every applicable test case must be executed independently for each supported dataset key:

| Dataset key | Snapshot filename prefix | Snapshot data sheet | Verification entry point |
|---|---|---|---|
| `RESIDENCE_PERMIT_SERVICE_MONTHLY` | `BACKUP_RESIDENCE_PERMIT_SERVICE_MONTHLY_` | `RESIDENCE_PERMIT_SERVICE_MONTHLY` | `verifyResidencePermitSnapshot` |
| `PASSPORT_SERVICE_MONTHLY` | `BACKUP_PASSPORT_SERVICE_MONTHLY_` | `PASSPORT_SERVICE_MONTHLY` | `verifyPassportServiceSnapshot` |
| `PASSPORT_SERVICE_MONTHLY_2025` | `BACKUP_PASSPORT_SERVICE_MONTHLY_2025_` | `PASSPORT_SERVICE_MONTHLY_2025` | `verifyPassportServiceMonthly2025Snapshot` |

Passport 2025 checksum serialization retains its historical literal `\\n` separator. Do not normalize it to a newline during UAT. Confirm that the Passport monthly health scan never selects a Passport 2025 snapshot and vice versa.

## 4. Runtime test cases

| ID | Scenario | Procedure | Expected result |
|---|---|---|---|
| BR-UAT-01 | Successful snapshot creation | Create one snapshot from synthetic source. | Snapshot exists in UAT folder; manifest source/schema metadata, checksum and row count match; status COMPLETE; create/finalize audit events exist. |
| BR-UAT-02 | Successful integrity verification | Verify snapshot against unchanged UAT source. | ok=true; source, snapshot and manifest checksums match; row count/header match; verification audit SUCCESS. |
| BR-UAT-03 | Snapshot cell tampering | Change one cell in a disposable snapshot copy. | Verification returns ok=false and detects checksum/content mismatch; audit FAILED. |
| BR-UAT-04 | Snapshot row tampering | Add or remove a row in a disposable copy. | Verification returns ok=false; row count and/or checksum mismatch is reported. |
| BR-UAT-05 | Manifest checksum tampering | Change only content_sha256 in a disposable copy manifest. | Verification returns ok=false; manifest checksum mismatch is reported. |
| BR-UAT-06 | Manifest identity tampering | Change backup ID, dataset key, source ID/sheet, schema version, or schema signature in a disposable copy. | Verification returns ok=false for the corresponding identity mismatch. |
| BR-UAT-07 | Incomplete manifest | Set status to AUDIT_PENDING or FINALIZING in a disposable copy. | Verification returns ok=false; COMPLETE is required. |
| BR-UAT-08 | Snapshot outside configured folder | Place a disposable copy outside configured UAT folder and verify it. | Configured-folder guard rejects the file; it is not accepted as a valid snapshot. |
| BR-UAT-09 | Missing/deleted snapshot | Verify a non-existent or deleted UAT snapshot ID. | Deterministic not-found error; no unrelated file is opened or modified. |
| BR-UAT-10 | Duplicate/malformed status key | Add duplicate status key or remove status row in disposable copy. | Verification/finalization fails closed; no false COMPLETE state is accepted. |
| BR-UAT-11 | Recovery Center metadata vs integrity | Inspect Recovery Center where row count matches and manifest is COMPLETE but checksum verification is not recognized by the health contract. | Must not be represented as checksum-verified or recovery-ready. Metadata freshness is labelled separately. |
| BR-UAT-12 | Creation/finalization failure compensation | In a test harness or disposable UAT-only failure injection, force create-audit, final-audit, manifest-finalization, and cleanup failures individually. | Successful cleanup yields explicit rollback failure; failed cleanup yields reconciliation-required result with artifact ID. Failed artifact is never COMPLETE. |
| BR-UAT-13 | Permission denial | Invoke verification without audit.read and creation without admin.config. | Requests denied; no snapshot or source data mutation. |
| BR-UAT-14 | Concurrent snapshot creation | Trigger two UAT snapshot requests concurrently against same fixture. | Shared Script Lock serializes creation; each artifact has unique identity and consistent manifest/audit trail. |
| BR-UAT-15 | Recovery Center with no snapshot | Use fresh UAT dataset/folder with no matching snapshot. | Health reports no snapshot/stale state; no auto-creation or mutation occurs. |

| BR-UAT-16 | Live evidence revalidation | On isolated UAT, open Recovery Center for a verified synthetic snapshot. | Evidence reader reopens source and snapshot; checksum, row count, header, schema, manifest and folder checks all pass before integrityVerified=true. |
| BR-UAT-17 | Source changed after verification | Change one source cell after a successful verification audit, then read Recovery Center. | Live source checksum no longer matches historical evidence; integrityVerified=false. |
| BR-UAT-18 | Snapshot changed after verification | Change one snapshot cell after a successful verification audit, then read Recovery Center. | Live snapshot checksum no longer matches historical evidence; integrityVerified=false. |
| BR-UAT-19 | Manifest changed after verification | Change status, schema_signature, content_sha256, or any manifest row after verification. | Manifest fingerprint mismatch; integrityVerified=false. |
| BR-UAT-20 | Source mutation during live read | Use controlled UAT-only test harness to mutate source between initial and final source fingerprint reads. | sourceStableDuringRead=false; integrityVerified=false. |
| BR-UAT-21 | Ambiguous or forged audit evidence | Create duplicate matching audit events, duplicate event IDs, actor mismatch, malformed JSON, or event ID mismatch in UAT fixture. | Evidence reader rejects ambiguity/inconsistency; no integrity certification. |
| BR-UAT-22 | Unsupported dataset key | Request evidence for a dataset outside the explicit allowlist. | Source is not resolved by fallback; reader fails closed with integrityVerified=false. |

## 5. Evidence to capture

For each test record test ID, Asia/Jakarta timestamp, operator, UAT deployment version, UAT source spreadsheet ID, UAT backup folder ID, snapshot ID, expected/observed row counts, source/snapshot/manifest checksums, manifest evidence, audit events, Recovery Center output including verificationEvidence.checks, pass/fail, actual error code, and reconciliation reference.

Do not attach OAuth tokens, Script Properties dumps, credentials, personal data, or production records.

## 6. Exit criteria

1. All applicable cases pass, including negative and tampering cases.
2. Verification detects data, row, checksum, manifest, and folder mismatches.
3. Recovery Center never conflates metadata freshness with checksum verification.
4. Failure compensation is deterministic; unremoved artifacts are surfaced for manual reconciliation.
5. Permission-denied cases cause no source-data or Drive-artifact mutation.
6. Concurrent creation is serialized and artifacts have consistent audit evidence.
7. Evidence is complete and reviewed by the application owner.
8. A separate restore test plan is approved before any restore test is considered.

A successful UAT does not certify production and does not authorize merge or deployment.

## 7. Stop conditions

Stop immediately and mark UAT BLOCKED if any production identifier/URL is encountered; UAT configuration cannot be distinguished from production; source fixture changes during verification; cleanup leaves an unreconciled artifact; an operation attempts to modify canonical data; or audit evidence is missing/contradictory.

## 8. Execution record

| Field | Value |
|---|---|
| Execution status | NOT EXECUTED |
| UAT deployment/version | Pending |
| UAT source spreadsheet | Pending |
| UAT backup folder | Pending |
| Operator / approver | Pending |
| Evidence location | Pending |
| Result | NOT RUN |

**Current decision:** runtime UAT has not been performed. Restore remains disabled. Production remains untouched.
