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
