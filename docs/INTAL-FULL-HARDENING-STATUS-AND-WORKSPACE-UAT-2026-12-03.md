# INTAL Full Hardening Status and Workspace Identity Runtime UAT

**Updated:** 2026-12-03  
**Purpose:** Record hardening evidence, release boundaries, and the controlled procedure for proving Workspace identity at runtime.  
**Scope:** INTAL WEB APP / Data Izin Tinggal Apps Script project.

## 0. Current evidence update — 2026-12-06

**Current Git main commit at this status update:** `baa724e9a626a0c850d147bb1b490e4dc9282e78` (documentation update commit; the preceding PR #364 merge commit is `02bb1d420e2f35844c5a6ab0258557254384f19d`).

### Merged hardening changes

| PR | Merge commit | Result |
|---|---|---|
| #362 — source allowlist, import provenance, backup identity | `faf547e8d59fbd69f85b7cc03e40a9b683aef225` | Merged |
| #361 — isolated Workspace identity UAT probe | `1b4009b65d370214a53fbc65c6a1b45d675a13f7` | Merged |
| #363 — move Node-only UAT test outside Apps Script source root | `9c670ce22e3a16f7dd10ff111036306c9b217603` | Merged |
| #364 — read-only Apps Script version/deployment inventory workflow | `02bb1d420e2f35844c5a6ab0258557254384f19d` | Merged |

PR references:
- https://github.com/galleryabah-source/data-izin-tinggal/pull/362
- https://github.com/galleryabah-source/data-izin-tinggal/pull/361
- https://github.com/galleryabah-source/data-izin-tinggal/pull/363
- https://github.com/galleryabah-source/data-izin-tinggal/pull/364

### Current CI evidence

- RPC Security Contract run #556: SUCCESS.
- RPC manifest inventory: **101 callable functions / 101 manifest entries**.
- RPC self-scope contract: SUCCESS.
- Workspace identity UAT probe contract: SUCCESS; synthetic UAT storage, identity/domain fail-closed behavior, exact mapping, dedicated permission, and read-only response are covered.
- Deploy workflow validation run #1314: SUCCESS.
- Deploy job #1314: SKIPPED because the final change was test-layout-only and contained no deployable Apps Script source changes.
- Earlier deploy run #1312 failed validation because the Node-only UAT contract test was under `gas/`. PR #363 moved it to `tests/`; this is corrected.

### Production release boundary

**Canonical production deployment remains unchanged.** The Apps Script version-retention gate is still unresolved; the previously verified state is 200/200 retained versions and canonical production version 332.

The Workspace UAT source exists in Git main, but it has **not been pushed to the Apps Script project or deployed**. The failed #1312 run stopped before `clasp push`; the successful #1314 run skipped deployment. Do not describe the UAT probe as deployed or runtime-tested.

PR #364 adds a manually invoked workflow:
`.github/workflows/apps-script-retention-inventory.yml`

It is read-only and runs only `clasp versions` and `clasp deployments`, producing an artifact with the version inventory and deployment-to-version references. It does not push source, create versions, deploy, undeploy, or delete versions. **The workflow has not yet been run.**

Required release sequence:
1. Manually run **Apps Script Read-only Retention Inventory** from GitHub Actions using the production environment.
2. Review the artifact and map every active deployment to its immutable version.
3. Prepare an explicit candidate deletion list with rollback/evidence checks.
4. Obtain owner approval before deleting any version. No automatic or bulk deletion is permitted.
5. Confirm capacity below 200.
6. Push the reviewed source and create a new immutable version.
7. Create a separate non-production UAT deployment in the same Apps Script project; configure and verify its effective `USER_ACCESSING` identity and Workspace audience. Keep the canonical production deployment pinned to its existing version and settings.
8. Execute the runtime evidence worksheet before considering any production identity-policy change.

### Data and feature boundaries

- Residence and Passport canonical monthly datasets, registry identities, import history, and historical baselines were not changed by these PRs.
- Daily Input and Gate 9.1 remain BLOCKED.
- No Kanwil staging activation or production access-policy change was performed.
- Backup verification is read-only; no restore was executed.
- No production Apps Script deployment was completed by this work.

---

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

## 3. UAT isolation rule — same Apps Script project

The approved architecture is the **existing Apps Script project with a second, non-production web-app deployment**. Do not create or clone a second Apps Script project.

Script Properties are project-wide, so deployments do not have independent property stores. Isolation is achieved by strict namespacing and a narrow UAT-only call path, not by assuming deployment-specific properties:

- Keep canonical `SPREADSHEET_ID` unchanged.
- Use only `INTAL_WORKSPACE_UAT_SPREADSHEET_ID` for the UAT identity probe and its synthetic USERS/PERMISSIONS fixtures.
- The UAT probe must open only the UAT spreadsheet; it must not call `getDb_()`, canonical import/registry services, Daily Input, Residence, Passport, Kanwil commit, or backup mutation paths.
- The UAT probe must resolve the caller directly from `Session.getActiveUser().getEmail()`, validate the allowlisted domain, and check exactly one ACTIVE UAT USERS mapping plus the dedicated UAT permission.
- Do not toggle `INTAL_WORKSPACE_IDENTITY_ENFORCEMENT` for UAT. That flag affects the shared project runtime and must remain at its recorded production value.
- Do not change production `SPREADSHEET_ID`, production deployment access, or production ACLs during UAT.

A separate deployment URL is not a separate security boundary for Script Properties. The UAT endpoint itself must enforce the dedicated property boundary and must fail closed if the UAT property, domain policy, identity, mapping, or permission is missing.

## 4. Deployment modes to evaluate in the UAT deployment

1. **Owner-executed, domain-restricted:** `USER_DEPLOYING` with access restricted to the Workspace domain. Verify whether `Session.getActiveUser().getEmail()` is consistently available to intended domain users and denied/blank for external identities.
2. **Accessing-user execution (diagnostic only):** `USER_ACCESSING` with access restricted to the Workspace domain. Verify identity visibility, OAuth consent, and actual caller permissions on the UAT spreadsheet. Do not assume this mode is suitable for production: each caller may require direct access to the backing spreadsheet.
3. **Anonymous public TV:** test public read-only routes separately. Confirm only declared aggregate/map/service-point projections are returned and protected RPCs remain denied.

Google documents that `User.getEmail()` can be blank in some execution contexts, including web apps running as the developer. Treat this as a runtime behavior to verify, not an assumption:
- https://developers.google.com/apps-script/reference/base/user
- https://developers.google.com/apps-script/guides/web
- https://developers.google.com/apps-script/manifest/web-app-api-executable

## 5. UAT configuration

Configure only the dedicated UAT resources within the existing Apps Script project:
- Keep canonical `SPREADSHEET_ID` unchanged and do not point it at staging.
- Set `INTAL_WORKSPACE_UAT_SPREADSHEET_ID` to the dedicated synthetic UAT spreadsheet.
- Set `INTAL_WORKSPACE_UAT_ALLOWED_DOMAINS` to the exact approved test domain(s); do not reuse or change the production domain property and do not print values in logs.
- Do not change `INTAL_WORKSPACE_IDENTITY_ENFORCEMENT` for UAT.
- Keep `DAILY_INPUT_GUARD_V1.enabled` unchanged; Daily Input is outside this UAT.
- Do not set or change `DAILY_STAGING_SPREADSHEET_ID` as part of Workspace identity UAT.

The UAT helper must use only the UAT-specific spreadsheet property and synthetic USERS/PERMISSIONS fixtures. Use minimum test data. Never copy production password hashes, personal details, or sensitive records into fixtures.

## 6. Runtime identity and authorization matrix

| ID | Test condition | Expected result |
|---|---|---|
| WI-01 | Allowed Workspace user with exactly one ACTIVE USERS mapping | Normalized email resolves; assigned permission evaluated |
| WI-02 | Uppercase or padded identity email | Trimmed lowercase identity |
| WI-03 | User outside allowed domain | `UNAUTHENTICATED` |
| WI-04 | Active-user email blank/unavailable | `UNAUTHENTICATED`; blank USERS row cannot authenticate |
| WI-05 | UAT allowed-domain property missing/empty | `WORKSPACE_UAT_DOMAIN_POLICY_MISSING` |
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
- existing Apps Script project identity confirmation and UAT deployment identifier (no secrets);
- deployment mode and audience;
- test case ID and synthetic account role;
- RPC name and required permission;
- expected and observed result;
- evidence that denied calls caused no state changes;
- timestamp in Asia/Jakarta and correlation/test ID.

Never publish passwords, OAuth grants, access tokens, private email addresses, full spreadsheet IDs, or sensitive sheet contents in CI or PR comments.

## 9. Production release decision

Workspace identity remains **BLOCKED** until the same-project UAT deployment has been exercised without changing project-wide production properties, the canonical deployment, or canonical storage, and until:
- WI-01 through WI-16 pass against the UAT-only probe and permission fixtures through the second deployment of the existing Apps Script project;
- identity visibility is proven for the intended execution mode;
- duplicate and inactive identity mappings fail closed;
- backing spreadsheet access is approved for least privilege;
- public TV remains anonymous/read-only without exposing protected RPCs;
- an independent reviewer checks the exact tested commit and evidence;
- the UAT probe's static call graph proves it cannot reach canonical storage or mutation services;
- production Script Properties, canonical deployment settings, and storage ACLs are verified unchanged.

Do not change production execution mode, public access mode, Workspace enforcement flag, Drive/Spreadsheet ACLs, or Daily Input gates as part of this runbook.

## 10. Data and feature boundaries

- Monthly Residence and Passport datasets remain the canonical historical baseline.
- No daily reconstruction from monthly data.
- Daily Input remains blocked until Gate 9.1 is formally approved and all release controls are satisfied.
- Kanwil staging remains isolated from canonical monthly datasets.
- Public dashboard and GIS services remain read-only.
- A CI pass, code merge, deployment, staging test, and production certification are distinct states and must be recorded separately.
