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