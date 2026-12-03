# Kanwil Entry — Owner Activation Runbook

## Purpose

This runbook provisions and preflights the dedicated Kanwil staging spreadsheet without touching the canonical Residence/Passport store. It is an operator procedure, not proof that production storage has been provisioned or certified.

## Required owner preparation

Configure these values in **Apps Script → Project Settings → Script Properties**. Do not place resource IDs or privileged email lists in source code, Git commits, logs, screenshots, or public issue comments.

| Property | Value |
|---|---|
| `KANWIL_STAGING_SPREADSHEET_ID` | Exact ID of the owner-provided, dedicated Kanwil spreadsheet |
| `KANWIL_DRIVE_FOLDER_ID` | Exact ID of the owner-approved restricted Drive archive folder |
| `KANWIL_SCOPE_ID` | Stable scope identifier approved for this Kanwil deployment |
| `KANWIL_OWNER_EMAILS` | Semicolon-separated allowlist for owner-only override/maintenance actions |
| `KANWIL_STAGING_ENABLED` | Keep unset or `false` during provisioning and UAT |

The owner allowlist is configuration, not a source-code identity. Keep it limited to explicitly approved Workspace accounts. An empty allowlist disables owner-only override actions.

Do not change `SPREADSHEET_ID`. The staging guard rejects a target that is identical to the canonical spreadsheet.

The provisioning account must be an authorized back-office administrator with `admin.config` permission and Editor access to the dedicated spreadsheet. The executing account must also have write access to the restricted Drive archive folder. Spreadsheet/Drive ACLs remain mandatory; application roles do not replace them.

## Provisioning

1. Confirm the Apps Script project is the reviewed release containing `KanwilStagingService.gs`, `KanwilPersistenceService.gs`, and the protected RPC manifest entries.
2. Confirm the resource/scope/owner properties above are configured, with `KANWIL_STAGING_ENABLED=false`.
3. In the Apps Script editor, run `provisionKanwilStagingFromConfiguredId` as the authorized owner.
4. Complete any Google authorization prompt using the intended Workspace account.
5. Confirm the result reports `ready: true` and `enabled: false`.
6. Run the protected `verifyKanwilStorageTargetsV1` preflight. It validates the eight-tab schema and tests Drive write permission by creating a temporary file and immediately moving it to Trash. It does not enable the feature flag.
7. Confirm all eight tabs exist and their first-row headers exactly match the schema constants:
   - `KANWIL_BATCHES`
   - `KANWIL_FILES`
   - `KANWIL_STAGING`
   - `KANWIL_RECORDS`
   - `KANWIL_EVENTS`
   - `KANWIL_REVISIONS`
   - `KANWIL_RECONCILIATIONS`
   - `KANWIL_AUDIT`

Provisioning preflights every existing non-empty tab, including exact header count and order, before creating or modifying any tab. A mismatch stops provisioning before missing tabs are created. Existing non-empty data is not overwritten. Legacy schema migrations are additive and explicitly marked.

## Runtime UAT — feature flag remains OFF

After schema provisioning, validate access and readiness using the protected status RPC. Then execute the test matrix in a controlled non-production data window with at least two authorized back-office users:

- Manual intake: required fields, text preservation for application/passport identifiers, strict date validation.
- Retry: same submission ID and same payload returns the same staging record; changed payload is rejected.
- Scope isolation: queue and finalized analytics reject records outside the configured scope.
- File intake: server-side file signature/MIME validation, CSV server parser parity, XLSX client-attested evidence, duplicate source rows, duplicate application numbers, row/file size limits.
- Validation queue: malformed rows are visible with validation errors and cannot be approved.
- Separation of duties: creator cannot approve their own row unless the explicitly configured owner override is used and audited.
- Review/finalization: a different back-office reviewer approves/rejects with a reason; normal approval and final record creation are atomic and leave event/audit evidence.
- Recovery: simulate a partial multi-sheet failure in a test spreadsheet and verify rollback/reconciliation behavior.
- Isolation: verify canonical Residence/Passport datasets, registry, importer, Daily Input, and historical baselines have no writes or row-count changes.

## Activation gate

Only after all UAT evidence is reviewed and approved:

1. Obtain owner approval for the exact release, data scope, and restricted Drive ACL.
2. Set `KANWIL_STAGING_ENABLED=true` explicitly in Script Properties.
3. Re-check the protected status RPC returns `enabled: true`, `configured: true`, `driveConfigured: true`, and `scopeConfigured: true`.
4. Run a minimal authorized canary intake and independent review in the approved scope.
5. Verify source archive checksums, CSV evidence status, eight staging tabs, audit/event linkage, and canonical non-interference.
6. Record implementation, CI, deployment, runtime UAT, and production-certification statuses separately.

A green GitHub Actions run proves repository tests only. It does not prove Workspace identity, live Spreadsheet/Drive ACLs, runtime UAT, deployment, or production certification.
