# Backup/Recovery UAT Environment Setup

**Status:** PREPARATION GUIDE — NOT EXECUTED  
**Scope:** isolated Google Apps Script project and synthetic spreadsheet only.  
**Timezone:** Asia/Jakarta.

## 1. Non-negotiable isolation boundary

Create a new standalone Apps Script project for UAT. Do not bind it to, copy credentials from, or deploy over the canonical production Apps Script project. Create a new Google Spreadsheet for UAT and a new, empty Google Drive folder for UAT snapshots. Do not use production spreadsheet IDs, production Drive folder IDs, production Script Properties, production users, or production data.

The repository deployment workflow `.github/workflows/deploy-gas.yml` targets the canonical production deployment ID and its `production` GitHub Environment. It is not a UAT deployment workflow. Do not run `workflow_dispatch`, push to `main`, or use that workflow to create the UAT deployment.

If the UAT owner cannot positively identify the new script project, spreadsheet, folder, and access boundary, stop. No runtime tests are authorized.

## 2. Create isolated resources

1. In Google Apps Script, create a new standalone project named `INTAL Backup Recovery UAT`.
2. In Google Sheets, create a new blank spreadsheet named `INTAL Backup Recovery UAT DATA`.
3. In Google Drive, create a new empty folder named `INTAL Backup Recovery UAT SNAPSHOTS`.
4. Record the three new IDs in the UAT execution record. Do not paste IDs or credentials into GitHub issues, commits, or public documents.
5. Populate the UAT spreadsheet only with synthetic rows for these datasets:
   - `RESIDENCE_PERMIT_SERVICE_MONTHLY`
   - `PASSPORT_SERVICE_MONTHLY`
   - `PASSPORT_SERVICE_MONTHLY_2025`
6. Ensure the spreadsheet includes the expected application schema tables and dataset registry entries. Use synthetic office names, periods, and integer measures only. Do not copy production rows.

## 3. Load the UAT code

1. Check out the exact PR #441 head branch `feat/audit-event-correlation-id-2026-12-28` at the reviewed commit.
2. Copy the deployable files under `gas/` into the new standalone Apps Script project. Exclude Node-only tests, `test-shim.js`, and local development files.
3. Use the repository's `gas/appsscript.json` as the runtime baseline, but restrict UAT web-app access to the organization domain or the single owner where appropriate. Do not publish an anonymous UAT endpoint.
4. Confirm the Apps Script project ID is not the production Script ID and the new project's editor URL identifies the newly created project.

## 4. Configure UAT-only Script Properties

Set these properties in the new UAT project's Project Settings → Script Properties:

| Property | Value |
|---|---|
| `SPREADSHEET_ID` | ID of the newly created synthetic UAT spreadsheet |
| `BACKUP_FOLDER_ID` | ID of the newly created empty UAT snapshot folder |

Do not copy any production Script Properties. Review the application code for any additional required properties before running setup. If any required property points to a production resource or cannot be distinguished from production, stop.

## 5. Initialize and verify the isolated schema

1. Open the UAT Apps Script editor and manually run `setupApp_()` from the editor as the UAT owner. Do not invoke it through a production RPC or deployment.
2. Confirm its returned `spreadsheetId` equals the newly created UAT spreadsheet ID.
3. Confirm required schema sheets exist, including `DATASET_REGISTRY`, `AUDIT_LOG`, and the three synthetic dataset sheets.
4. Confirm all three dataset registry rows are ACTIVE and their schema signatures match the code contract.
5. Configure the UAT backup folder only in the UAT project, using the UAT folder ID.
6. Confirm the folder is empty before the first UAT snapshot.

If setup creates or references any resource outside the isolated UAT spreadsheet/folder/project, stop and mark UAT BLOCKED.

## 6. Deployment and identity controls

Create a new UAT deployment from the new Apps Script project. Record the deployment ID and version in the execution record. Restrict access to the intended UAT operators. Verify each operator's expected application role and `audit.read` / `admin.config` permissions using UAT identities only.

Do not copy production OAuth credentials, user password hashes, session tokens, deployment IDs, or Script Properties. Never attach credentials or secrets to test evidence.

## 7. Execution matrix

Run the 22 scenarios in `BACKUP-RECOVERY-RUNTIME-UAT-PLAN.md`. Repeat every dataset-specific scenario independently for all three dataset keys. This yields up to 66 dataset/scenario execution records; scenarios that are genuinely global (for example, unknown dataset allowlist behavior) may be recorded once with explicit rationale.

Use synthetic data only. For every run, capture expected and observed result, Asia/Jakarta timestamp, UAT version, dataset key, synthetic snapshot ID, row counts, checksums, manifest fingerprint, audit event ID, Recovery Center evidence checks, and cleanup/reconciliation outcome.

Do not run destructive restore tests. Restore remains disabled.

## 8. Stop and cleanup

Stop immediately if a production identifier, production user, canonical data, or production deployment is encountered; if the UAT identity boundary is unclear; if a test mutates canonical data; or if cleanup leaves an untracked artifact.

After UAT, retain evidence under an access-controlled UAT location. Remove only synthetic UAT artifacts after reconciliation and owner approval. Never delete or modify production backup files.

## 9. Execution record

| Field | Value |
|---|---|
| UAT Apps Script project | NOT CREATED |
| UAT spreadsheet | NOT CREATED |
| UAT Drive folder | NOT CREATED |
| UAT Script Properties | NOT CONFIGURED |
| UAT deployment/version | NOT CREATED |
| UAT operator / approver | PENDING |
| Runtime execution | NOT EXECUTED |
| Result | BLOCKED — isolated resources not yet provisioned |

**Important:** This guide is preparation documentation, not evidence that UAT resources were created or tests were executed.
