# Personal Gmail Identity Gateway — Isolated Runtime UAT Plan

**Status:** BLOCKED — runtime UAT must not be executed against the current shared identity storage.
**Target architecture:** One existing INTAL Apps Script project; one canonical production deployment.
**Identity model:** Google Identity Services ID token + ADMIN-issued, single-use email invitation.
**Timezone:** Asia/Jakarta.

## 1. Release-critical finding

The existing WorkspaceIdentityUat.gs probe is not a valid runtime test for the selected personal-Gmail invitation architecture:
- It authenticates through Session.getActiveUser() and a Workspace-domain allowlist.
- It uses the UAT-only spreadsheet property for its own read-only probe.
- It does not execute Google Identity Services ID-token verification, invitation delivery/redemption, or the production Identity Gateway session lifecycle.

More importantly, the actual invitation and session implementation currently uses getDb_():
- identityGatewayEnsureStorageV1_()
- identityGatewayCreateInvitationV1_()
- identityGatewayRedeemInvitationV1_()
- identityGatewayIssueSessionV1_()
- identityGatewayFindUserByEmailV1_()
- session resolve/revoke and role-permission lookup

Those functions therefore target the canonical INTAL spreadsheet configured by SPREADSHEET_ID.

A second deployment from the same Apps Script project shares project Script Properties and source code. Creating a second deployment alone does not isolate invitation, user, permission, or session writes. Running the current invitation flow in such a deployment could write test users, invitations, and sessions into canonical production storage. This is prohibited.

## 2. Mandatory storage isolation work before UAT

Implement a server-controlled identity-storage provider that supports:
- PRODUCTION: existing canonical getDb_() storage; default behavior must remain unchanged.
- UAT: explicitly isolated synthetic spreadsheet storage; never fall back to SPREADSHEET_ID or canonical getDb_().

The environment selector must be derived from a trusted server-side deployment context, not from a browser argument, query parameter, hash, or user-supplied RPC argument. If the runtime cannot reliably distinguish the UAT deployment from production, fail closed and do not enable UAT writes.

All Identity Gateway reads and writes must use the same injected storage provider for a complete request. The selected provider must cover USERS, PERMISSIONS, IDENTITY_INVITATIONS, and IDENTITY_SESSIONS. Public OAuth client configuration may be shared only if it is intentionally the same client ID and does not expose a secret. No UAT execution may modify production Script Properties.

Add tests proving:
- UAT provider never calls canonical getDb_() or opens SPREADSHEET_ID.
- Production provider remains canonical and unchanged.
- Browser arguments cannot select or override storage mode.
- Unknown/ambiguous deployment context fails closed.
- UAT invitations, redeemed users, sessions, revocations, and permission reads all stay in the synthetic spreadsheet.
- UAT cleanup cannot target canonical resources.
- Concurrent redemption and compensation remain atomic within the selected store.

Do not create a second Apps Script project unless the project owner explicitly changes the one-project architecture decision.

## 3. UAT resources after isolation is implemented

Use only a dedicated synthetic spreadsheet with USERS and PERMISSIONS fixtures; dedicated IDENTITY_INVITATIONS and IDENTITY_SESSIONS tabs; test Gmail accounts controlled by the owner and designated testers; the configured Google OAuth Web Client ID and authorized JavaScript origin appropriate to the UAT web app; and a separately created UAT deployment of the existing Apps Script project with a verified server-side UAT execution context.

Never use real employee accounts, production user records, production invitations, production sessions, or the canonical spreadsheet.

## 4. Runtime cases

| ID | Scenario | Expected |
|---|---|---|
| PG-UAT-01 | OAuth client configuration | Correct public client ID; no client secret exposed |
| PG-UAT-02 | Google sign-in nonce issue | Unique nonce with bounded expiry |
| PG-UAT-03 | Valid Google ID token | Issuer, audience, expiry, issued-at, email_verified, subject and nonce verified |
| PG-UAT-04 | Invalid audience / issuer / signature / expiry | Rejected |
| PG-UAT-05 | Nonce replay | Rejected |
| PG-UAT-06 | ADMIN issues invitation | Only permitted roles; token emailed once; raw token never returned or stored |
| PG-UAT-07 | Mail delivery failure | Invitation revoked/compensated; no active unusable invite |
| PG-UAT-08 | Correct invited Gmail redeems token | Synthetic user and session created atomically |
| PG-UAT-09 | Different Gmail redeems token | Email mismatch; no user/session mutation |
| PG-UAT-10 | Expired/replayed/revoked invitation | Rejected |
| PG-UAT-11 | Existing active account | Duplicate activation rejected |
| PG-UAT-12 | Session expiry/revocation | Protected RPC denied |
| PG-UAT-13 | Disabled user | Session rejected |
| PG-UAT-14 | Direct protected RPC without Gateway context | Rejected |
| PG-UAT-15 | Permission removed | Next protected call denied |
| PG-UAT-16 | Role-specific navigation | Only permitted pages visible and accessible |
| PG-UAT-17 | Daily Input navigation/read-only | Page opens and permitted read-only data renders; do not save, submit, review, correct or mutate canonical business data in identity-only UAT |
| PG-UAT-18 | Import / Dashboard / GIS / INTAL TV | Verify route and read-only rendering only; no import, backup, or business-data writes in identity-only UAT |
| PG-UAT-19 | Logout | Session revoked; browser credential cleared; back navigation does not restore access |
| PG-UAT-20 | Storage isolation | Every UAT mutation confined to synthetic spreadsheet; canonical production checksums and row counts unchanged |

## 5. Release exit criteria

- All PG-UAT cases pass with correlation IDs and Asia/Jakarta timestamps.
- Storage provider selection is proven server-side and cannot be client-overridden.
- Canonical spreadsheet, Script Properties, production deployment ID/version and production user/session data remain unchanged during UAT.
- Invitation email delivery and one-time redemption are verified with controlled test Gmail accounts.
- ADMIN/SUPERVISOR/OPERATOR/VIEWER/AUDITOR route and RPC authorization are verified.
- Browser runtime confirms navigation and data rendering; source-level CI alone is insufficient.
- Independent review completed.
- Rollback target and procedure are verified before production cutover.

## 6. Current decision

Do not deploy PR #455 to production yet. The current code passes source-level CI, but the selected personal-Gmail runtime UAT cannot safely run on a second deployment while identity functions still resolve storage through canonical getDb_().

The next engineering task is to implement and test the trusted storage-provider boundary. Until that boundary exists and its deployment-context selection is proven, keep PR #455 Draft, do not merge, do not run invitation redemption against production, and do not change canonical production data or Script Properties.
## 2A. Implemented deployment-bound storage provider (source-level)

The Identity Gateway now selects storage through `identityGatewayStorageContextV1_()`, using the executing Apps Script deployment URL from `ScriptApp.getService().getUrl()`. The browser cannot pass an environment, spreadsheet ID, or storage selector.

Required Script Properties (shared by deployments in this Apps Script project):
- `INTAL_PRODUCTION_WEBAPP_URL`: exact production web-app deployment URL.
- `INTAL_UAT_WEBAPP_URL`: exact isolated UAT web-app deployment URL.
- `INTAL_UAT_SPREADSHEET_ID`: dedicated synthetic UAT spreadsheet ID.
- Existing `SPREADSHEET_ID`: canonical production spreadsheet ID.

Selection policy:
- Exact production URL match -> existing canonical `getDb_()`.
- Exact UAT URL match -> `SpreadsheetApp.openById(INTAL_UAT_SPREADSHEET_ID)`.
- UAT spreadsheet ID must be syntactically valid and differ from canonical `SPREADSHEET_ID`.
- Missing URLs, equal URLs, unavailable runtime URL, unknown URL, or invalid UAT storage identity -> fail closed. There is no implicit production fallback.
- UAT requires pre-existing synthetic `USERS` and `PERMISSIONS` fixture tabs with required columns. UAT does not run permission migrations.
- All Identity Gateway storage reads/writes (users, permissions, invitations, sessions, revocation) now go through the provider. Production remains routed to `getDb_()`.

**Important runtime dependency:** Before any UAT deployment is used, verify that `ScriptApp.getService().getUrl()` returns the exact deployment URL for the currently executing web app in both production and UAT. This behavior has not yet been proven in a live Apps Script runtime. If it returns a common or blank URL, the provider intentionally fails closed; do not weaken the check or substitute a browser parameter.

### UAT configuration sequence
1. Create a new synthetic spreadsheet outside the canonical production spreadsheet.
2. Seed only synthetic `USERS` and `PERMISSIONS` fixtures; never copy production user records or permissions blindly.
3. Configure all three deployment properties above through the Apps Script editor's Script Properties. Do not send IDs or secrets in chat.
4. Deploy the same code as a separate UAT deployment and record its exact `/exec` URL.
5. Verify runtime URL resolution with a read-only diagnostic before enabling any invitation or session mutation.
6. Run PG-UAT cases only after the diagnostic proves UAT selection; compare canonical production checksums/row counts before and after.

### Source-level provider implementation and CI — 2026-12-29

Implemented in `gas/IdentityGatewayCore.gs`:
- Added `identityGatewayStorageContextV1_()` and `identityGatewayGetStorageV1_()`.
- All Identity Gateway reads/writes now use the provider; the only direct `getDb_()` call remaining in this file is the explicit PRODUCTION branch inside the provider.
- UAT fixture checks require pre-existing `USERS` and `PERMISSIONS` tabs and required headers; missing fixtures fail closed.
- UAT permission lookup reads only the synthetic permission fixture and skips production permission migrations.
- Production still uses canonical `getDb_()` and preserves existing permission migrations.
- Added a VM contract that verifies UAT uses only the synthetic spreadsheet, production uses only canonical storage, browser query parameters do not affect provider selection, and unknown/unavailable/ambiguous/misconfigured contexts fail closed.
- Updated the session runtime contract to stub the trusted production deployment context and permission migrations.

CI on implementation head `74ffe638016bb63d8f6a26c3a06a314bad526b27`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

The provider is not yet runtime-certified. In particular, `ScriptApp.getService().getUrl()` must be observed from both actual deployments to prove it returns a distinct URL for the currently executing deployment. Until that is verified, do not configure UAT properties, execute invitation/session writes, merge, or deploy.

### Additional auth and audit path isolation — 2026-12-29

A follow-up cross-file audit found two more paths outside IdentityGatewayCore:
- `adminCreateUser()` in `Auth.gs` previously wrote the USERS row through `getDb_()`. It now resolves the selected storage through `identityGatewayGetStorageV1_()` when the Identity Gateway provider is available.
- `appendAudit_()` and `listAuditEventsAdmin()` in `AuditService.gs` previously accessed AUDIT_LOG through `getDb_()`. They now resolve the selected identity storage in Gateway context, so UAT user administration and its audit events remain in the synthetic store.

Added contract assertions for the Auth and AuditService storage paths. CI on source head `50a8c8731f59341515a0a119a00ba5888c2f3314`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

This is still source-level verification. No runtime UAT, Gmail invitation, production deployment, merge, or canonical spreadsheet mutation has occurred.

### Legacy Auth permission and bootstrap paths — 2026-12-29

A further audit found remaining direct canonical-storage references in legacy `Auth.gs`:
- `ensureDailyPermissionMigration_()` and `ensureBackOfficePermissionMigration_()` now resolve the trusted storage context and return without migration when the context is UAT.
- In Gateway deployments, `getRolePermissions_()` delegates to `identityGatewayReadRolePermissionsV1_()`, which reads the selected store. The legacy direct canonical fallback remains only for a non-Gateway compatibility environment.
- `bootstrapAdmin_()` now resolves the selected identity store through the provider when available.
- Existing ADMIN user creation already uses the selected identity storage provider.
- Storage isolation contract tests cover UAT migration skip, role-permission delegation, and admin bootstrap routing.

CI on implementation head `5637b5b9638c84dad9c090e337078be11fd86d4a`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

### UAT scope limitation — business data

The identity storage provider isolates USERS, PERMISSIONS, IDENTITY_INVITATIONS, IDENTITY_SESSIONS, and identity audit access. It does not automatically redirect the application's canonical business-data services (daily input ledgers, import datasets, backups, and reporting) to a synthetic business database.

Therefore, identity-only UAT may verify navigation and read-only page rendering, but must not execute daily-input save/submit/review/correction, imports, backup creation, or any business-data mutation. Those workflows require a separate synthetic business-data environment or a specifically approved, reversible fixture plan. Do not treat identity-storage isolation as full application-data isolation.

### Stronger environment identity: separate Apps Script projects — 2026-12-29

The earlier deployment-URL selector has been replaced. Production and UAT must be separate Apps Script projects with different immutable script IDs. A second deployment of the same Apps Script project is not an acceptable UAT boundary because Script Properties are shared by deployments in one project.

Required Script Properties in the production project:
- `INTAL_PRODUCTION_SCRIPT_ID`: exact Apps Script project ID of production.
- `INTAL_UAT_SCRIPT_ID`: exact Apps Script project ID of the separate UAT project.
- `INTAL_UAT_SPREADSHEET_ID`: synthetic identity spreadsheet ID.
- Existing `SPREADSHEET_ID`: canonical production spreadsheet ID.

The UAT project must independently receive the same property names and values needed to identify the two project IDs, plus its own synthetic `SPREADSHEET_ID` and UAT spreadsheet ID. The UAT project must not receive production OAuth secrets, production spreadsheet IDs as its active storage, or production-only deployment credentials. Never copy the production Script Properties wholesale.

The resolver uses `ScriptApp.getScriptId()`, not URL, query parameters, or browser input:
- production script ID -> canonical `getDb_()`.
- UAT script ID -> synthetic UAT spreadsheet.
- unknown, missing, equal, or unavailable IDs -> fail closed.
- UAT spreadsheet must differ from the active project's canonical `SPREADSHEET_ID`.

This is a stronger project-level boundary, but it still requires live validation of the actual UAT project ID and spreadsheet before writes. The code-level contract test now exercises production, UAT, unknown, missing, ambiguous, and same-spreadsheet failure cases. The session runtime contract mock was updated to use project IDs.

**Migration/deployment caution:** Do not create a second project by simply deploying a second version or deployment in the production project. Create a distinct Apps Script project, then push the same reviewed source to it through its own clasp project configuration. The existing production project and deployment remain unchanged.

### Server-side UAT business RPC deny-by-default — 2026-12-29

A further boundary was added because identity-storage isolation alone does not redirect business services away from the canonical spreadsheet. A read-only UI restriction in a test plan is not a sufficient security control.

`identityGatewayAssertRpcEnvironmentV1_()` now executes in the central Gateway dispatcher before per-RPC authorization and before handler invocation. In the UAT Apps Script project, only this explicit identity RPC allowlist is accepted:
- `adminCreateInvitationV1`
- `identityGatewayLogoutV1`
- `getGoogleIdentityClientConfigV1`
- `beginGoogleIdentitySignInV1`
- `redeemGoogleInvitationV1`
- `listAuditEventsAdmin`

Every other RPC—including dashboard, GIS, daily input, import, backup/recovery, reporting, and business-data mutation—is rejected with `IDENTITY_UAT_BUSINESS_RPC_BLOCKED`. Production dispatch is unchanged. This prevents identity-only UAT from accidentally reading or mutating canonical business datasets through the Gateway.

Consequently, full menu/data rendering in UAT remains intentionally unavailable until a separate synthetic business-data store and explicit per-service UAT adapters are implemented. Do not bypass this deny-by-default control to make pages appear populated.

### Central business-storage barrier for direct Apps Script RPC — 2026-12-29

The dispatcher allowlist alone does not protect functions exposed directly by `google.script.run`. To prevent identity-only UAT from reaching canonical business data through legacy or public-read handlers, `getDb_()` in `Config.gs` now resolves the trusted Apps Script project context and throws `IDENTITY_UAT_BUSINESS_STORAGE_BLOCKED` whenever the current project is UAT.

This protects legacy business services and public TV read adapters that rely on the canonical `getDb_()` helper, even when invoked outside the Gateway dispatcher. Identity Gateway UAT storage remains available only through `identityGatewayGetStorageV1_()`, which opens the configured synthetic spreadsheet directly.

The storage isolation contract now evaluates the actual `getDb_()` implementation in a VM UAT context and asserts:
- Identity provider opens only the synthetic UAT spreadsheet.
- Direct `getDb_()` calls fail with `IDENTITY_UAT_BUSINESS_STORAGE_BLOCKED`.
- No canonical spreadsheet open occurs during the denied operation.

This central barrier is not a substitute for auditing every direct `SpreadsheetApp.openById()` call. Any business service that bypasses `getDb_()` must remain excluded from the UAT project source bundle or receive an equivalent environment guard. Production `getDb_()` behavior is unchanged.

### Central storage barrier contract verification — 2026-12-29

The first CI attempt exposed a test-harness extraction-regex issue, not a runtime implementation failure. The contract test was corrected to extract the multiline `getDb_()` function from `Config.gs` and execute it in the UAT VM context.

CI on code head `c31bc036d296b0b953b9823297c31c3c0435d72e`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deploy job: SKIPPED (pull request).

The test now proves that identity-only UAT's identity provider opens the synthetic spreadsheet while the real `getDb_()` helper throws `IDENTITY_UAT_BUSINESS_STORAGE_BLOCKED` and does not open canonical storage.

Scope qualification: this protects business handlers that use `getDb_()`. A complete source inventory of all direct `SpreadsheetApp.openById()` and `getActiveSpreadsheet()` calls in every business module has not yet been completed. Those bypasses must be audited before deploying the full application bundle to the UAT project. Until then, keep UAT deployment source restricted to the identity-only bundle.

### Guarded direct spreadsheet access across business services — 2026-12-29

The source audit found direct `SpreadsheetApp.openById()` calls outside `getDb_()`. These existed in Daily Input staging, Kanwil persistence/staging, Google source connector, Backup/Recovery, Passport snapshot verification, and `setupApp_()`.

A central helper was added:
- `identityGatewayAssertBusinessStorageAllowedV1_()`
- `identityGatewayOpenBusinessSpreadsheetByIdV1_(spreadsheetId)`

The audited service files now route direct business spreadsheet opens through the helper:
- `DailyInputService.gs`
- `KanwilPersistenceService.gs`
- `KanwilStagingService.gs`
- `SourceConnectorService.gs`
- `BackupService.gs`
- `BackupRecoveryService.gs`
- `PassportGovernanceService.gs`
- `Code.gs` (including a guard before `setupApp_()` can use active spreadsheet fallback)

The storage contract test inventories these modules and rejects remaining direct `SpreadsheetApp.openById()` calls. Existing runtime contract fixtures were updated to inject the guarded opener.

CI on code head `9515cda36ecd9259cde9d84d167ddb8086aad9bf`:
- RPC Security Contract: PASS.
- Google Apps Script validation / repository test suite: PASS.
- Production deploy job: SKIPPED (pull request).

Scope qualification: this is not yet proof that every executable function in the full application is safe for the identity-only UAT project. The project still needs a deliberately restricted source bundle, and a complete repository-wide scan for alternative APIs such as Advanced Sheets API, Drive file access, and any remaining direct spreadsheet access outside the inventoried modules remains a release gate. Keep the UAT project identity-only; do not deploy the full business bundle there until those paths are explicitly guarded.
