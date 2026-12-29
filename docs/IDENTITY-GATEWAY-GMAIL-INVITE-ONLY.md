# INTAL Gmail Invite-Only Identity Gateway

Status: implementation design and migration contract; NOT production-enabled.

## Decision

INTAL users authenticate with personal Google accounts using Google Identity Services (GIS). Access is invite-only. An ADMIN creates an invitation for one exact Gmail address and assigns the role. A recipient must authenticate with the same Google identity and redeem the invitation once. No self-registration and no role selection by the recipient.

## Trust boundaries

1. Browser receives a Google ID token from GIS. The browser is untrusted.
2. Server verifies the token with Google's token verification endpoint and validates signature/issuer, configured OAuth Web Client ID audience, accepted Google issuer, future expiration, verified email, and a server-issued, unexpired, one-time nonce.
3. Server normalizes the verified email and resolves an invitation/user record. Never accept email, role, or user ID from browser input as identity.
4. Server issues a random opaque INTAL session secret. Store only its SHA-256 digest server-side; bind it to user ID, auth time, expiry, and revocation state. Return the opaque secret once.
5. Every protected RPC must validate the session and authorize the required permission on the server for that individual call. A login-only check is insufficient.

## Invitation lifecycle

PENDING -> REDEEMED -> ACTIVE; expiry/revocation are terminal states. Suggested default invitation lifetime: 24 hours, one redemption. ADMIN selects an allowlisted role. Use a lock for invitation creation/redemption and re-check ADMIN permission after acquiring the lock. Do not create a second user when the email already exists; require an explicit re-invitation/reactivation policy.

Recommended USER_INVITATIONS columns: invitation_id, email, role, token_hash, status, expires_at, invited_by, created_at, redeemed_at, redeemed_by_user_id, revoked_at, revoked_by, audit_event_id.

Recommended AUTH_SESSIONS columns: session_id, token_hash, user_id, email, issued_at, expires_at, last_seen_at, revoked_at, revoked_by, auth_provider.

## Session and browser handling

- Store opaque session token in sessionStorage, not URL, query string, fragment, logs, or localStorage.
- Never place Google ID tokens or INTAL session tokens in audit details.
- Use HTTPS only.
- Use CSRF-resistant nonce challenge and one-time consumption.
- Logout revokes the server session; clearing browser storage alone is not revocation.
- Use short session lifetime (initial proposal 8 hours) and idle timeout; re-authenticate for sensitive admin actions.
- Do not use Session.getActiveUser() as the identity source for personal Gmail accounts.

## RPC migration blocker

Apps Script exposes top-level functions through google.script.run. Replacing the frontend call helper with one generic dispatcher does NOT protect legacy top-level functions: callers can still invoke those functions directly. A safe migration must either make all data RPCs private/non-callable and expose only a single allowlisted gateway, or add a verified session credential and authorization guard to every exposed protected RPC, then prove manifest completeness and direct-call denial.

The existing RPC_MANIFEST_V1 is currently an inventory plus static security contract, not an execution dispatcher. Do not claim gateway coverage until every callable protected endpoint is covered and the static test rejects any unguarded direct endpoint.

## Bootstrap and rollout

1. Create GIS OAuth Web Client ID in a controlled Google Cloud project. Configure exact production origin and authorized origin settings. Client ID is public configuration, not a secret; do not commit client secrets.
2. Configure INTAL_GOOGLE_OAUTH_CLIENT_ID in Script Properties.
3. Run a one-time ADMIN bootstrap from Apps Script editor with operator confirmation, only if USERS contains no active ADMIN. Never expose bootstrap as a public RPC.
4. Create invite and session sheets with exact schema; do not mutate monthly canonical datasets.
5. Implement server token verification, nonce, invite redemption, session issuance/revocation.
6. Migrate all RPC endpoints and direct-call security contracts.
7. Update UI login/session handling and route loading.
8. Rollout to a new version only after a complete callable-function inventory, all tests passing, review, and controlled production release. Keep current deployment rollback version recorded.

## Explicit non-goals

- No anonymous access to protected data.
- No automatic ADMIN assignment.
- No trusting browser-supplied email or role.
- No disabling existing authorization checks.
- No change to monthly dataset baselines, existing role/permission assignments, or production data during implementation.
- No production deployment from this branch.
## Repository audit update — 2026-12-29

The current `RPC_MANIFEST_V1` inventory contains 103 classified callable entries:
- 87 protected endpoints with named permissions;
- 11 public read-only TV endpoints;
- 2 self-scope endpoints;
- 1 web entrypoint;
- 1 stateless validation endpoint;
- 1 UAT-protected endpoint.

The current browser helper still dispatches directly through `google.script.run[fn](...args)`. There is no `invokeRpcGatewayV1` dispatcher and no Google Identity Services client initialization in the current `index.html`. The existing identity resolver still falls back to `Session.getActiveUser().getEmail()` unless the Workspace enforcement Script Property is enabled. This does not satisfy personal-Gmail authentication.

Consequences:
- A successful public-shell render is not proof that the user is authenticated.
- Protected back-office and daily bootstrap calls continue to reject a personal Gmail user if Apps Script returns an empty active-user email.
- Public TV endpoints are intentionally public and must remain read-only; do not accidentally require a private INTAL session for those endpoints.
- `validateDailyInputPayloadV1` is stateless validation and must not be treated as an authorization bypass for persistence.
- `hasPermission` and `getMyPermissions` are self-scope endpoints; their responses must be derived only from the verified session identity after migration.

### Required migration work before declaring Gmail access complete

1. Add server-issued, one-time nonce challenge and Google ID-token verification against the configured OAuth Web Client ID.
2. Implement invitation creation, redemption, expiry and revocation with hashed invitation tokens, locking, audit correlation, and allowlisted roles.
3. Implement opaque INTAL session issuance with server-side SHA-256 token digests, expiry, revocation, and identity binding.
4. Migrate every protected manifest endpoint to obtain identity from the INTAL session, not browser-supplied email or `Session.getActiveUser()`.
5. Preserve explicit public-read-only TV and stateless-validation contracts; enforce their input and data minimization.
6. Make the browser RPC helper attach the session credential only to protected calls, while ensuring every backend endpoint independently validates it. A frontend-only wrapper is not a security boundary.
7. Add automated tests that compare all top-level callable functions with the manifest, prove each protected endpoint rejects missing/invalid/revoked sessions, and prove public TV endpoints cannot mutate data.
8. Bootstrap the first ADMIN through a one-time editor-only procedure; never expose bootstrap as a public RPC.

No identity gateway code has been enabled by this audit update. This section records the verified migration gap so subsequent implementation does not overstate readiness.

### Transport and authorization boundary — additional blocking finding

The current browser helper is:

```javascript
function call(fn,...args){
  return new Promise((resolve,reject)=>
    google.script.run.withSuccessHandler(resolve)
      .withFailureHandler(e=>reject(e))[fn](...args)
  );
}
```

This invokes each Apps Script function directly. A browser-only wrapper or hidden menu is not an authorization boundary: callers can invoke exposed Apps Script functions without using the helper.

A safe session migration must not rely on a mutable global "current user" variable set by one RPC and read by a later RPC. Separate Apps Script executions can run concurrently and must not share authentication state. The session credential must be carried with each protected operation and validated inside that same server execution.

Before implementation is approved, choose and test one explicit transport pattern:
- pass a session credential as an explicit argument to a single gateway dispatcher, with an immutable server-side allowlist mapping to protected operations; OR
- pass a session credential as an explicit argument to every protected RPC and validate it at the start of that function.

In either pattern:
- direct calls to the old protected RPCs must fail closed after cutover;
- dispatch must reject names absent from the manifest and reject public/read-only functions for writes;
- argument binding must be schema-aware (do not accept arbitrary function names or use `eval`);
- each protected call must resolve the session, check active user status, current role/permission, expiry, and revocation in the same execution;
- no email, role, permission list, or user ID supplied by the browser is authoritative;
- session tokens must never be written to logs, audit details, URLs, or localStorage;
- use a short-lived in-memory browser token only where feasible, and reauthenticate after reload if secure persistence is not available;
- rotate/revoke sessions after invitation redemption, account disablement, or role changes.

### Deployment dependency

Google OAuth Web Client ID must be configured as a Script Property or deployment-managed configuration and its exact audience must be checked server-side. No client ID is currently verified in this repository. Do not enable personal-Gmail login until this value and the production OAuth consent configuration are supplied and reviewed. Do not use a client secret in browser code.

This is an architecture gate, not a completed implementation. The current PR remains a source-level navigation and shell correction; it does not yet implement the personal-Gmail Identity Gateway.

### Protected RPC cutover inventory — generated from RPC_MANIFEST_V1

The 87 protected functions below are the mandatory cutover inventory. The migration is incomplete until each endpoint either receives a validated session credential and checks current permission within the same execution, or is explicitly removed from the callable surface. Existing permission names remain authoritative; this inventory does not grant or broaden roles.

| Permission | Protected RPCs |
|---|---|
| Permission | Protected RPCs |
|---|---|
| `audit.read` | `listAuditEventsAdmin`, `getBackupRecoveryCenterV1`, `getBackupSnapshotReconciliationPreviewV1`, `verifyBackupRecoverySnapshotV1`, `verifyResidencePermitSnapshot`, `getDatasetHealthCenterV1`, `verifyDatasetRegistryIntegrityV1`, `verifyPassportServiceMonthly`, `verifyPassportServiceMonthly2026Ytd`, `verifyPassportServiceExportV1`, `verifyPassportServiceSnapshot`, `verifyPassportServiceMonthly2025`, `verifyPassportServiceMonthly2025Snapshot`, `verifyPassportYearOverYearForensic`, `listPeriodClosures`, `getProductionEvidenceCenterV1`, `verifyDatasetIntegrityV1`, `verifyResidencePermitMonthlyIntegrity`, `verifyResidencePermitExportV1`, `runDashboardRegressionSmokeV1`, `runProductionSmokeTestV1` |
| `admin.users` | `adminCreateUser` |
| `admin.config` | `setBackupFolder`, `getBackupConfig`, `createResidencePermitSnapshot`, `provisionKanwilStagingFromConfiguredId`, `verifyKanwilStorageTargetsV1`, `listRunningTextsAdmin`, `saveRunningText`, `deleteRunningText`, `provisionDailyInputStorageV1`, `ensureOfficeReferenceSheet`, `seedOfficeReferenceDraft`, `prepareOfficeReferenceDraftMetadata`, `previewOfficeReferenceGeocoding`, `verifyOfficeReferenceCoordinatesV1`, `createPassportServiceSnapshot`, `createPassportServiceMonthly2025Snapshot`, `closePeriod`, `reopenPeriod` |
| `backoffice.access` | `getBootstrap`, `getKanwilEntryStatus`, `getKanwilWorkspaceDataV1`, `listKanwilApplications`, `saveKanwilApplication`, `saveKanwilImportBatch`, `reviewKanwilApplication`, `resolveKanwilDuplicateV1`, `cancelKanwilIncompleteEntriesV1`, `permanentlyDeleteKanwilUatSampleV1`, `reviseKanwilApplication`, `reconcileKanwilBatch`, `inspectKanwilRecovery`, `commitKanwilApplication`, `getMpasporQuotaDashboard` |
| `daily.read` | `getDailyBootstrap`, `getDailyInputPolicyV1`, `parseDailyNarrativeReportV1`, `getDailyServiceContractV1`, `listDailyInputOffices`, `listDailySubmissions` |
| `daily.draft` | `saveDailyDraft` |
| `daily.submit` | `submitDailyInput` |
| `daily.review` | `reviewDailySubmission` |
| `daily.correct` | `correctDailySubmission` |
| `daily.void` | `voidDailySubmission`, `reopenDailySubmission` |
| `dashboard.read` | `getActiveRunningTexts`, `getDashboardSummary`, `getResidencePermitDashboard`, `getPassportDashboard`, `getCrossServiceReporting`, `getPassportYearOverYearAnalytics` |
| `map.read` | `getPassportMap`, `getResidencePermitMap`, `getOfficeReferenceStatus` |
| `dataset.export` | `exportResidencePermitMonthly`, `exportPassportServiceMonthly` |
| `dataset.read` | `getResidencePermitDrilldown`, `getPassportDrilldown`, `listDatasets` |
| `dataset.import` | `previewImport`, `commitImport`, `listGoogleSourceSheets`, `previewGoogleSourceImport`, `commitGoogleSourceImport` |
| `dataset.write` | `repairPassportServiceMonthly2025DerivedTotal` |

**Review note:** This table is reconciled against the current source manifest. The RPC manifest remains the source of truth for permission assignments; do not infer permissions from function names. CI must fail if any protected endpoint is omitted from the session migration inventory.

### Cutover invariants

- Do not switch the global identity resolver to session-only until the browser has been updated to attach the session credential to every protected call and all 87 server entrypoints validate it.
- Do not leave any legacy protected endpoint callable without a session guard after cutover.
- Keep public TV endpoints read-only and independent of back-office session, but continue enforcing output minimization.
- Keep UAT-protected identity and storage isolated from production.
- Do not alter monthly canonical datasets or existing role assignments during identity migration.

### Authorization preflight and legacy RPC boundary — 2026-12-29

The manifest-backed authorization preflight `identityGatewayAuthorizeRpcV1_` is now covered for protected permissions, public read-only endpoints, stateless validation, self-scope, web entrypoints, UAT-only functions, and unknown RPC names.

This is **not yet an executable RPC dispatcher and does not secure legacy direct Apps Script function calls**. Existing UI clients still call `google.script.run[fn](...args)`. A dispatcher that merely authorizes and then invokes legacy functions is not sufficient: legacy handlers still call the old identity resolver, and an unrestricted dynamic function lookup would create an invocation surface not constrained by per-method argument schemas.

Therefore:
- Do not route production UI calls through a dispatcher yet.
- Do not claim the 87 protected handlers are session-enforced.
- Before cutover, refactor each protected handler to accept an explicit trusted authorization context from a single dispatcher, or use a safe per-handler session wrapper; never accept a browser-supplied user/role/permission object.
- Build a static server-side handler registry and per-RPC argument schemas. Do not use `eval`, arbitrary property lookup, or arbitrary argument forwarding.
- Only after all protected endpoints are covered, remove direct legacy access and migrate UI clients. Preserve public TV methods as an explicit read-only allowlist.

Additional token hardening: Google ID token verification now requires `iat` and non-empty `sub`, bounds token lifetime, checks issuer/audience/expiry/email verification, and validates nonce before session issuance. Session revocation revalidates the actor after acquiring the script lock. User lookup now fails closed if required USERS columns are absent.

### Google Sign-In client configuration endpoint — 2026-12-29

Added `getGoogleIdentityClientConfigV1()`, classified as `public_onboarding`. It returns only the OAuth Web Client ID (a public identifier), provider name, and an explicit configured flag. It never returns a client secret. The ID is read from Script Properties key `INTAL_GOOGLE_OAUTH_WEB_CLIENT_ID`; if absent, the response is `configured:false` and token verification fails closed.

Contract tests cover public manifest classification and ensure the client configuration reader references only the public client ID property.

**Frontend cutover remains NOT IMPLEMENTED.** `gas/index.html` still starts with legacy `getBootstrap/getDailyBootstrap` and direct `google.script.run` calls; there is no Google Identity Services button or session transport in the page. Do not set the rollout percentage to complete and do not activate this endpoint as a production authentication replacement until:
- the OAuth Web Client ID is provisioned in Apps Script Script Properties and its authorized origins/redirect settings are reviewed;
- the frontend sign-in, one-time invitation entry, session lifecycle and logout are implemented;
- all protected RPC entrypoints are moved behind session-aware guards, with public TV explicitly allowlisted;
- a migration path for existing ADMIN/OWNER accounts is approved and tested without allowing invitation-based ADMIN escalation.

### Invitation delivery compensation race hardening — 2026-12-29

Invitation creation now records the actor revalidated inside the Script Lock. If `MailApp.sendEmail` throws, compensation reacquires the Script Lock, finds the invitation by its digest, and revokes it only when exactly one matching invitation remains neither redeemed nor revoked. This avoids blindly revoking an invitation that may have been redeemed while the email provider returned an ambiguous delivery error.

The invitation contract test covers the lock-protected compensation and the redeemed/revoked guards. CI passed on commit `4b2fe9c5047a320c03a60459bfb9ff5d8b74151d`:
- RPC Security Contract: PASS
- Google Apps Script validation: PASS
- Production deploy job: SKIPPED (pull request)

This remains a source-level/contract verification. It does not prove live Gmail delivery semantics or end-to-end Google Sign-In in the Apps Script production runtime.

### Trusted server-side RPC identity context — 2026-12-29

Added a server-only identity context seam to `Auth.gs`. When a future static dispatcher sets `INTAL_RPC_IDENTITY_CONTEXT_V1_` after successful session and manifest authorization, existing `getCurrentUser_`, `requirePermission_`, and `requireBackOfficeAccess_` guards consume that trusted principal and preserve the existing permission checks. Browser arguments cannot directly set Apps Script server globals.

Contract coverage verifies that a Gmail session principal can pass the legacy guard path, that missing permissions remain denied, and that an OPERATOR cannot gain back-office access.

**Important boundary:** no production RPC dispatcher sets this context yet, and the browser still calls legacy `google.script.run` functions directly. This is a compatibility seam, not a completed security cutover. Do not enable it as a standalone authentication mechanism.

### Initial static RPC dispatcher slice — 2026-12-29

Added `identityGatewayDispatchRpcV1(sessionToken, rpcName, args)` with an explicit server-side handler registry for:
- `getGoogleIdentityClientConfigV1`
- `beginGoogleIdentitySignInV1`
- `redeemGoogleInvitationV1`
- `getBootstrap`
- `getDailyBootstrap`

The dispatcher rejects unregistered handlers, rejects non-array or oversized argument lists, runs manifest authorization before protected handlers, installs the trusted server-side identity context only for the duration of the handler call, and clears/restores it in `finally`. The legacy Auth guards consume this context while preserving existing permission checks.

This is deliberately a **limited migration slice**, not full RPC coverage. All other handlers are not dispatchable through this new gateway yet. The frontend still calls legacy `google.script.run` directly, so no authentication cutover or production security claim is made. The dedicated manifest class `gateway_dispatch` marks the dispatcher entrypoint; it is not accepted as an ordinary target RPC by the authorization function.

CI on commit `805ac3179f5c558f3253514faeda7cf21a1729bc`:
- RPC Security Contract: PASS
- Google Apps Script validation: PASS
- Production deploy job: SKIPPED (pull request)

### Multi-stage expansion — 2026-12-29

**Static RPC surface:** expanded the dispatcher registry from the initial five handlers to 104 manifest-approved callable endpoints. Every invocation still passes through `identityGatewayAuthorizeRpcV1_`; protected handlers require a valid session and the permission assigned in `RpcManifest.js`. UAT-only and web-entrypoint functions are excluded. A manifest entry is not treated as authorization by itself.

**Browser session bridge:** `index.html` now provides `setGatewaySessionV1`, `getGatewaySessionV1`, `clearGatewaySessionV1`, and `callGatewayV1`. The shared `call()` wrapper prefers the Gateway dispatcher whenever a Gateway session token exists, so existing module loaders can migrate without individually rewriting every call site.

**Rollout boundary:** when no Gateway session exists, the browser still uses the legacy direct RPC path. This preserves current transitional behavior but means the application is not yet fully cut over to invite-only Gmail authentication. Google Sign-In UI, invitation redemption UI, logout control, and removal of the legacy fallback remain follow-up stages. Session token is held in tab-scoped `sessionStorage`; it is not persisted across browser sessions.

**Validation:** CI is running for the latest code commit. No production deployment, merge, or canonical data mutation was performed.

### Manifest-wide dispatcher and browser bridge CI — 2026-12-29

Latest tested code commit: `d1fc13b4b2fb5c941603439ee98a4ba6cc2201c5`.

- Dispatcher registry includes 104 manifest-approved callable handlers (web entrypoint and UAT-only RPCs excluded).
- Authorization is still performed against the manifest before handler execution.
- Browser shared call wrapper uses the dispatcher when a session token is present.
- Tab-scoped session storage helpers are available for session set/read/clear.
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment job: SKIPPED because this was a pull request.

This does not mean the app has completed the personal-Gmail invite-only migration: the Google Sign-In and invitation UI is not yet wired, legacy direct RPC remains the no-session fallback, and no production deployment was performed.

### Google Sign-In UI, invitation redemption, and server logout — 2026-12-29

Added the Google Identity Services client script and a pre-authentication login gate in `gas/index.html`. The user enters the one-time invitation token, completes Google Sign-In, and the client sends the credential plus server-issued nonce to `redeemGoogleInvitationV1`. A successful redemption stores the opaque session token in tab-scoped `sessionStorage`, then starts the existing workspace bootstrap through the Gateway dispatcher.

The login gate is bypassed for the separate public INTAL TV runtime. The back-office workspace is not bootstrapped until a Gateway session exists. Expired, revoked, invalid, or inactive sessions clear the browser token and return to the login gate.

Logout now calls the self-scoped `identityGatewayLogoutV1` dispatcher endpoint. The dispatcher passes its authenticated session token to the internal revocation routine, which marks that exact session revoked under Script Lock before browser state is cleared. If server revocation fails for a reason other than an already-invalid/expired session, the client keeps the token and reports the failure rather than pretending logout succeeded.

**Deployment prerequisite:** Script Property `INTAL_GOOGLE_OAUTH_WEB_CLIENT_ID` must contain the OAuth 2.0 Web application client ID. Do not put a client secret in Apps Script HTML or browser code. The OAuth client must be configured for the actual Apps Script web-app browser origin. No secret or client ID was added to source control.

CI on code commit `5f836237f6402514a9edb98ad7b2fbe2cafabe0a`:
- RPC Security Contract: PASS
- Google Apps Script validation: PASS
- Production deployment: SKIPPED (pull request)

This verifies source contracts only. Real Google Sign-In, OAuth origin configuration, invitation email delivery, and Apps Script runtime behavior still require isolated runtime verification before production cutover.

### ADMIN invitation management and final lifecycle contract — 2026-12-29

Added protected `adminCreateInvitationV1` to the manifest and static dispatcher. It requires `admin.users`, and its internal operation revalidates the session and ADMIN role under Script Lock. Routine invitations may grant only SUPERVISOR, OPERATOR, VIEWER, or AUDITOR; ADMIN cannot be granted through this flow. Invitation tokens are delivered to the recipient mailbox and are not returned to the admin browser.

Added an ADMIN-only invitation panel in the back-office UI with email, display name, and role fields. The panel is revealed only when the authenticated session has `admin.users`. It reports delivery status without exposing the one-time token.

The browser logout now uses the self-scoped Gateway endpoint to revoke the server session before clearing tab storage. Direct calls to the logout endpoint are rejected unless routed through the Gateway dispatcher.

CI on code commit `e7c4696f7ee5d3d69483a77d8ec46a1e24cfe3e6`:
- RPC Security Contract: PASS
- Google Apps Script validation: PASS
- Production deployment: SKIPPED (pull request)

Runtime OAuth configuration, actual Gmail delivery, browser login, and end-to-end module verification remain outstanding. Do not merge or deploy until those runtime checks and release approvals are completed.

### Fail-closed browser RPC cutover hardening — 2026-12-29

A source audit found that the shared browser `call()` wrapper still had a legacy arbitrary-name `google.script.run[fn]` fallback when no Gateway session existed. This meant protected RPCs could still be attempted directly before login, relying on individual legacy server guards rather than the intended invitation-only Gateway boundary.

Removed that fallback. The browser now permits no-session direct calls only through an explicit allowlist of:
- Google identity onboarding / invitation redemption endpoints;
- stateless daily payload validation;
- public read-only INTAL TV endpoints.

Every other no-session RPC rejects locally with `GATEWAY_SESSION_REQUIRED`. With a session, calls use only `identityGatewayDispatchRpcV1`. The separate public TV runtime remains available through the read-only allowlist.

CI on code commit `0c281bdc66bc2ce58c336a380a511cbf8695b596`:
- RPC Security Contract: PASS
- Google Apps Script validation: PASS
- Production deployment: SKIPPED (pull request)

This closes the browser-side legacy fallback but does not yet prove the Google OAuth client configuration or Apps Script runtime. End-to-end login and all module routes still require isolated runtime verification.

### INTAL TV public-route compatibility and dispatcher audit — 2026-12-29

A follow-up audit found that the TV runtime still selected protected back-office RPCs (`getPassportDashboard`, `getResidencePermitDashboard`, `getPassportMap`, and `getResidencePermitMap`) even though the browser no-session policy had been tightened. This would make the public TV display fail closed with `GATEWAY_SESSION_REQUIRED`.

Corrected the TV runtime to use the corresponding read-only public endpoints:
- `getPublicTvPassportDashboard` / `getPublicTvResidenceDashboard`
- `getPublicTvPassportMap` / `getPublicTvResidenceMap`

The separate TV display remains public read-only; protected back-office Dashboard and GIS continue to require Gateway sessions. Removed a duplicate `identityGatewayLogoutV1` static registry property and added contract assertions that the logout handler is registered exactly once and unknown RPCs remain rejected.

CI on code commit `e791f55f4627f1b34b795892a79d33a5d3f5ee87`:
- RPC Security Contract: PASS
- Google Apps Script validation: PASS
- Production deployment: SKIPPED (pull request)

No production deployment or canonical dataset mutation was performed. Actual browser/runtime verification of the TV route and Google OAuth remains outstanding.

### Server-side fail-closed enforcement for direct Apps Script RPC invocation — 2026-12-29

A critical server-side bypass remained after the browser legacy RPC fallback was removed: Apps Script top-level functions can still be invoked directly through `google.script.run` by a modified client, and `getCurrentUser_()` still fell back to `Session.getActiveUser()` plus the legacy USERS table when no trusted Gateway context existed. That could let an active legacy Gmail user reach protected handlers without an Identity Gateway session.

Closed this fallback in `gas/Auth.gs`. `getCurrentUser_()` now accepts only the server-injected `INTAL_RPC_IDENTITY_CONTEXT_V1_` established by the static dispatcher. Without that context it throws `GATEWAY_SESSION_REQUIRED`. Existing protected service functions continue to use their permission guards, but those guards now work only inside the Gateway dispatch lifecycle.

Updated contract tests:
- Direct `getCurrentUser_()` without dispatcher context is rejected.
- Direct protected RPC invocation is rejected even when a matching active legacy user record exists.
- Viewer/legacy identities cannot use direct permission checks.
- Admin user provisioning tests execute with a trusted Gateway context.
- Existing Gateway role and permission checks remain covered.

CI on code commit `d89b16ee8fd5d67083e2507599c23d191b823a4f`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deploy job: SKIPPED (pull request).

This is a server-side security boundary change. Any older client or integration that calls protected Apps Script functions directly without the Gateway dispatcher will now fail closed and must be migrated. Public read-only TV and public onboarding RPCs remain separate by manifest policy. No production deployment or canonical data mutation was performed.

### Public read-only endpoint policy audit — 2026-12-29

Added `gas/identity-gateway-public-endpoint-contract.test.js` to CI. The contract enumerates all 11 `public_read_only` methods in `RpcManifest.js`, confirms each is registered in the static dispatcher, checks their endpoint source blocks for direct Sheet/Drive/mail mutation primitives, and ensures they do not invoke back-office identity/permission guards as a public-access bypass.

The contract also preserves fail-closed behavior for unapproved manual running text and asserts that public analytical text and M-Paspor quota are derived from their aggregate/canonical read builders.

CI on code commit `27d3bff10f41f34e58b8d822a7f68bbd2ae017de`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

This is a source-level contract, not a live Apps Script permission or data-disclosure test. Runtime review of public TV output and OAuth/invitation flows remains outstanding.

### Back-office bootstrap permission mismatch — 2026-12-29

A permission-to-role audit found a concrete cause for protected back-office bootstrap failures: the RPC manifest required `backoffice.access` for `getBootstrap` and multiple Kanwil workspace handlers, but `DEFAULT_ROLES` assigned that permission to no role. This meant even an authenticated ADMIN/SUPERVISOR could be denied before the shell loaded, consistent with a blank or inaccessible back-office experience.

Corrected the role contract:
- ADMIN receives `backoffice.access`.
- SUPERVISOR receives `backoffice.access`.
- OPERATOR, VIEWER, and AUDITOR do not receive it and remain outside the ADMIN/SUPERVISOR back-office shell.

Existing installations use the `PERMISSIONS` sheet as the authorization source of truth, and setup does not reseed that sheet. Therefore changing defaults alone would not repair existing deployments. Added an idempotent, lock-protected one-time migration with Script Property `INTAL_BACKOFFICE_ACCESS_PERMISSION_MIGRATED_V1`. It inserts only missing ADMIN/SUPERVISOR grants, preserves all other permission assignments/revocations, and is invoked before Gateway role permissions are resolved. The existing daily-permission migration is also invoked in the Gateway role-read path.

Added CI assertions that every protected manifest permission is assignable to at least one role and that the back-office permission is restricted to ADMIN/SUPERVISOR with a one-time migration.

CI on commit `23372fc2b0b5a48778daf77cd29c04ce562c79a5`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

This is a source-level root-cause correction. It does not yet prove the deployed production permission sheet has migrated or that browser navigation works at runtime. No production deployment or canonical dataset mutation was performed.

### Centralized page activation and permission-aware route loading — 2026-12-29

A navigation inventory confirmed all 14 desktop menu targets resolve to existing DOM elements. The remaining reliability gap was that page data loading was scattered across inline click handlers and the initial dashboard bootstrap. Several routes could reveal a page without deterministically invoking that page's data loader; mobile and desktop behavior also depended on duplicated inline handlers.

Implemented in `gas/index.html`:
- Added `loadBackOfficeRouteDataV1_` as the single route-to-loader map for Dashboard, GIS, Data Explorer, analytics, annual analytics, M-Paspor quota, Daily Input, registry, TV content, monitoring, Dataset Health, Backup & Recovery, and Audit.
- Route loaders run only after a Gateway session exists and the current principal has the required permission.
- Moved daily, annual analytics, TV content, health, backup, and audit loading out of duplicated inline click handlers into the central route loader.
- Added route-level permission checks before revealing a target page.
- Added bootstrap reauthorization for direct hash/deep links; users without the required permission are redirected to Dashboard.
- Hid Governance/Monitoring and Backup & Recovery navigation for roles without `audit.read`, matching their server RPC permissions.

Added source-level navigation contract assertions for all route loaders, pre-auth behavior, and deep-link authorization.

CI on commit `ecda2689b1b5251fc9c81b88148d57a043c67ddb`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

Scope note: this confirms DOM target presence and source-level routing/authorization contracts. It is not a live browser runtime test, Apps Script deployment test, or proof that every backing data service is healthy.

### Navigation-to-RPC integration audit — 2026-12-29

A further integration audit found two navigation edge cases after centralizing route loaders:
1. The Import Data page (`adminSection`) was a valid DOM target but was missing from the route permission/loader map. It could open without initializing the selected source mode and its navigation visibility was not explicitly tied to `dataset.import`.
2. A direct hash/deep link was initially activated before the Gateway permissions were hydrated. The authenticated bootstrap needed to invoke the selected route's loader after session permissions were available. Existing bootstrap prefetches also risked duplicate requests for routes already loaded by bootstrap.

Corrections:
- Added `adminSection` to the route permission map with `dataset.import` and initialized it using `setImportSourceMode`.
- Hide Import Data navigation when the current role lacks `dataset.import`.
- Invoke the route-specific loader after permissions are hydrated for deep-linked routes not already handled by the bootstrap prefetch.
- Avoid duplicate route-loader calls for Dashboard, Daily Input, Registry, TV Content, Dataset Health, and Audit, which already have explicit bootstrap loading.
- Added `gas/navigation-rpc-integration-contract.test.js`: every literal browser RPC call must exist in both the RPC manifest and static Gateway dispatcher; every route permission must correspond to a protected RPC permission.
- Extended full navigation contract to cover Import Data route initialization, permission gating, and authenticated deep-link loading.

CI on code/test head `2d0b96bdcc5716e44c70dbf58efef700d50fb923`:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

This remains source-level verification. It does not execute Google Apps Script against live Sheets/Drive, verify OAuth client configuration, or prove browser rendering in the deployed production app. No production deployment or canonical dataset write was performed.

### Browser JavaScript parse failure found by inline-script compiler — 2026-12-29

A new CI contract now extracts every inline script block from gas/index.html and parses it with Node's JavaScript compiler. This caught browser errors that the Apps Script backend validation did not detect.

Findings and corrections:
- logoutGatewayV1 used await while declared as a non-async function; changed it to async.
- submitIdentityInvitationV1 had a duplicated async keyword; removed the duplicate.
- The Daily Input source-review preview assigned a single-quoted HTML string across physical newlines, which is invalid JavaScript. Rebuilt the preview as explicit concatenated string segments while preserving the field mapping, issuance-product selector, warning list, and reconciliation hooks.
- Added gas/inline-browser-script-syntax-contract.test.js to npm test so all inline script blocks are syntax-compiled on every CI run.

CI on code head 04ce9f10f50ab9b8f80f6d5519c899c9ec4f0df3:
- RPC Security Contract: PASS, including inline browser script syntax compilation.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

This is a source parse check, not browser DOM/runtime execution. Personal Gmail runtime UAT remains blocked pending the isolated identity-storage provider described in IDENTITY-GATEWAY-PERSONAL-GMAIL-UAT-PLAN.md. No production deployment or canonical data mutation occurred.

### Invitation email compensation fail-closed hardening — 2026-12-29

Source audit found that the email-delivery failure path attempted to revoke the undelivered invitation, but a lock acquisition error, missing storage tab, ambiguous digest match, or sheet write error could escape before the code reported a clear compensation-required state. In that case an invitation whose token was never delivered could remain pending until expiry.

The failure path now:
- Acquires the Script Lock before inspecting the invitation row.
- Requires exactly one matching invitation digest.
- Refuses to mutate an already-redeemed invitation.
- Revokes an unredeemed invitation idempotently.
- Returns INVITATION_EMAIL_DELIVERY_COMPENSATION_REQUIRED if the compensation operation cannot be proven complete.
- Returns INVITATION_EMAIL_DELIVERY_FAILED only after revocation is confirmed.
- Releases the lock best-effort without masking the primary compensation outcome.

The invitation contract test now asserts these fail-closed conditions.

CI on implementation head 6c9598fc3d95eae2244112c0f208a4d37f7fa4b0:
- RPC Security Contract: PASS.
- Google Apps Script validation: PASS.
- Production deployment: SKIPPED (pull request).

This remains source-level verification. It does not establish live Gmail delivery, Apps Script LockService behavior, or isolated runtime UAT. Production remains unchanged.
