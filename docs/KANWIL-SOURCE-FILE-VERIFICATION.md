# Kanwil Source-File Preservation and Independent Verification

## Current implementation state

**Original-byte upload, server-side checksum, restricted Drive archive write, Drive readback checksum, and CSV server-parser comparison are implemented in the current source branch. This is not production certification.**

The protected `saveKanwilImportBatch` RPC receives original file bytes as base64, enforces the 10 MiB limit and file envelope, computes SHA-256 from the received bytes, and creates a new file in the configured Drive folder. It reads the created Drive file back and recomputes SHA-256 before any batch/file/staging rows are persisted. A mismatch aborts the request and triggers cleanup of the newly created file.

Evidence status is deliberately source-specific:

| Source | Current evidence status | Meaning |
|---|---|---|
| CSV | `SERVER_VERIFIED_CSV` | Server parses original uploaded bytes, checks row-count/row-number evidence, and compares normalized row content with browser parsing |
| XLSX/XLS | `CLIENT_ATTESTED` | Original bytes are archived and hashed by server, but source-row parsing remains browser-derived |
| Screenshot/photo OCR | `UNAVAILABLE` for physical source-row count | Original image is archived; OCR candidates and cell geometry are browser-derived and require human review |

A server-computed file digest does not, by itself, certify parser output. Evidence status must remain explicit and must never be silently upgraded.

## Implemented security controls

1. Original source bytes reach the protected Apps Script server before staging persistence.
2. The server validates channel/extension pairing, MIME allowlist, file signature for XLSX/XLS/PNG/JPEG, actual byte size, and the 10 MiB upload limit.
3. The server computes SHA-256 from received bytes; a client digest is only a comparison value.
4. The original file is stored in the configured Drive folder using a new file object; the browser cannot supply a Drive file ID or path.
5. The server reads the archived file back and recomputes SHA-256. A mismatch fails closed and attempts to trash the newly created file.
6. For CSV, the server uses the shared `parseKanwilPermitCsvV1` contract, detects comma/semicolon delimiter using the same first-line rule as the browser, and compares source-row evidence plus normalized row content.
7. CSV evidence is marked `SERVER_VERIFIED_CSV`; XLSX remains `CLIENT_ATTESTED`; screenshot/OCR physical row count remains `UNAVAILABLE`.
8. The upload and persistence path is protected by back-office authorization, Script Lock, idempotency, checkpoints, rollback attempts, and audit events.
9. Kanwil storage remains separate from canonical Residence/Passport monthly datasets and Daily Input Gate 9.1.

## Remaining gaps before production certification

### XLSX/XLS server parser

Apps Script does not provide a native XLSX parser. Do not upgrade XLSX evidence from `CLIENT_ATTESTED` until one of these approaches is selected, pinned, tested, and reviewed:

- Bundle a reviewed, pinned SheetJS build into the Apps Script server runtime, with upstream version/commit, license review, integrity hash, and server-side fixtures.
- Use an explicitly enabled Google Drive API conversion workflow in a restricted temporary area, with conversion fidelity tests and cleanup verification.

Fixtures must cover multiple sheets, blank rows, hidden sheets, merged cells, formulas/cached values, date cells, malformed workbooks, and physical row offsets.

### Screenshot and camera/OCR

OCR remains browser-local. A server-side checksum proves which bytes were archived, not that the extracted text is accurate. OCR candidate rows require human review and per-cell evidence. Physical source-row count remains unavailable until a separately approved OCR workflow preserves page/image provenance and provides reviewable evidence.

### Drive governance

The code verifies that the configured folder can be written to and that a created file can be read back. It does not independently certify the folder's full ACL, retention policy, legal hold, or Workspace group membership. The owner must verify restricted sharing, retention, and access logs in Google Drive before UAT/production approval.

## Required acceptance tests

- Missing/invalid folder ID; inaccessible folder; folder not approved for restricted source data.
- Empty, malformed, oversized, MIME-spoofed, and signature-mismatched uploads.
- Browser digest differs from server digest.
- Archived-file readback digest or byte length differs from the received source.
- Duplicate upload retries do not create duplicate Drive files.
- Same file hash with conflicting parser version/scope/channel fails closed.
- CSV fixtures cover BOM, CRLF/LF, quoted comma, escaped quote, embedded newline, semicolon delimiter, blank rows, malformed records, and header offsets.
- Browser/server CSV parser count, row-number, and normalized-content mismatch blocks staging.
- XLSX fixtures cover multiple sheets, hidden sheets, merged cells, formulas, date cells, malformed workbook, and row offsets once a server parser is implemented.
- Screenshot/OCR rows cannot claim independently verified physical source-row counts.
- Drive create succeeds but metadata write fails; compensation/cleanup and recovery evidence are tested.
- Audit records contain actor, batch/file correlation, archive ID, server digest, and outcome without duplicating applicant PII.
- Feature flag OFF rejects all intake writes.
- Regression confirms canonical monthly datasets and Gate 9.1 remain unchanged.

## Owner decisions still required

1. Confirm the Drive archive folder is restricted to approved Workspace accounts.
2. Approve retention period and deletion/hold process for source files containing immigration applicant personal data.
3. Approve the XLSX server parser approach and version.
4. Decide whether server-side OCR is in scope for a later release (recommended: keep OCR human-review-only for now).

Until those decisions and runtime evidence are complete, keep `KANWIL_STAGING_ENABLED=false`.
