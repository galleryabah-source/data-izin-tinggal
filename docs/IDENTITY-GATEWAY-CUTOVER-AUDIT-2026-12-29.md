# Identity Gateway Cutover Audit — 2026-12-29

Status: SOURCE AUDIT COMPLETE; PRODUCTION CUTOVER BLOCKED.
Base reviewed: `050db8db9238ce0ad5eeb2383ed105f53bc925d3` (PR #455 head).
Scope: repository source and contract coverage only. No production Script Properties, OAuth console, deployed Apps Script runtime, or production user data were accessed or changed.

## Executive result

The current source is materially further along than the older PR description:
- Google Identity Services client initialization exists in `gas/index.html`.
- Browser session storage and the `callGatewayV1` transport exist.
- The main `call(fn,...args)` helper routes calls through the gateway when a session exists and permits only an explicit public RPC allowlist without a session.
- A static backend handler registry exists in `IdentityGatewayCore.gs`.
- The dispatcher resolves the session and authorizes the manifest permission in the same execution before setting the trusted RPC context.
- Direct calls to protected handlers fail closed when no trusted dispatcher context exists.

This is a meaningful implementation foundation, but it is not evidence of production readiness.

## Verified source inventory

At the reviewed commit:
- RPC manifest entries: 109.
- Static dispatcher handlers: 106.
- The three intentional non-handler entries are `doGet` (web entrypoint), `getWorkspaceIdentityUatProbeV1` (UAT-only), and `identityGatewayDispatchRpcV1` (dispatcher entrypoint itself).
- All other manifest entries have corresponding static registry handlers.
- Browser public direct-call transport is limited by `INTAL_GATEWAY_PUBLIC_RPC_V1`.
- Protected calls with a stored session use `identityGatewayDispatchRpcV1`.

## Blocking findings

### G1 — Per-RPC argument contracts are missing

The dispatcher validates that `args` is an array and caps its length at 12, but it does not validate argument count, position, type, object shape, string length, or allowed keys per RPC. Most static registry wrappers forward `arguments` to the target function using `.apply(null, arguments)`.

Required closure:
1. Add a reviewed immutable argument schema for every dispatchable RPC.
2. Validate exact or explicitly optional arity, primitive types, nested object keys, array lengths, and string/number bounds before invoking a handler.
3. Reject unknown object keys where a closed contract is intended.
4. Add negative tests for malformed arguments on read, write, import, recovery, and administration methods.
5. Do not use arbitrary property lookup, `eval`, or browser-provided handler references.

### G2 — Runtime cutover evidence is incomplete

Repository tests cannot prove the deployed Apps Script project has the correct OAuth audience, authorized origins, Script Properties, isolated UAT project, sheet schemas, and actual Gmail invitation delivery.

Required closure:
1. Verify `INTAL_GOOGLE_OAUTH_WEB_CLIENT_ID` in the intended Apps Script project without exposing secrets.
2. Verify OAuth authorized origins and production deployment origin.
3. Verify the production and UAT Apps Script project IDs are distinct and match the environment properties.
4. Verify UAT storage is a dedicated non-canonical spreadsheet and contains only synthetic fixture identities.
5. Run Gmail sign-in, invitation redemption, session expiry/revocation, role-change, and logout tests in the isolated UAT project.
6. Capture sanitized evidence. Never capture or log ID tokens, session tokens, invitation tokens, or personal data.

### G3 — Session lifecycle needs explicit operational verification

The implementation has an eight-hour absolute session expiry and server-side revocation. The reviewed source does not establish a verified idle-timeout policy.

Required closure:
- Decide and document absolute and idle timeout behavior.
- Confirm revocation is enforced on the next protected RPC.
- Confirm disabled users and changed permissions are re-evaluated on every protected RPC.
- Confirm browser reload, multi-tab, logout, expired session, and unavailable storage behavior.
- Confirm tokens never enter URLs, logs, audit details, or localStorage.

### G4 — Public endpoint boundary must remain explicit

Public TV methods and stateless payload validation are intentionally outside the private session requirement. They must remain read-only or stateless as declared. A public validator must never persist data or confer authorization to a later mutation.

Required closure:
- Maintain exact manifest-to-public-allowlist parity.
- Test every public TV endpoint for output minimization and absence of mutation.
- Test that validation endpoints cannot write, import, submit, or alter canonical datasets.

## Non-blocking hardening

- Confirm invitation lifetime and documented policy remain consistent (implementation constant currently defines 48 hours).
- Confirm invitation email delivery failure compensation and retry behavior in runtime, not only contract tests.
- Consider explicit session idle timeout and rate limiting for nonce, token exchange, invitation redemption, and sign-in failures.
- Confirm OAuth token verification dependency failure returns a safe error without leaking credential material.
- Keep audit correlation IDs for invitation creation, redemption, revocation, and session revocation, without recording secrets.

## Production invariants

- No change to canonical monthly dataset baselines.
- No automatic ADMIN assignment or self-registration.
- No trust in browser-supplied email, user ID, role, or permission arrays.
- No direct protected RPC access after cutover.
- Public TV remains read-only and separately allowlisted.
- UAT uses a separate Apps Script project and isolated synthetic storage.
- No production deployment until all blocking gates have evidence and an approved rollback target.

## Gate decision

Current decision: **HOLD — DO NOT DECLARE PERSONAL-GMAIL AUTHENTICATION PRODUCTION-READY.**

The next implementation slice should close G1 (per-RPC argument schemas and negative tests), while the environment owner prepares the isolated UAT prerequisites for G2 and G3. No production deployment or production data mutation is authorized by this audit.


---

## Addendum — 2026-12-29: RPC contract coverage and runtime boundary review

Reviewed branch: `audit/identity-gateway-cutover-gates-2026-12-29`
Reviewed head: `82198ff6cc58c3dc7cc94b3d2c2efa8831c0d0ce`

### G1 implementation update

- Added explicit argument validation for dashboard, GIS, drilldown, reporting, export, dataset integrity, period closing/reopening, passport governance, office reference, identity bootstrap, and public TV RPC groups.
- Argument validator now rejects any RPC that reaches its default branch without a registered contract (fail-closed).
- Added a manifest coverage test: all 107 dispatchable manifest RPC names must appear in the argument contract switch. The web entrypoint and dispatcher entrypoint are excluded; the UAT-only probe is explicitly contracted but not dispatchable.
- CI run #1344 for head `82198ff6cc58c3dc7cc94b3d2c2efa8831c0d0ce` passed the RPC manifest and guard contract job.

G1 status: **IMPLEMENTED; CI CONTRACT JOB PASS; CALLSITE/SEMANTIC REVIEW STILL OPEN.**
The coverage test proves presence of a contract case, not that every contract exactly matches all runtime callsites or backend semantics. Continue targeted callsite review before closing G1.

### Runtime boundary observations

- Dispatcher order is: static handler lookup, argument array/length bound, environment assertion, manifest authorization, argument contract validation, trusted context assignment, handler invocation.
- Browser protected calls use the gateway when a session token is present. Without a session, the browser helper permits only the explicit public RPC set.
- The public allowlist is checked against manifest access categories by the dispatch contract test.
- Session resolution enforces server-side revocation, absolute expiry, active-user status, and current role-permission lookup on each protected request.
- Source inspection confirms an eight-hour absolute session lifetime. An idle timeout is not implemented or evidenced in the reviewed source.
- The public TV methods still require endpoint-by-endpoint read-only/output-minimization tests. Manifest parity alone is not a mutation-safety proof.

### Remaining gates

- G2 remains blocked on sanitized OAuth configuration, production/UAT project separation, isolated UAT storage, and actual Gmail sign-in/invitation delivery evidence.
- G3 remains open for idle-timeout decision and UAT verification of expiry, revocation, disabled-user, role-change, reload, multi-tab, logout, and unavailable session storage.
- G4 remains open for endpoint-by-endpoint public no-mutation tests and output minimization.
- Production remains **HOLD**. No production Script Properties, deployment, canonical dataset, or production user data were changed by this source audit.


### Additional callsite and public-boundary hardening

- Added source-level regression assertions for all ten public TV adapter functions: they must not invoke spreadsheet mutation methods or known protected mutation RPCs.
- CI run #1345 passed after the public read-only boundary test was added.
- Callsite review found a concrete mismatch in the running-text create form: the browser sends `contentId: ''` for a new record, while the initial contract required a non-empty ID when the field was present. The contract now accepts an empty ID for create operations; the backend remains responsible for generating/validating the record identity. A regression case covers the exact browser payload.
- The running-text callsite fix is on the current audit branch and awaits its own CI run.

## 2026-12-29 follow-up — CI recovery and session lifecycle inspection

- CI run #1351 passed for commit `f349995716307d0aad4b84941b68933ecd9f94b0`.
- CI run #1352 passed for the current audit head `aa26db9bbb99b6afb40a6d699b8854600a853476`. The public read-only boundary test now uses explicit method-name checks rather than fragile regular expressions.
- The PR remains Draft. This CI result validates the configured RPC manifest/guard contract workflow only; it is not evidence of OAuth provider configuration, deployed Apps Script behavior, UAT acceptance, or production readiness.
- Session storage already declares `last_seen_at`, and session issuance plus invitation redemption initialize it to the issue timestamp.
- Runtime inspection confirms `identityGatewayResolveSessionV1_` currently checks revocation, absolute expiry, and active-user identity, but does not read or refresh `last_seen_at`. Therefore idle timeout is **not implemented**; the presence of the column must not be represented as an idle-timeout control.
- Do not add a naive `last_seen_at` write inside session resolution: session resolution is called from revocation while the script lock is held, and a nested lock/write path could create contention or deadlock. A safe implementation needs an explicit timeout policy, a throttled/serialized touch design, and tests for concurrent requests, expiry boundaries, and legacy blank timestamps.
- G3 remains open. A proposed idle policy and backward-compatibility treatment must be reviewed before implementation. No session schema or production setting was changed in this follow-up.
- No production deployment, production Script Properties change, or canonical dataset mutation was performed.

## 2026-12-29 follow-up — session permission re-evaluation regression

- Added a runtime contract test that changes the user's role and removes a permission in the backing fixture, then verifies that the next protected RPC is denied.
- The test subsequently grants that permission to the new role and verifies the next protected RPC is allowed, proving the resolver reads current server-side role/permission records rather than relying on stale session claims.
- CI run #1354 passed for the earlier intermediate test commit; CI run #1355 passed for commit `75a48db90606c8e54ac64a8837dbdfd6a3f1271d`.
- Updated the argument-contract registry header to accurately describe its full dispatchable-RPC coverage. The manifest coverage test currently requires an explicit case for each dispatchable RPC; unrecognized names fail closed.
- A static scan of literal RPC calls in `gas/index.html` found 12 distinct literal RPC names and no missing manifest or argument-contract entries. The two dynamically selected export names are the known residence and passport export RPCs and both have contracts. This is a bounded source scan, not exhaustive runtime callsite evidence.
- G4 still has a test-coverage gap: the manifest exposes `getPublicTvMpasporQuota` as public read-only, while the current public endpoint mutation assertion list covers ten other named TV adapters. The quota endpoint's implementation file and output minimization need separate inspection and explicit test coverage before G4 can close.
- G3 remains open because idle timeout is not implemented, and UAT lifecycle scenarios have not been executed. No idle-timeout policy, session schema change, production deployment, or production data mutation was made.

## 2026-12-29 follow-up — public M-Paspor quota boundary

- Inspected `gas/MpasporQuotaService.gs` and located `getPublicTvMpasporQuota()`, which reads the quota dashboard and verified office-reference rows, then returns explicit office and marker projections.
- Extended the public read-only source contract test to include this endpoint. It now asserts no known spreadsheet mutation methods, no protected mutation RPC calls, and no direct return of the internal dashboard object.
- CI run #1358 passed for commit `696d3d9fa3cf248b1b66720b4fb74e9df2001e3b`; the repository test suite completed successfully.
- The previously identified static test coverage gap for `getPublicTvMpasporQuota` is closed. G4 remains open for deployed/runtime evidence and deeper output-minimization verification; a source-level projection assertion is not a substitute for runtime inspection of actual returned data.
- No production deployment, production configuration change, or canonical dataset mutation was performed.

## 2026-12-29 follow-up — public response minimization and CI correction

- Public M-Paspor quota marker projection no longer returns internal `office_key` or `source_url`; the public map projection retains only the office name, public address, validated coordinates, quota index, and aggregate metric fields.
- Updated the existing exact-field projection test to match the reduced public contract. CI #1360 and #1361 exposed that stale expected-field list; the test expectation was corrected rather than reverting the minimization.
- Added `public-tv-output-minimization-contract.test.js` and included it in `npm test`. It injects identity, session, permission, raw-row, and token fields into dashboard/map inputs and verifies the public sanitizers strip those fields from their outputs.
- CI run #1363 passed for commit `b367c9a090fad3b2fc40fbecbe59f1cfc2cdb329`, including the repository test suite and new minimization contract.
- This remains source/test evidence. It does not prove the deployed Apps Script project has the same code or that all public analytical endpoints have undergone live response inspection.
- No production deployment, production Script Properties change, or canonical dataset mutation was performed.

## 2026-12-29 follow-up — session idle timeout implementation

- Implemented a 30-minute idle session expiry in addition to the existing 8-hour absolute session lifetime.
- Added a 5-minute activity-touch interval to reduce spreadsheet writes. Successful session resolution updates only `last_seen_at` when the interval has elapsed.
- The resolver does not acquire ScriptLock for the activity touch. This is deliberate because session resolution is also called from revocation paths that already hold ScriptLock; reacquiring it would risk lock contention/deadlock. The touch writes only column 8 and does not alter the revocation column.
- Existing session rows with an empty `last_seen_at` use `issued_at` as the compatibility fallback. Invalid timestamps and activity timestamps more than 60 seconds in the future fail closed with `SESSION_ACTIVITY_INVALID`.
- Added runtime contract coverage for the 30-minute idle threshold and activity refresh after the 5-minute touch interval.
- CI #1365 passed for implementation commit `0290b22d3448d4ee54c6a9b63f0c945d020e8bb9`. CI #1367 passed for the combined runtime test correction commit `0dd58d88f329b29e8759b813c65b99c4bab5097b`.
- CI #1366 failed because the test attempted to access a top-level `const` through the VM context object. The test was corrected to read the lexical binding with `vm.runInContext`; no production code rollback was needed.
- G3 is improved but not closed: browser idle/expiry behavior, multi-tab logout, storage-unavailable handling, and deployed UAT evidence remain unverified.
- No production deployment, Script Properties change, or canonical dataset mutation was performed.

## 2026-12-29 follow-up — browser session termination synchronization

- Browser session storage remains tab-scoped; the opaque session token is not moved to localStorage or cookies.
- Added a token-free `BroadcastChannel` event named `intal-gateway-session-events-v1`. Logout broadcasts only `{type:'session-ended', reason}`; it never transmits a credential.
- Other active tabs listen for that event, clear their own tab-scoped session entry, and reload into the authentication gate.
- Centralized terminal session error recognition for protected RPC failures. Invalid, revoked, absolute-expired, idle-expired, inactive-user, and invalid-activity sessions clear the local token and notify other tabs.
- Added static browser-shell contract assertions for the token-free channel, cross-tab clearing, terminal error handling, and logout behavior.
- CI #1374 passed for commit `0978c5ec40042eff29e763fbde66d0173fed4b74`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52518225271
- CI #1368 passed for the preceding documentation state; CI #1374 is the exact latest code-and-test commit verification.
- Browser automation/UAT evidence is still outstanding. BroadcastChannel support is opportunistic; server-side session revocation remains authoritative when the channel is unavailable or another tab is suspended.
- No production deployment, Script Properties change, or canonical dataset mutation was performed.

## 2026-12-29 follow-up — monotonic session activity touch

- Existing policy confirmed in backend: 30-minute idle TTL, 8-hour absolute TTL, and a 5-minute activity-touch interval.
- Audit found that two concurrent requests could both read an old `last_seen_at` and the later sheet write could regress the timestamp.
- Activity refresh now acquires ScriptLock and re-reads the session row while locked before writing. It rechecks revocation, absolute expiry, timestamp validity, and idle expiry against the latest persisted state.
- Administrative revalidation paths already holding ScriptLock explicitly skip nested activity touching to avoid lock re-entry.
- Runtime contract test simulates a concurrent refresh between the initial read and lock acquisition; it asserts that the newer timestamp is preserved, normal touch still works, and locked internal revalidation does not acquire a nested lock.
- This is a code-level concurrency regression test, not a substitute for Apps Script live concurrency/load verification.
- No session schema change, token format change, production configuration change, or canonical dataset mutation.

## 2026-12-29 follow-up — public analytics/GIS projections and session touch concurrency

### Session lifecycle G3
- Kept the existing 30-minute idle TTL, 8-hour absolute TTL, and 5-minute activity-touch interval unchanged.
- Serialized activity writes with ScriptLock and re-read the session row under lock before updating `last_seen_at`.
- Rechecked revocation, absolute expiry, activity timestamp validity, and idle expiry using the latest persisted row.
- Administrative revalidation already inside ScriptLock uses an explicit no-touch option to avoid nested lock acquisition.
- Runtime tests simulate a newer concurrent activity timestamp, a revocation during lock wait, and idle expiry during lock wait. They also verify normal touch and no nested lock acquisition.
- CI #1383 passed for `d5ca2f582b9938accfa3c98363f292816206acc7`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52519892505

### Public response projection G4
- Added executable projection tests for `getPublicTvAnalyticalRunningTexts`, `getPublicTvPassportYoYContext`, `getPublicTvPassportServiceYoYContext`, `getPublicTvPassportOfficeYoYContext`, and `getPublicTvServicePoints`.
- Tests inject synthetic private fields (email, user ID, role, session token, raw row, permissions, password hash) into upstream fixtures and assert that each public endpoint emits only its explicit presentation fields.
- GIS service point response is constrained to the documented public reference fields; coordinates pending verification remain represented as null and are not fabricated.
- The new test is part of the repository `npm test` chain.
- CI #1385 passed for `1ebcf5f5ff173624fe4e5d91fdd6e7b25f913941`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52519982676

### Remaining evidence
- These are executable source/runtime-in-VM contracts, not live Apps Script production or browser automation evidence.
- Real Apps Script concurrent execution behavior, Gmail/OAuth configuration, UAT/production separation, and end-to-end public endpoint responses still require authorized runtime verification.
- No production deployment, Script Properties change, or canonical monthly dataset mutation.

### Public GIS reference integrity
- Extended the public response projection contract to require unique service-point IDs, paired latitude/longitude values, geographic coordinate bounds, HTTPS map links, nonnegative numeric capacity, and nonnegative integer booth counts.
- Points marked `PENDING_COORDINATE` must have null coordinates; the public layer does not invent GIS positions.
- CI #1388 passed for `e46ec65deee1a97866ee58a464ae42b3f0974b4c`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52520236240

## 2026-12-29 follow-up — Workspace UAT probe environment binding

- Audit found that `WorkspaceIdentityUat.gs` selected its fixture spreadsheet through a second property (`INTAL_WORKSPACE_UAT_SPREADSHEET_ID`) instead of the Identity Gateway's trusted project-bound storage context.
- The public Apps Script probe now checks `identityGatewayStorageContextV1_()` first and rejects any environment other than UAT before resolving the Workspace principal or opening a spreadsheet.
- The probe's spreadsheet resolver now returns only the UAT spreadsheet selected by the trusted Identity Gateway storage context. The divergent legacy property is no longer used.
- Updated the RPC security contract, test-shim contract, and runtime probe fixture to require the single trusted UAT storage selector.
- Runtime contract verifies production invocation is rejected before principal lookup and before any spreadsheet open. UAT fixture tests continue to verify domain policy, active principal, dedicated permission, sanitized response, and read-only behavior.
- CI #1397 passed for `039d9ad51e9aca1892e29293fa6689737f84d8ae`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52521055288
- This is source/VM contract evidence only. It does not prove actual Apps Script deployment IDs, Script Properties, Workspace domain policy, or live UAT fixture permissions are configured correctly. Those still require sanitized runtime evidence from the authorized UAT project.

## 2026-12-29 follow-up — Invitation abuse bound and OAuth surface review

### Invitation creation rate limit

- Added a per-administrator limit of **5 invitation creation attempts per rolling 15-minute window**.
- The limit counts persisted invitation rows (including redeemed and revoked invitations) by the revalidated administrator ID and creation timestamp.
- Enforcement occurs inside the existing ScriptLock-protected check-and-append section, before the invitation row is persisted or an email is sent. Concurrent invitation calls therefore cannot bypass the count by racing.
- The limit uses the invitation ledger as its source of truth rather than CacheService, so cache eviction cannot reset the counter.
- Rejection code: `INVITATION_RATE_LIMITED`.
- Session/invitation contract tests assert the limit, administrator scoping, persisted timestamp basis, and pre-persistence enforcement.

CI #1399 passed for code/test head `71fe97c2a5f283093a4c0b2ca50945ea705114b3`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52521585735

### OAuth and web-app surface review

- `gas/appsscript.json` currently declares `webapp.executeAs=USER_DEPLOYING` and `webapp.access=ANYONE_ANONYMOUS`. This is an intentionally public web-app entry point for the sign-in shell; it means application-level authorization and the central RPC dispatcher remain mandatory. It is not evidence that anonymous access is safe by itself.
- The manifest has no explicit `oauthScopes` list. Apps Script therefore manages scopes from code usage; exact effective scopes and consent-screen state cannot be certified from this source file alone.
- The browser requests only the public OAuth Web Client ID and initializes Google Identity Services with the one-time server nonce. The session credential is kept in tab-scoped `sessionStorage`; no use of `localStorage` was found in the reviewed Gateway session functions.
- The server validates token audience against the Script Property client ID and checks issuer, expiry, issued-at, verified email, subject, and nonce. Tokeninfo transport failures and invalid claims return bounded error codes; the ID token, nonce, and session credential are not intentionally logged.
- This source review cannot verify the live OAuth client type, authorized JavaScript origins, redirect URI configuration, consent-screen publication/testing mode, Apps Script deployment access settings, effective OAuth scopes, or actual Google Workspace/Gmail account behavior. Those remain UAT evidence requirements.
- The current anonymous public deployment also makes public nonce issuance externally callable. Apps Script RPC does not provide a trustworthy caller IP to this handler, so this change does not claim per-IP throttling for nonce issuance or token verification. Do not mistake the administrator invitation limit for a general authentication endpoint rate limit. Before public cutover, evaluate an upstream abuse-control layer or another server-verifiable request identity mechanism without trusting a browser-supplied IP/header.

### Current boundary

No OAuth client properties, Apps Script deployment settings, production Script Properties, production deployment, or canonical business datasets were changed. Production cutover remains HOLD pending live UAT evidence and a reviewed abuse-control decision for anonymous sign-in endpoints.
### Tokeninfo failure normalization

- The server now wraps both `UrlFetchApp.fetch()` and HTTP response access in the same bounded transport-error boundary.
- A transport failure or response accessor exception returns only `GOOGLE_ID_TOKEN_VERIFICATION_UNAVAILABLE`; upstream exception details are not propagated to the browser.
- Non-200 responses return only `GOOGLE_ID_TOKEN_INVALID`.
- A malformed or non-object JSON response returns only `GOOGLE_ID_TOKEN_CLAIMS_INVALID`.
- Added tests for transport exception, response accessor exception, malformed JSON, and preservation of the nonce after a transient verification transport failure.
- CI #1403 passed for exact code/test head `b060ba28e28ff333d5cf152aeab72baeb9ba49bb`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52521887057

No OAuth settings, Script Properties, deployment settings, or production data were changed.
### Browser credential handling contract

- Added a source contract over the Gateway browser block in `gas/index.html`.
- It verifies that the session credential is read/written/cleared only through tab-scoped `sessionStorage`, not persistent `localStorage`.
- It verifies that the Google ID token, invitation token, and nonce are passed to the invitation redemption RPC, that the returned session is stored only after successful redemption, and that the nonce is cleared after success.
- It also verifies the cross-tab BroadcastChannel carries only a termination signal, not credentials; the reviewed block does not log authentication material or place credentials in navigation URLs.
- CI #1406 passed for exact head `7b4218e2c0786fe8887d05236a5048fdaea40b3a`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52522064680

This remains a source-level browser contract. It does not replace browser runtime testing against the deployed Apps Script UAT project.
### Anonymous nonce endpoint hardened with invitation-bound issuance

- `beginGoogleIdentitySignInV1` now requires the invitation token as its only argument; an empty or malformed token is rejected by the RPC argument contract.
- Before issuing a nonce, the server hashes the supplied token and performs a read-only lookup against the configured identity invitation ledger. It requires exactly one matching invitation that is neither redeemed nor revoked and has not expired.
- The lookup calls `identityGatewayEnsureStorageV1_(false)`: public sign-in cannot create or migrate identity sheets as a side effect.
- The nonce cache now uses one slot per invitation digest and stores only the nonce digest. A new nonce replaces the prior nonce for that invitation instead of creating another cache entry, bounding cache growth even if a valid invitation token is repeatedly used. During Google ID-token verification, the server recomputes the invitation digest and consumes the nonce only when the current nonce digest matches. A replaced nonce cannot consume the current slot; replay and expiry remain rejected.
- The browser no longer requests a nonce at page load when no invitation token is present. It requests one only after a token is entered, and it passes the same token again during redemption.
- When the invitation input changes, the browser clears any prior nonce and rendered Google button before requesting a replacement, preventing a stale sign-in control from racing the new invitation validation.
- Added behavioral coverage for valid invitation binding, invalid/expired/redeemed/revoked/duplicate invitations, mismatch non-consumption, and one-time consumption; added browser and RPC argument contracts for the new flow.
- CI #1420 passed for exact code/test head `0d938e35350802cfcdc22ef96b780f50dd27d367`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52523391976

### Anti-abuse boundary after this change

- The nonce endpoint is no longer an unrestricted anonymous nonce mint: possession of a high-entropy, still-pending invitation token is required before nonce creation. This materially narrows unauthenticated cache-pollution exposure to holders of a valid invitation.
- Apps Script still does not expose a trustworthy caller IP to this RPC handler. No per-IP limit is claimed. If the threat model requires protection against distributed abuse or a leaked invitation token, use a verified upstream gateway / challenge layer; do not trust a browser-supplied IP header.
- The public OAuth client-config endpoint remains read-only and returns only the public Web Client ID/configuration state.

No production deployment, OAuth Script Properties, deployment access settings, or canonical business datasets were changed. Live UAT remains required to prove the end-to-end Google sign-in and invitation flow.
### UAT identity storage read-only validation contract

- Extended `gas/identity-gateway-storage-isolation-contract.test.js` to execute `identityGatewayEnsureStorageV1_(false)` against synthetic UAT storage fixtures.
- The test proves that a missing identity invitation sheet fails closed with `IDENTITY_STORAGE_NOT_INITIALIZED:IDENTITY_INVITATIONS` and does not call `insertSheet`.
- A fully prepared UAT identity fixture passes schema validation without any sheet creation.
- CI #1429 passed for exact test commit `85dd600e1f56a3473bbf76971cf7842b5654c33f`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52873317387
- This is still a VM/source contract, not a live Apps Script UAT project execution. Real project IDs, Script Properties, UAT spreadsheet access, OAuth origins, and actual sign-in remain runtime evidence requirements.
### Exact UAT RPC surface pinned

- Extended the storage-isolation contract to pin the exact `IDENTITY_UAT_RPC_ALLOWLIST_V1_` sequence: `adminCreateInvitationV1`, `identityGatewayLogoutV1`, `getGoogleIdentityClientConfigV1`, `beginGoogleIdentitySignInV1`, `redeemGoogleInvitationV1`, and `listAuditEventsAdmin`.
- This prevents a future change from silently widening the identity-only UAT project to business data RPCs without an explicit test update and review.
- CI #1431 passed for exact test commit `3964a82ccab7842ba0688f1103ab99039ff001bc`: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/52873422314
- UAT invitation creation uses the real Apps Script email service if executed in a live UAT project. Runtime UAT must therefore use controlled test recipient mailboxes only; source contracts do not prove actual delivery.

### Daily Input RPC semantic validation hardening

- Tightened the shared Daily Input payload contract so `operationalDate` must be a real ISO calendar date (`YYYY-MM-DD`), not merely a ten-character string. Impossible dates such as `2026-02-30` and malformed dates are rejected before dispatch.
- Numeric-string measure values must now be decimal digits and convert to a JavaScript safe integer. This prevents values above `Number.MAX_SAFE_INTEGER` from crossing the RPC boundary as apparently valid measures.
- Added positive and negative cases for leap-day validity, impossible dates, malformed dates, the maximum safe integer, and values beyond the safe-integer boundary.
- Exact RPC contract parity is also enforced in tests: no missing, extra, or duplicate contract entries, and unknown RPC names must fail closed.
- Latest source/test changes are on branch `audit/identity-gateway-cutover-gates-2026-12-29`. CI status for the newest commits has not yet been returned by GitHub Actions; these changes are not reported as CI-verified until a run for the exact head SHA completes.
- These are argument-boundary controls only. They do not replace business validation in the Daily Input service or prove live Apps Script runtime behavior.


## 2026-12-31 follow-up — audit filter calendar-date validation

- Continued semantic review of the RPC argument contracts and found that `listAuditEventsAdmin` accepted `from`/`to` values matching the `YYYY-MM-DD` shape without confirming that the date exists on the calendar.
- Reused the strict UTC round-trip calendar-date validator for both audit date filters. Invalid dates such as `2026-02-30` and invalid months such as `2026-13-01` now fail at the dispatcher boundary; valid leap day `2024-02-29` is accepted.
- Added positive and negative regression cases to `identity-gateway-argument-contract.test.js`.
- Code commit: `f0d0f7e25c75e17fd6a9c055e9a9484e80cb858f`; test commit/head: `baebc9c0263af833d11b458d3ce9346714c6dc9a`.
- Workflow status for the exact latest head had not been returned at the time of this addendum. Do not infer CI success from earlier runs.
- This is argument-boundary hardening only; it does not replace handler-level authorization or audit query semantics. No production configuration, deployment, or canonical dataset was changed.


## 2026-12-31 follow-up — malformed delimited import rejection

- Source review of `ImportService.gs` found that `parseDelimitedLine_` toggled quoted-field state but did not reject a line ending while still inside a quoted field. A malformed input could therefore be normalized into a seemingly valid row when its resulting column count happened to match the detected schema.
- The parser now fails closed with `IMPORT_DELIMITED_QUOTE_UNCLOSED` when a quoted field is not closed.
- Added a focused parser contract test for ordinary quoted delimiters, escaped double quotes, and unterminated quoted fields; wired it into the repository `npm test` script.
- Implementation commit: `e2bfcb3419a13818df7f4e341ecfa9b886f6da2a`; test commit: `63d3f79db66801a34a60b060cf92a0a9b669c46b`; package test registration: `74ebc1c14f15bb983f8908271ce0a141ba6e9972`.
- The parser check is a source-level import-integrity control. It does not replace row-schema validation, duplicate detection, transaction rollback, or authorization.
- Latest workflow status must be checked against the final branch head before claiming CI success. No production deployment or canonical dataset mutation was performed.


## 2026-12-31 follow-up — Kanwil source-evidence RPC contract alignment

- Cross-layer review compared the Kanwil browser parsers (`KanwilPermitContract.js` and `KanwilXlsxAdapter.js`), the `saveKanwilImportBatch` RPC argument contract, and `saveKanwilImportBatch` server persistence.
- Found a concrete contract mismatch: the RPC allowlist accepted stale `sourceRowManifestSha256`/`rows` evidence fields, while the active CSV/XLSX parsers and persistence path use `sourceRowNumbers` (and XLSX additionally supplies `measurement`, `sheetName`, and `headerRowNumber`). Because the dispatcher rejects unknown object keys, valid tabular import payloads could fail before reaching the persistence handler.
- Updated the RPC contract to accept the actual parser evidence shape and validate evidence version, exact source/parsed row counts, source row number array length, positive integer row identities, and row-by-row alignment with submitted records. XLSX metadata fields are validated when supplied. Tabular CSV/EXCEL imports now require evidence at the dispatcher boundary; screenshot/camera flows may omit tabular evidence.
- Added positive and negative regression cases to `gas/identity-gateway-argument-contract.test.js`, covering CSV, XLSX, screenshot, row-number mismatch, count mismatch, and the obsolete evidence shape.
- Implementation commit: `20839a6bf83dad0af8f0973face646448c1ee27a`; regression test commit: `af3ad74e34d327aac601de99d3103f4d0923b502`.
- This is source-level contract alignment only. The repository workflow has not yet returned a run for the latest head; no live Kanwil import, staging spreadsheet, Drive archive, canonical dataset, or production deployment was changed.


## 2026-12-31 follow-up — Kanwil rollback verification and recovery visibility

- Reviewed append-only rollback behavior for manual intake, file import, batch reconciliation, review, revision, cancellation, and commit transactions.
- Found that `kanwilRollbackV1_` previously deleted rows beyond per-sheet checkpoints without verifying the restored row count. Several callers swallowed rollback exceptions. In the file-import path, Drive trash cleanup failures were also swallowed, potentially leaving an orphaned source file while the caller received only a generic write failure.
- Hardened the shared rollback helper: it now validates checkpoints, attempts rollback for every participating sheet, verifies each final row count, aggregates failures, and throws `KANWIL_ROLLBACK_INCOMPLETE` when restoration cannot be confirmed.
- Hardened the file-import failure path: it now confirms Drive trash state, reports unresolved spreadsheet/Drive cleanup as `KANWIL_IMPORT_RECOVERY_REQUIRED`, and distinguishes verified rollback (`KANWIL_IMPORT_WRITE_FAILED_ROLLED_BACK`) from incomplete recovery.
- Added `gas/kanwil-rollback-verification-contract.test.js` and registered it first in `npm test`. The test exercises successful multi-sheet rollback, continued rollback after one sheet fails, and import recovery error signaling.
- Implementation commit: `5e691eda57541b22c0262f7677eba0c77622165b`; regression test: `e4c568fa390632760a75c4285ec6936e7ec2f99e`; test registration: `ea8bab8e38355f8c3a84aa355e8206643519132b`.
- Source-level limitation: this helper still relies on append-only writes and last-row checkpoints under the Apps Script lock. It is not a database transaction, and live fault-injection tests against the actual Kanwil staging spreadsheet and Drive folder remain outstanding. No UAT or production storage was modified.


## Kanwil transaction recovery hardening — 2026-12-31

The Kanwil staging transaction paths now surface rollback and row-restoration failures instead of suppressing them. The shared recovery error formatter preserves the initiating failure and appends every observed recovery failure.

Covered write paths:
- Manual application intake
- Batch reconciliation
- Owner cancellation of incomplete entries
- Application revision
- Review / approval / rejection (including committed-record row restoration)
- Final commit

A successful append rollback is reported distinctly as `*_WRITE_FAILED_ROLLED_BACK`; an unconfirmed rollback or cell restoration is reported as `*_RECOVERY_REQUIRED` with recovery details. The helper continues attempting rollback across all checkpointed sheets and verifies each resulting row count.

Regression coverage is registered in `npm test` via `gas/kanwil-transaction-recovery-contract.test.js`. This is a source-contract test; it does not establish Apps Script runtime atomicity or Drive/Sheets fault-injection behavior.

## Remaining Kanwil runtime gates

- Execute controlled staging fault-injection for each transaction path, including failures during row restoration.
- Verify concurrent retries and duplicate-key conflicts under Apps Script ScriptLock.
- Verify Drive archive cleanup and sheet rollback together under injected failures.
- Confirm latest-head CI and inspect its job results before treating source changes as validated.
- Production cutover remains HOLD; no canonical monthly dataset or production Script Properties were changed by this work.


## Kanwil import idempotent retry integrity — 2026-12-31

A retry that matches an existing source-file SHA-256 and parser version no longer returns idempotent success solely because a file metadata row exists. Before returning success, the handler now checks:
- unique parent batch and matching configured scope/source channel;
- persisted file storage status, server-verified hash, and Drive file identity;
- persisted file row counts and parsed-record count against the retry request;
- source-row evidence manifest hash and source-data row count;
- staging row count, batch linkage, and ordered source-row numbers;
- live Drive archive existence, non-trashed state, byte length, and SHA-256 readback.

If any check fails, the retry fails closed with a specific integrity error instead of masking partial or damaged persisted state as an idempotent success. The new source-contract regression test is registered in `npm test`.

This remains source-level protection. Runtime tests must still exercise concurrent duplicate retries, deleted/trashed archive recovery, and partial staging corruption against a controlled Apps Script staging environment. No production storage or canonical dataset was modified.

## 2026-12-31 follow-up — cross-batch orphan identity checks

- Extended Kanwil recovery inspection to flag lifecycle events whose batch_id differs from the batch owning their referenced staging row.
- Extended recovery inspection to flag final records whose batch_id differs from the batch owning their referenced staging row.
- Both conditions are P0 findings and require owner-reviewed reconciliation; the inspection remains read-only and does not relink or rewrite evidence.
- Added source-contract assertions for both cross-batch identity guards.
- CI evidence must be evaluated against the exact resulting branch head. Apps Script live Drive/Sheets fault-injection remains outstanding; production cutover remains HOLD.

## 2026-12-31 follow-up — snapshot-bound recovery approval

- Recovery inspection now emits a deterministic SHA-256 snapshot over batch identity, findings, and severity summary.
- Back-office users can record a recovery-plan request tied to that snapshot and a correlation ID.
- Only an explicitly configured owner may approve the request. Approval re-runs inspection and fails closed if the snapshot changed, the request is missing/ambiguous, or approval already exists.
- Approval is an audit-only authorization record. It does not execute repairs, relink evidence, delete archives, or write canonical records. A separately reviewed repair executor and Apps Script fault-injection verification remain outstanding.
- Owner approval re-runs the live inspection while holding the same Apps Script lock used to append the approval audit row, closing the inspection-to-approval race for cooperating writers.

- Follow-up audit found that cross-batch checks must resolve `staging_id` globally, not only within the inspected batch. Recovery inspection now detects event, audit, and final-record links that point to a staging row in another batch, plus ambiguous duplicate staging identities. These remain read-only P0 findings.

- Manual Kanwil intake now rejects duplicate persisted `submissionId` values instead of accepting the first matching row. The check runs while holding ScriptLock and retains the canonical normalized application-number duplicate check shared with file-import intake. Added regression contract assertions for duplicate submission identity and lock coverage.

- Extended application-number uniqueness checks across both manual and file-import intake against committed final records, in addition to active staging rows. File imports mark a collision as `DUPLICATE_APPLICATION_NUMBER_FINAL_RECORD`; manual intake fails closed with `KANWIL_DUPLICATE_APPLICATION_NUMBER`. All checks execute while holding the shared ScriptLock. Regression contract asserts both paths.

- Lifecycle concurrency audit: revision, review, and commit handlers are all serialized with `ScriptLock`; revision uses an expected-revision precondition and binds committed corrections to the current final-record revision/hash; review revalidates the staged payload hash and final application-number uniqueness; commit requires current approval evidence (revision + payload hash) and rejects an existing final record for the same staging identity. Contract assertions now scope checks to each handler and cover event-sequence and terminal audit-correlation verification. These are source-contract checks, not a substitute for Apps Script runtime fault-injection or live concurrency tests.

- Recovery inspection now checks global uniqueness/completeness of final `record_id`, lifecycle `event_id`, and `audit_id` identities, and flags invalid or duplicate event sequence numbers within each staging stream as read-only P0 findings. This supplements existing cross-batch staging-link, committed-record cardinality, and archive verification checks. No automatic repair or canonical mutation was introduced.

- Final-record reconciliation now compares the committed record's `current_revision` and `current_payload_sha256` with the approved staging row, reparses and canonicalizes `current_payload_json`, recomputes its SHA-256, and verifies the persisted application number against the canonical payload. Recovery inspection reports P0 findings for revision/hash drift, invalid final payload, payload-hash mismatch, and application-number mismatch. Added source-contract assertions for each guard; runtime validation remains outstanding.

- Revision-chain audit now validates every append-only revision row's identity/correlation, prior/result payload hashes, canonical prior/result payload snapshots, continuity between each prior hash and the preceding result hash, and the final chain hash against current staging. Committed lifecycle inspection additionally requires exactly one preceding approval event matching the terminal commit's revision and payload hash (with the expected approval event type). Added regression source-contract assertions. These checks remain read-only and do not reconstruct or mutate revision/audit history.

- Actor/audit separation-of-duties audit: recovery inspection pairs every lifecycle event with exactly one audit row by staging ID, record ID, correlation ID, and action; compares actor and reason; flags missing event actor/reason/correlation; detects original-submitter self-approval and revision-author self-approval; and validates owner-override actors against configured owner identities. These checks are read-only. They do not expose or modify owner configuration. Runtime validation of the deployed Apps Script project remains required.

- Scope-isolation hardening: introduced a shared staging-to-batch scope assertion and applied it to owner UAT deletion, owner cancellation, revision, review, and duplicate-resolution mutation endpoints. Each operation now resolves the staging row's batch against the configured `KANWIL_SCOPE_ID` before proceeding; missing, duplicate, or mismatched batch identity fails closed. Regression assertions isolate each endpoint body to prevent false positives from a guard elsewhere in the file.

- Identity Gateway RPC inventory follow-up: classified `requestKanwilRecoveryPlanApproval` and `approveKanwilRecoveryPlan` as protected `backoffice.access` RPCs, registered both in the static server dispatcher, and added strict argument contracts (including 64-character SHA-256 validation for approval snapshot hashes). Added argument-contract regression cases. This closes the unclassified recovery-approval endpoint gap; it does not imply runtime or deployment validation.
- Recovery approval separation-of-duties hardening: a batch/snapshot may have only one pending recovery-plan request; owner approval now resolves the requester from the canonical audit `actor_id` field and fails closed if that identity is missing or matches the approving owner. This prevents self-approval and duplicate pending requests. Added source-contract assertions. The approval remains evidence-only (`repairExecuted:false`, `mutationsApplied:false`); no recovery mutation is triggered by approval.
- Sensitive read hardening: `getKanwilWorkspaceDataV1` now rechecks every final record's `kanwil_scope_id` against the validated read-store scope before parsing or returning payload data, in addition to the storage-wide scope readiness check. Workspace pagination now rejects non-safe, non-integer, out-of-range page/limit values and unsafe offsets instead of silently coercing them. Added source-contract assertions for the per-record scope guard and pagination bounds. `listKanwilApplications` remains scoped through parent batch IDs and scoped file metadata; raw search terms and personal values are not written into sensitive-read audit details.
- CI-driven correction: the first repository-wide CI run exposed that final-record revision/hash and payload checks existed only in the committed-history verifier, while the recovery-inspection source contract expected them inside the recovery inspection builder. Moved/duplicated the read-only checks into `kanwilBuildRecoveryInspectionV1_` and added recovery-time approval-event binding: exactly one preceding approval must match terminal commit type, revision, payload hash, and event sequence. No record mutation or repair was added.
- Staging list read-path hardening: `listKanwilApplications` now revalidates each returned staging row against the configured scope-to-parent-batch relationship and rejects non-safe, non-integer, or out-of-range `limit` values (1–200) instead of silently coercing them. Source-contract assertions cover both protections. The Drive URL remains a reference to a Drive file created under the configured archive folder; this audit does not change Drive sharing or expose any new public permission.
- Drive archive security hardening: idempotent source-file retries now reuse the same runtime archive verifier used by reconciliation/recovery. The verifier rejects trashed or misplaced archives, size/SHA-256 drift, and public `ANYONE` / `ANYONE_WITH_LINK` sharing. This is a fail-closed guard; it does not change existing sharing permissions or attempt automatic remediation. Existing folder/domain-internal access behavior is left unchanged. Source-contract assertions and runtime helper fixtures cover private-archive acceptance plus `ANYONE` / `ANYONE_WITH_LINK` rejection, and verify retry reuse of the same verifier.
- RPC policy parity hardening: the RPC security contract now compares the static Identity Gateway dispatcher handler set against all dispatchable manifest entries, and compares the frontend unauthenticated RPC allowlist against the manifest's `public_onboarding`, `stateless_validation`, and `public_read_only` entries. This detects missing handlers, stale handler registrations, and client/server public-policy drift. The explicit exclusions are gateway dispatch itself, the web entrypoint, and the independently protected Workspace UAT probe. Exact-head repository test suite passed after the new parity assertions.
- Session timeline hardening: session resolution and locked activity refresh now share a chronology validator. It rejects materially future-issued sessions, expiry timestamps not later than issuance, last-activity timestamps earlier than issuance, and activity timestamps materially in the future. Runtime contract fixtures cover malformed chronology and retain the existing absolute-expiry, idle-expiry, revocation-race, and concurrent-touch checks. Exact-head repository test suite passed on commit `110e3735cbb113ab54cadf4a3374a622371d0c94` (RPC Security Contract run #1569).
- Live permission and role revalidation: runtime session tests now prove that permission revocation, role changes, and account deactivation take effect for an already-issued session on its next protected RPC. The dispatcher reloads the active user record and role-permission mapping rather than trusting role/permission claims captured at session issuance. Exact-head repository test suite passed on commit `641324f498692b6e493e858afe0f00e647f8cf18` (RPC Security Contract run #1573).
- RPC context exceptional-path isolation: runtime tests now verify the trusted identity context is cleared when a dispatched handler throws, a pre-existing trusted context is restored after nested dispatch, and the logout RPC is rejected when invoked directly outside the gateway dispatcher. Exact-head repository test suite passed on commit `370dfe736e6e12792646aa86ec732eae3373ccc0` (RPC Security Contract run #1575).
- Open web-shell security review finding: `doGet` currently sets `HtmlService.XFrameOptionsMode.ALLOWALL`. This permits third-party framing and can expose authenticated users to clickjacking if an attacker can embed the app in a deceptive frame. It was not changed in this isolated audit because the repository does not yet document whether cross-origin embedding is a required deployment contract. Before production cutover, confirm the approved embedding origins and replace unrestricted framing with a documented allowlisted embedding design where the platform supports it, or use the default frame protection if embedding is not required. This finding remains OPEN; it is not covered by RPC manifest tests.
- Kanwil direct-RPC bypass finding and remediation: audit found that `KanwilEntry.html` called protected staging, review, commit, reconciliation, deletion, and workspace RPCs directly via `google.script.run`, bypassing the frontend Identity Gateway session transport. All Kanwil protected operations now use a single `kanwilRpcV1` wrapper that dispatches through `identityGatewayDispatchRpcV1` with the session token from the same-tab session store. Missing/terminal sessions return the user to the canonical login flow; successful login resumes `?view=kanwil`. Added an RPC security regression assertion requiring exactly one Apps Script transport in the Kanwil page and verifying it is the gateway dispatcher, plus a return-route assertion. This closes the frontend bypass path; server-side RPC authorization remains the enforcement boundary. Exact-head CI is pending for commit `ba9621084b42305ea081959a4b6abf5cf98fdb42`.
- Clickjacking / iframe policy hardening: `doGet` previously set `HtmlService.XFrameOptionsMode.ALLOWALL`, allowing arbitrary external origins to frame the authenticated INTAL shell. No approved external embedding requirement was evidenced in the audited branch. The web entrypoint now explicitly uses `XFrameOptionsMode.DEFAULT`, restoring the restrictive HtmlService frame policy. `rpc-security-contract.test.js` asserts the default policy and rejects `ALLOWALL`. This change does not replace server-side authorization; it reduces cross-origin UI framing exposure. Verify any intentional Google Sites or other embedding use case before production rollout.
- Public TV output minimization follow-up: added executable contract coverage for Passport YoY aggregate context, service-level YoY taxonomy guard, and per-office YoY output. The tests assert explicit response-key allowlists, exclude identity/raw-row fields, preserve `NOT_COMPARABLE` semantics where the 2025/2026 service taxonomies have no governed mapping, require an office scope, and fail closed for unknown offices. Exact-head RPC Security Contract run #1591 passed on commit `2bf4da3e6d3f3f026eb9fc38f44b1f8e56a6355a`.
- Invitation redemption compensation hardening: redemption previously performed rollback actions inside one `try`, so a failed invitation-marker reset could skip session deletion and user restoration. The compensation path now attempts invitation, session, and user rollback independently, records each failure, and verifies persisted state for all three resources before rethrowing the original error. It retains the generated user ID before the first write and tracks potentially partial user/session appends so an exception after a write cannot silently bypass cleanup. Any unverified rollback returns `INVITATION_REDEMPTION_COMPENSATION_REQUIRED` with recovery details. Added `identity-gateway-redemption-recovery-contract.test.js` and registered it in `npm test`. Exact-head CI is pending.
- Invitation lifecycle regression compatibility: updated the existing invitation contract to assert stable-ID/digest-based rollback targeting and persisted-state verification rather than assuming row indexes remain stable after partial writes. Exact-head RPC Security Contract run #1599 passed on commit `6c284d718b8f9df9b1e3fe11d938841eeee77fcc`.
- Account reactivation/session invalidation: when an inactive existing user is reactivated through invitation redemption, all previously active sessions for that stable `user_id` are revoked under the redemption ScriptLock before the user is restored to ACTIVE. The code verifies every revocation by digest and user ID. If later redemption work fails, prior revocation markers are restored independently and verified; an unverified restoration surfaces `INVITATION_REDEMPTION_COMPENSATION_REQUIRED`. Session logout/admin revocation and invitation revocation now read back persisted markers and fail closed if the exact digest row is missing, duplicated, or not updated. Added contract assertions for reactivation invalidation and revocation readback. Exact-head CI run #1604 passed on commit `76bcc26d005102e9349ae97e2df7dfe157a3a8e1`.
- Routine user provisioning privilege boundary: `adminCreateUser` previously accepted every key in `DEFAULT_ROLES`, including `ADMIN`, despite the Identity Gateway invitation flow intentionally reserving ADMIN creation for the editor-only bootstrap path. Routine provisioning now accepts only `SUPERVISOR`, `OPERATOR`, `VIEWER`, and `AUDITOR`; ADMIN cannot be granted through the normal user-creation RPC. Added a regression assertion that attempts to create an ADMIN through the routine path and confirms rejection before any user or audit mutation. Live role/permission revalidation and inactive-account invalidation are already covered by the session runtime contract; no additional account-deactivation endpoint was introduced.
- Editor-only ADMIN bootstrap concurrency hardening: `bootstrapAdmin_` previously checked whether `USERS` was empty and appended the first ADMIN without a lock, leaving a check-then-write race if two editor bootstrap executions overlapped. It now validates email/name, acquires ScriptLock, re-reads and checks the USERS data under lock, appends one ADMIN, reads the persisted row back, and confirms the exact generated user ID/email/ADMIN/ACTIVE state before returning success. Added source-contract assertions for lock serialization and persisted-row verification. Routine `adminCreateUser` remains unable to grant ADMIN; this bootstrap helper remains private and is not a `google.script.run` callable endpoint.
- User creation write/audit consistency: routine `adminCreateUser` now verifies the exact persisted USERS row (stable user ID, normalized email, allowlisted role, ACTIVE status) before writing the audit event. It supplies a unique audit event ID to `appendAudit_`, reads the audit row back, and only reports success when exactly one matching `USER_CREATE/SUCCESS` event with the expected details is persisted. If the audit event is conclusively absent, it compensates by locating/removing the new user by stable ID and verifies deletion. If audit state cannot be read or is ambiguous, it fails closed with `USER_CREATE_RECOVERY_REQUIRED` rather than claiming success or risking a false rollback. A partial USERS append that writes then throws is also detected and compensated. Added test-shim fault injection for partial append and audit-write failure.
- User creation atomicity regression verification: fault-injection tests now cover a USERS append that persists before throwing and an audit append that fails before persistence. Both cases verify the newly created account is removed and no false success is returned. The normal path verifies exactly one persisted audit event with the unique event ID and expected action/status/details. Exact-head RPC Security Contract run #1622 passed on commit `bc880e344120b287e810c472e80fed2ec911f31a`.
- User identity record integrity: `identityGatewayFindUserByEmailV1_` now fails closed when the matched account has a blank stable user ID, blank role, unsupported status, or a `user_id` duplicated across multiple records—even when those records have different email addresses. Supported lifecycle statuses explicitly include ACTIVE, INACTIVE, and the existing DISABLED state; non-active states continue to be rejected by session resolution. Added runtime contract tests for duplicate IDs, blank IDs, and unsupported status. Exact-head RPC Security Contract run #1626 passed on commit `ff218f360926e43f53f642dfaf15c5fa29ed2edf`.
- All-session revocation lifecycle primitive: added internal `identityGatewayRevokeAllUserSessionsV1_` (not exposed as an RPC) for a future reviewed account-status/role mutation. It revalidates an ADMIN actor with `admin.users` under ScriptLock, validates the target stable user ID is unique, marks every active session for that user revoked, reads the session table back, and fails with `SESSION_REVOKE_ALL_RECOVERY_REQUIRED` if any target session remains active or any write failed. Repeated calls are idempotent and report already-revoked sessions separately. Runtime contract coverage verifies multi-session revocation and idempotency. This is deliberately a lifecycle primitive only: no account status/role mutation endpoint has been exposed, and this helper alone does not establish a complete atomic user mutation transaction.
- Internal user lifecycle mutation primitive: added `identityGatewayMutateUserLifecycleV1_` (not exposed as RPC). It revalidates ADMIN + `admin.users` under ScriptLock, rejects self-mutation and routine ADMIN role assignment, validates target identity and current lifecycle fields, updates role/status, and revokes every active target session whenever the account becomes non-active or the role changes. It reads back both user and session state. If a write/readback fails, it restores the original user row and all session revocation markers written by the attempted mutation, then verifies compensation; unconfirmed recovery fails closed with `USER_LIFECYCLE_RECOVERY_REQUIRED`. Runtime contract coverage includes role/status mutation, multiple session invalidation, self-mutation rejection, and ADMIN-role assignment rejection. This remains an internal lifecycle primitive only: it is not a public RPC and does not yet provide the required durable audit-event transaction; that audit integration and fault-injection recovery coverage remain outstanding before any administrative endpoint can be exposed.
- Durable audit integration for lifecycle mutation: `identityGatewayMutateUserLifecycleV1_` now requires the AUDIT_LOG sheet, emits a unique `USER_LIFECYCLE_UPDATE/SUCCESS` event with before/after role/status and revoked-session count, and reads the event back by ID/action/status/details before reporting success. If the event is conclusively absent, the existing compensation restores the original USERS row and all changed session revocation markers and verifies both. If audit state is ambiguous/unreadable, the operation fails closed with `USER_LIFECYCLE_RECOVERY_REQUIRED` and does not perform an unsafe rollback. Runtime fault injection now covers audit failure before persistence and append acknowledgement loss after persistence; the latter is resolved by readback and preserves the committed mutation. The lifecycle primitive remains internal and is not exposed as an RPC.
- Lifecycle session-write fault injection: extended the runtime contract with a session revocation write that persists its timestamp and then throws (simulated lost acknowledgement). The mutation must reject, restore the original USERS row, restore the session's prior active marker, and verify both. This complements the existing audit append-before-write failure and audit write-then-throw recovery cases. Exact-head RPC Security Contract run #1642 passed on commit `92585ade561c6c3a7d5e8ce41bf946b79b9b3bda`.
- Session issuance lock-revalidation response consistency: audit found that `identityGatewayIssueSessionV1_` correctly re-read and persisted the current user identity under ScriptLock, but its response object still used the pre-lock user snapshot. It now returns the `currentUser` object that was revalidated under the lock. Added a runtime race test that changes the user's role while the issuance lock is being acquired and verifies both the persisted session identity and returned role reflect the latest record. Updated the source contract to enforce this response behavior. Exact-head RPC Security Contract run #1649 passed on commit `10763de8b2b1e8b4bd612550e147017c04de17f3`.
- Lifecycle compensation-failure fault injection: runtime contract now simulates a user-row restoration write failing after the primary lifecycle update and after audit persistence is conclusively absent. The mutation must raise `USER_LIFECYCLE_RECOVERY_REQUIRED` with the user-restore failure detail, must not falsely report rollback success, and must still attempt and verify restoration of session revocation markers. The test confirms the unresolved user row remains visibly changed for operator recovery while the session marker is restored. Exact-head RPC Security Contract run #1651 passed on commit `cdcd5226816a70cd797117f6ead54e374a63ce2f`.
