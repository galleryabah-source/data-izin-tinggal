# Trusted Snapshot Verification Evidence — Design Contract

Status: DESIGN / NOT IMPLEMENTED / NOT RUNTIME-TESTED  
Parent: snapshot verification serialization (PR #439)  
Safety: no production RPC, no production spreadsheet/Drive access, no Script Properties changes, no snapshot creation, no restore, no canonical dataset changes.

## 1. Purpose

The application must not infer snapshot integrity from file name, Drive modification time, row count, or a manifest status alone. A snapshot is eligible for recovery consideration only when a verifier has checked the exact snapshot against the active source contract and the result can be tied to that exact identity.

This document defines the contract for a future persisted verification-evidence ledger. It does not enable recovery or restore.

## 2. Current verified behavior and gaps

- Snapshot creation and the three snapshot verifiers use the shared Apps Script lock in the current PR stack.
- The verifiers validate dataset identity, source identity, schema signature, manifest, row count, checksum, and snapshot content according to their dataset-specific implementation.
- The Residence verifier additionally compares cells after checksum checks.
- The verifiers append `BACKUP_SNAPSHOT_VERIFY` to the ordinary audit log.
- The current audit log is an operational append-row record, not cryptographically immutable evidence.
- Dataset Health currently reports `integrityVerified=false` and `NOT_VERIFIED`; Recovery Center keeps restore disabled.
- Dataset Health currently enumerates Residence and Passport monthly datasets only. The backup/recovery dispatcher also supports `PASSPORT_SERVICE_MONTHLY_2025`. This difference must be resolved deliberately before claiming complete backup-health coverage; do not silently add a historical dataset to canonical monthly reporting.

## 3. Evidence identity (all fields required)

A successful verification record must bind, at minimum:

| Field | Requirement |
|---|---|
| evidence_id | Unique UUID generated for each verification attempt |
| dataset_key | Exact supported dataset key |
| snapshot_spreadsheet_id | Exact verified Drive/Spreadsheet file ID |
| source_spreadsheet_id | Exact canonical source spreadsheet ID |
| source_sheet | Exact source sheet name |
| schema_version | Exact manifest/schema version |
| schema_signature | Exact active registry schema signature |
| source_row_count | Row count observed during verification |
| snapshot_row_count | Row count observed in snapshot |
| source_checksum | Fingerprint computed from source |
| snapshot_checksum | Fingerprint computed from snapshot |
| manifest_checksum | Fingerprint of the complete normalized manifest key/value content |
| verified_at | Server-generated timestamp |
| actor | Authenticated actor from authorization context |
| result | SUCCESS or FAILED |
| issue_count | Number of verifier issues |
| issues_json | Structured issue details, bounded and sanitized |
| audit_event_id | Correlation ID for the corresponding audit event |

The manifest checksum must cover all manifest entries, including identity and status fields, not merely copy `content_sha256`. Duplicate keys must fail closed before evidence is eligible.

## 4. Write contract

1. Run the existing dataset-specific verifier under the shared Script Lock.
2. Reauthorize after lock acquisition.
3. Read and validate source, snapshot, and manifest; retain the exact identities and fingerprints from that same verification attempt.
4. Re-read the source fingerprint before completion and reject if it changed during verification.
5. Append the verification audit event and capture its event ID. If the audit write fails, do not create a successful evidence record.
6. Append one evidence row for every attempt, including failed attempts where practical. A failed/partial evidence write must never be interpreted as success.
7. Never update an old evidence row in place. Corrections create a new event/evidence row.
8. Do not create or provision the evidence sheet automatically in a production RPC. Provisioning requires a separately reviewed migration and isolated UAT.
9. The evidence ledger is append-only by application convention, not cryptographically immutable. Do not describe it as tamper-proof.

## 5. Freshness and invalidation contract

A stored SUCCESS row is historical evidence, not proof that the snapshot is still current.

A reader may display historical verification metadata, but must not set `integrityVerified=true` from the stored row alone. Before treating evidence as current, the reader must establish all of the following:

- Evidence identity matches the exact snapshot ID, dataset key, source spreadsheet ID, source sheet, schema version, and schema signature currently in force.
- The current source fingerprint and row count still equal the evidence source fingerprint and row count.
- The current snapshot fingerprint and row count still equal the evidence snapshot fingerprint and row count.
- The current normalized manifest fingerprint still equals the evidence manifest fingerprint.
- The most recent applicable verification result is SUCCESS, with zero issues.
- No identity, schema, or permission check failed during the current read.

Because manual spreadsheet edits and external writers can bypass Apps Script Script Lock, a generation counter or lock alone is not sufficient. Unless all writers (including manual/external paths) are controlled, currentness requires recomputing fingerprints when asserting readiness. If the cost or runtime limit makes this impractical, retain `NOT_VERIFIED`; do not weaken the rule.

Any mismatch, missing file, inaccessible file, schema change, manifest change, duplicate manifest key, or source change invalidates current verification. Historical evidence remains for audit but cannot authorize recovery.

## 6. Recovery Center contract

- `getBackupRecoveryCenterV1` remains read-only.
- `restoreEnabled` remains false.
- Verification evidence may be shown as historical metadata.
- Recovery readiness remains false unless the complete currentness checks in section 5 have been performed successfully.
- Do not expose a boolean `integrityVerified` based solely on an audit event or persisted SUCCESS row.
- A failed, unavailable, stale, ambiguous, or partially written evidence record fails closed.
- Do not infer that a successful verification means a restore operation has been tested.

## 7. Dataset scope

The existing dispatcher supports:
- `RESIDENCE_PERMIT_SERVICE_MONTHLY`
- `PASSPORT_SERVICE_MONTHLY`
- `PASSPORT_SERVICE_MONTHLY_2025`

Dataset Health currently lists only the first two. Before changing the health scope, inspect the historical dataset's lifecycle, registry status, canonical reporting obligations, and retention policy. Backup support does not automatically make the historical dataset part of the active monthly health contract.

## 8. Required contract tests

- Evidence schema contains every required identity/fingerprint field.
- Evidence is written only after verifier completion and successful audit correlation.
- Failed verification never yields eligible SUCCESS evidence.
- Audit append failure prevents successful evidence.
- Evidence write failure leaves Recovery Center fail-closed.
- Duplicate manifest keys prevent successful evidence.
- Source changes during verification prevent successful evidence.
- Source changes after verification invalidate currentness.
- Snapshot cell/row tampering invalidates currentness.
- Manifest identity/status/content changes invalidate currentness.
- Missing/inaccessible snapshot invalidates currentness.
- Source spreadsheet/sheet/schema identity changes invalidate currentness.
- A successful historical record alone never flips `integrityVerified` to true.
- Unsupported dataset keys remain rejected.
- Restore remains disabled in every test.

## 9. Isolated runtime UAT additions

Add evidence-ledger cases to the existing 15-case UAT plan:
1. Successful verification creates one correlated evidence row.
2. Failed verification creates no eligible success evidence.
3. Audit write failure prevents success evidence.
4. Evidence append failure leaves Recovery Center NOT_VERIFIED.
5. Source edit after successful verification invalidates currentness.
6. Snapshot edit after successful verification invalidates currentness.
7. Manifest edit after successful verification invalidates currentness.
8. Historical evidence remains visible but cannot authorize restore.
9. Manual/external edit bypassing Script Lock is detected by fingerprint recheck.

All tests must use a dedicated UAT Apps Script deployment/version, synthetic source spreadsheet, separate UAT Drive folder, and UAT-only Script Properties. Stop if a production resource is encountered.

## 10. Exit criteria before implementation can be considered complete

- Evidence schema and provisioning migration reviewed.
- All write/read paths implemented with fail-closed semantics.
- Contract tests pass in CI.
- Existing 15 UAT cases plus section 9 pass in isolated runtime UAT.
- Audit trail correlates verification, evidence append, and any failure.
- Recovery Center remains read-only and restore remains disabled until a separate restore-safety gate is approved.
- No canonical monthly baseline or production Script Properties were changed.
