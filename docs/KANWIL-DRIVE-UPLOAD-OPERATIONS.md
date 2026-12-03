# Kanwil Drive Upload and Activation

## Owner-provided resources

Configure resource identifiers only in the Apps Script project's Script Properties. Do not commit spreadsheet IDs, Drive folder IDs, or owner email allowlists to this public repository.

- `KANWIL_STAGING_SPREADSHEET_ID`
- `KANWIL_DRIVE_FOLDER_ID`
- `KANWIL_SCOPE_ID`
- `KANWIL_OWNER_EMAILS` (owner-only override allowlist)

## Implemented upload boundary

1. The browser reads a selected file and computes a client SHA-256.
2. The browser sends the original bytes (base64) and parsed structured rows to the protected Apps Script RPC.
3. The server enforces the 10 MiB file limit, source-channel/extension pairing, MIME allowlist, and file signature checks for XLSX/XLS/PNG/JPEG.
4. The server decodes the bytes, verifies actual byte length, and independently recomputes SHA-256.
5. For CSV, the server parses the original Blob with the shared contract, compares source-row evidence and normalized row content with the browser parser, and marks the evidence `SERVER_VERIFIED_CSV`. XLSX remains `CLIENT_ATTESTED`; screenshot/photo OCR remains browser-local and human-review-only.
6. The server creates the original source file in the configured restricted Drive folder, reads it back, and recomputes SHA-256. A mismatch fails closed and attempts to trash the newly created file.
7. The server persists Drive file ID/URL, the readback-verified checksum, file metadata, and normalized rows in the isolated Kanwil spreadsheet.
8. If a subsequent spreadsheet write fails, the transaction compensates by rolling back appended rows and moving the newly created Drive file to Trash.

Uploads are not sent to the parser CDN. Browser parsing is used for preview; CSV content is independently checked by the server before staging.

## One-time owner provisioning and preflight

The repository does not contain an `activateKanwilStorageFromOwnerTargetsV1()` function. Use the actual guarded procedures:

1. Configure the required Script Properties with `KANWIL_STAGING_ENABLED=false`.
2. Run `provisionKanwilStagingFromConfiguredId()` from the Apps Script editor. It provisions the dedicated spreadsheet schema; it does not create a replacement spreadsheet.
3. Run `verifyKanwilStorageTargetsV1()`. This is a read-only preflight for activation: it checks schema readiness and Drive write permission using a temporary file that is immediately trashed. It does not change Script Properties or enable the feature flag.
4. Complete the runtime UAT and owner approval described in [KANWIL-ENTRY-OWNER-ACTIVATION.md](./KANWIL-ENTRY-OWNER-ACTIVATION.md).
5. Only after approval, set `KANWIL_STAGING_ENABLED=true` manually in Script Properties.

If provisioning or preflight fails, keep the feature flag OFF and inspect the thrown error and Workspace/Drive permissions before retrying.

## Review and finalization

- A different authorized back-office reviewer must review the submission; the normal approval operation writes the approval/commit events and finalized record atomically.
- The explicitly configured owner allowlist has a separately audited override path. It must remain narrow and reviewed.
- `commitKanwilApplication()` remains a guarded compatibility path for already-APPROVED records; it is not the normal UI path for new submissions.
- Corrections to committed records are staged as revisions and require independent review before the finalized record is replaced.

## Runtime verification

Use a non-sensitive test CSV under 10 MiB first:

- Confirm a Drive file appears in the owner-approved restricted folder.
- Confirm `KANWIL_FILES` contains matching `drive_file_id`, `drive_file_url`, `storage_status=STORED`, and the readback-verified `server_verified_sha256`.
- Confirm CSV rows have `source_evidence_status=SERVER_VERIFIED_CSV` and browser/server parser evidence matches.
- Confirm XLSX rows remain explicitly `CLIENT_ATTESTED` until a server-side XLSX parser is approved and implemented.
- Confirm related batch and parsed rows appear in `KANWIL_BATCHES` and `KANWIL_STAGING`.
- Confirm reviewer identity, reason, revision, and event/audit evidence are linked.
- Confirm no write or row-count delta occurs in canonical Residence/Passport datasets or Daily Input.

Do not use production personal data for the first smoke test.

## OCR status

Screenshot/photo OCR remains browser-local. Extracted rows require operator review and complete per-cell evidence before staging. This release does not claim server-side OCR or independently verified physical source-row counts.

## Data isolation

All Kanwil writes remain within the dedicated Kanwil staging spreadsheet and restricted Drive folder. Canonical Residence/Passport monthly datasets and Daily Input Gate 9.1 are not modified.
