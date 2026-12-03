# Kanwil Entry — Isolated Staging Runtime

**Implementation state:** isolated Kanwil intake, Drive archive, CSV server verification, review, and analytics code paths are implemented in the repository. Runtime activation and production certification remain separate gates.

## Scope

The Kanwil workspace is an application-intake workflow based on the existing 17-column source contract. It is separate from the Phase 9 Daily Input workflow.

- Manual entry sends the 17 whitelisted fields to authenticated Apps Script RPC.
- CSV/XLSX and browser OCR results can be explicitly saved as structured rows after local parsing and operator review.
- Original file bytes are uploaded through the protected Apps Script RPC and archived in the dedicated restricted Drive folder. The server checks size/type, computes SHA-256, and verifies the archived bytes by reading them back.
- CSV is independently parsed server-side and compared with browser source-row evidence and normalized row content; matching evidence is marked `SERVER_VERIFIED_CSV`.
- XLSX/XLS source rows remain `CLIENT_ATTESTED` because a server-side workbook parser is not yet implemented.
- Screenshot/photo OCR remains browser-local. The original image is archived, but OCR candidate text and physical source-row count are not independently server-verified.
- Each imported row enters `REVIEW_REQUIRED` or `VALIDATION_REQUIRED`; the lifecycle `state` is persisted independently from `review_state`.
- Import rows are normalized again on the server; impossible calendar dates, duplicate physical source-row numbers, and duplicate application numbers are rejected or routed to validation.
- A different back-office user must approve/reject the row. Normal approval and final record creation are atomic and recorded in the event/audit history.
- Finalized data is stored in `KANWIL_RECORDS` in the dedicated Kanwil spreadsheet only.
- Queue and finalized analytics enforce the configured `KANWIL_SCOPE_ID`.
- No Residence/Passport monthly dataset, registry, importer, Daily Input, or historical baseline is modified.

## Storage isolation

Required Script Properties:

| Property | Purpose |
|---|---|
| `SPREADSHEET_ID` | Existing canonical application store; read only by Kanwil staging guard to compare identities |
| `KANWIL_STAGING_SPREADSHEET_ID` | Dedicated Kanwil staging spreadsheet; must differ from `SPREADSHEET_ID` |
| `KANWIL_DRIVE_FOLDER_ID` | Owner-approved restricted Drive archive folder |
| `KANWIL_SCOPE_ID` | Stable region/office scope key used in import idempotency and record identity |
| `KANWIL_OWNER_EMAILS` | Explicit owner-only override allowlist; no privileged email is embedded in source |
| `KANWIL_STAGING_ENABLED` | Explicit feature switch; must remain unset/false until runtime UAT is approved |

The staging spreadsheet must contain eight sheets with exact headers provisioned by `provisionKanwilStagingSchema_()`:

- `KANWIL_BATCHES`
- `KANWIL_FILES`
- `KANWIL_STAGING` (includes explicit `review_state`, `state`, and `revision` columns)
- `KANWIL_RECORDS`
- `KANWIL_EVENTS`
- `KANWIL_REVISIONS`
- `KANWIL_RECONCILIATIONS`
- `KANWIL_AUDIT`

Provisioning preflights all eight tabs before it creates missing tabs or persists the staging spreadsheet ID. It does not set the feature flag. Never point the Kanwil staging property at the canonical spreadsheet.

## RPC boundary

All callable Kanwil RPC endpoints are classified as protected with `backoffice.access` in `RpcManifest.js` and independently call `requireBackOfficeAccess_()`:

- `getKanwilEntryStatus`
- `saveKanwilApplication`
- `saveKanwilImportBatch`
- `listKanwilApplications`
- `reviewKanwilApplication`
- `commitKanwilApplication`
- `getKanwilWorkspaceDataV1`

The owner provisioning entrypoint `provisionKanwilStagingFromConfiguredId` is protected by `backoffice.access` plus `admin.config`. Internal validation, hashing, checkpoint, and rollback helpers end with an underscore and are not exposed as RPC.

## Operational sequence

1. Create a dedicated Kanwil staging spreadsheet and restricted Drive folder.
2. Verify the spreadsheet is not the canonical `SPREADSHEET_ID`.
3. Configure the required resource/scope/owner properties in Script Properties, with `KANWIL_STAGING_ENABLED=false`.
4. Run the guarded `provisionKanwilStagingFromConfiguredId` owner entrypoint. See [KANWIL-ENTRY-OWNER-ACTIVATION.md](./KANWIL-ENTRY-OWNER-ACTIVATION.md).
5. Run `verifyKanwilStorageTargetsV1` to prove schema readiness and Drive write access. This preflight does not enable writes.
6. Run the runtime matrix with at least two authorized back-office users: manual create, CSV/XLSX import, source hash/readback, CSV parser parity, retry/idempotency, duplicate application number, invalid dates, validation-required rows, independent review, rejection, approval, finalization, and audit reconciliation.
7. Confirm no write or row-count delta occurs in canonical monthly datasets, registry, importer, or Daily Input.
8. Only after runtime UAT, restricted-ACL review, and owner approval, set `KANWIL_STAGING_ENABLED=true`.
9. Run production smoke and retain evidence before declaring the feature deployed or production-certified.

## Important limitations

- This repository change does not set production Script Properties, create a Drive spreadsheet, modify Drive ACLs, or certify a production deployment.
- Screenshot/OCR values remain machine-extracted candidates and require human review. Each import request is limited to 500 parsed rows and each source file is limited to 10 MiB by the server; larger source files must be split before intake.
- XLSX/XLS parser evidence remains client-attested until a reviewed server-side workbook parser is implemented and tested.
- OCR physical source-row count remains unavailable; an archived image checksum does not certify OCR accuracy.
- Google Sheets does not provide cross-sheet ACID transactions. Writes use Script Lock, checkpoints, rollback attempts, idempotency keys, and audit events; consistency verification is still required after partial failures.
- The feature flag remains OFF by default. A green CI result is not runtime UAT or production certification.
