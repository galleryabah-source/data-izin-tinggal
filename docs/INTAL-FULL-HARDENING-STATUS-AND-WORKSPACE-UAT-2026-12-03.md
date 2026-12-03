# INTAL Full Hardening Status and Workspace Identity Runtime UAT

**Updated:** 2026-12-03  
**Purpose:** Record hardening evidence, release boundaries, and the controlled procedure for proving Workspace identity at runtime.  
**Scope:** INTAL WEB APP / Data Izin Tinggal Apps Script project.

## 1. Verified release evidence

### 1.1 GIS and backup hardening

- PR #350 merged into main.
- Merge commit: `620b1c12085941390f8633b22ea0024c14e13009`.
- Canonical Apps Script immutable version: **329**.
- Production deployment workflow: Run #1267 / Run ID `47073678340`.
- Source validation: SUCCESS.
- RPC Security Contract: SUCCESS.
- Apps Script source push and deployment: SUCCESS.
- Deployment evidence artifact: `deployment-evidence-47073678340`.

PR: https://github.com/galleryabah-source/data-izin-tinggal/pull/350  
Deployment evidence: https://github.com/galleryabah-source/data-izin-tinggal/actions/runs/47073678340

Included changes:
- Strict coordinate parser rejects null, blank, malformed, non-scalar, and out-of-range values.
- OFFICE_REFERENCE readiness, canonical GIS aggregation, public M-Paspor projection, and Public TV sanitization use consistent coordinate rules.
- Desktop, mobile, and back-office map clients skip invalid coordinates rather than coercing null to 0,0.
- Residence and Passport snapshot manifests remain non-COMPLETE until the final audit succeeds.
- Failure paths mark artifacts invalid, attempt compensating audit, attempt trash cleanup, and return an explicit reconciliation identity when cleanup fails.

**Boundary:** successful CI and deployment do not establish live browser UAT, real Drive ACL verification, or a successful restore exercise.

### 1.2 Canonical import hardening

PR #351: https://github.com/galleryabah-source/data-izin-tinggal/pull/351

- Merged into main: commit `1a1c2dcdaac58700bc2028b5fb0cdbf0a6726ea8`.
- Repository tests and RPC Security Contract: SUCCESS.
- Canonical Apps Script immutable version: **330**.
- Production deployment workflow: Run ID `47074523852`, SUCCESS.
- Deployment evidence artifact: `deployment-evidence-47074523852`.

The implementation adds a PENDING-to-SUCCESS import journal transition, exact-tail rollback, registry row-count reconciliation, cache invalidation, compensating audit, explicit reconciliation-required outcomes, and formula-injection rejection for imported text.

Do not treat a PENDING or RECONCILIATION_REQUIRED batch as successful. The repository tests cover the rollback helper and validation boundaries; live import failure-injection and recovery remain separate runtime acceptance tests.

## 2. Workspace identity runtime gate

**Status: BLOCKED — runtime evidence is not yet recorded.**

Current source behavior:
- `INTAL_WORKSPACE_IDENTITY_ENFORCEMENT=true` activates strict Workspace identity resolution.
- `INTAL_WORKSPACE_ALLOWED_DOMAINS` must contain at least one exact approved domain.
- Empty or unavailable active-user email is rejected before USERS lookup.
- Duplicate USERS email mappings are rejected.
- Role permissions are sourced from the server-side PERMISSIONS sheet.
- Enforcement is not considered production-active merely because its code exists.

The production project currently has a transitional identity path. Do not change production Script Properties or deployment access mode as part of testing.

## 3. Critical isolation rule

Apps Script Script Properties are scoped to the Apps Script project, not to an individual web-app deployment. Creating another deployment ID from the same project does **not** isolate identity enforcement settings.

Runtime testing must use a separate Apps Script project with:
- source copied from the exact reviewed commit;
- its own Script Properties;
- a dedicated synthetic staging spreadsheet and USERS/PERMISSIONS fixtures;
- a separate web-app deployment and URL;
- access restricted to designated Workspace test accounts;
- no production OAuth credentials, production spreadsheet IDs, or production Script Properties.

Do not enable Workspace enforcement in the production project to test a second deployment. A project-wide property would affect every deployment of that project.

## 4. Deployment modes to evaluate in the isolated project

1. **Owner-executed, domain-restricted:** `USER_DEPLOYING` with access restricted to the Workspace domain. Verify whether `Session.getActiveUser().getEmail()` is consistently available to intended domain users and denied/blank for external identities.
2. **Accessing-user execution (diagnostic only):** `USER_ACCESSING` with access restricted to the Workspace domain. Verify identity visibility, OAuth consent, and actual caller permissions on the staging spreadsheet. Do not assume this mode is suitable for production: each caller may require direct access to the backing spreadsheet.
3. **Anonymous public TV:** test public read-only routes separately. Confirm only declared aggregate/map/service-point projections are returned and protected RPCs remain denied.

Google documents that `User.getEmail()` can be blank in some execution contexts, including web apps running as the developer. Treat this as a runtime behavior to verify, not an assumption:
- https://developers.google.com/apps-script/reference/base/user
- https://developers.google.com/apps-script/guides/web
- https://developers.google.com/apps-script/manifest/web-app-api-executable

## 5. Staging configuration

Configure only in the isolated Apps Script project:
- `SPREADSHEET_ID`: staging database spreadsheet.
- `INTAL_WORKSPACE_IDENTITY_ENFORCEMENT`: `true`.
- `INTAL_WORKSPACE_ALLOWED_DOMAINS`: exact approved Workspace domains.
- `DAILY_INPUT_GUARD_V1.enabled`: `false`.
- Omit `DAILY_STAGING_SPREADSHEET_ID` unless Daily Input staging is separately authorized and in scope.

Use synthetic users and minimum test data. Never copy production password hashes, personal details, or sensitive records into fixtures.

## 6. Runtime identity and authorization matrix

| ID | Test condition | Expected result |
|---|---|---|
| WI-01 | Allowed Workspace user with exactly one ACTIVE USERS mapping | Normalized email resolves; assigned permission evaluated |
| WI-02 | Uppercase or padded identity email | Trimmed lowercase identity |
| WI-03 | User outside allowed domain | `UNAUTHENTICATED` |
| WI-04 | Active-user email blank/unavailable | `UNAUTHENTICATED`; blank USERS row cannot authenticate |
| WI-05 | Allowed-domain property missing/empty | `WORKSPACE_DOMAIN_POLICY_MISSING` |
| WI-06 | Malformed email without valid domain | `UNAUTHENTICATED` |
| WI-07 | Duplicate USERS mappings, including inactive duplicate | `UNAUTHENTICATED` |
| WI-08 | No matching USERS row | `UNAUTHENTICATED` |
| WI-09 | Matching but INACTIVE USERS row | `UNAUTHENTICATED` |
| WI-10 | VIEWER calls dashboard.read endpoint | Allowed |
| WI-11 | VIEWER calls admin.config endpoint | `FORBIDDEN`; no side effect |
| WI-12 | Permission removed from PERMISSIONS | Next protected call denied |
| WI-13 | Caller supplies another user's email/user ID | No identity substitution or privilege elevation |
| WI-14 | Anonymous caller invokes protected RPC directly | Denied server-side |
| WI-15 | Anonymous caller invokes allowlisted Public TV endpoint | Only declared public projection returned |
| WI-16 | Anonymous caller invokes write/admin RPC | Denied; no data/config/audit mutation |

For every negative case, verify both the denial and absence of state changes. Hiding a UI control is not an authorization test.

## 7. Storage and least-privilege checks

- Verify which principal opens the staging spreadsheet in each deployment mode.
- Verify actual permissions required for read-only and mutation operations.
- Confirm `USER_ACCESSING` does not work without direct backing-sheet access, if that is the platform behavior.
- Confirm owner-executed mode does not expose spreadsheet URLs, raw rows, or privileged service outputs to the browser.
- Confirm authorization runs server-side before protected reads and mutations.
- Confirm browser-supplied role, email, user ID, or permission claims are never trusted.
- Do not grant broad Drive access just to make a test pass.
- Do not add production files or folders to staging test accounts.

## 8. Evidence requirements

For each WI case record:
- exact commit SHA;
- isolated Apps Script project and deployment identifiers (no secrets);
- deployment mode and audience;
- test case ID and synthetic account role;
- RPC name and required permission;
- expected and observed result;
- evidence that denied calls caused no state changes;
- timestamp in Asia/Jakarta and correlation/test ID.

Never publish passwords, OAuth grants, access tokens, private email addresses, full spreadsheet IDs, or sensitive sheet contents in CI or PR comments.

## 9. Production release decision

Workspace identity remains **BLOCKED** until:
- WI-01 through WI-16 pass in the isolated project;
- identity visibility is proven for the intended execution mode;
- duplicate and inactive identity mappings fail closed;
- backing spreadsheet access is approved for least privilege;
- public TV remains anonymous/read-only without exposing protected RPCs;
- an independent reviewer checks the exact tested commit and evidence;
- production Script Properties, canonical deployment settings, and storage ACLs are verified unchanged.

Do not change production execution mode, public access mode, Workspace enforcement flag, Drive/Spreadsheet ACLs, or Daily Input gates as part of this runbook.

## 10. Data and feature boundaries

- Monthly Residence and Passport datasets remain the canonical historical baseline.
- No daily reconstruction from monthly data.
- Daily Input remains blocked until Gate 9.1 is formally approved and all release controls are satisfied.
- Kanwil staging remains isolated from canonical monthly datasets.
- Public dashboard and GIS services remain read-only.
- A CI pass, code merge, deployment, staging test, and production certification are distinct states and must be recorded separately.
