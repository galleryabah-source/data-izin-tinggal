# Workspace Identity Runtime UAT Evidence Worksheet

**Status:** NOT RUN — awaiting controlled runtime execution
**Architecture:** Existing Apps Script project; separate UAT deployment from the same project
**Canonical production deployment:** Must remain unchanged
**Data:** Synthetic UAT spreadsheet only
**Timezone:** Asia/Jakarta

## Safety preflight

| Check | Expected | Result | Evidence / correlation ID |
|---|---|---|---|
| Source commit SHA recorded | Exact reviewed commit | NOT RUN | |
| Existing Apps Script project identity compared privately | Same project as production | NOT RUN | |
| UAT deployment created separately | USER_ACCESSING, restricted Workspace audience | NOT RUN | |
| Canonical deployment ID/version captured | Unchanged before/after UAT | NOT RUN | |
| SPREADSHEET_ID captured without exposing value | Unchanged | NOT RUN | |
| Production enforcement property captured without exposing secrets | Unchanged; no toggle | NOT RUN | |
| UAT property points to synthetic spreadsheet | No production ID; fail closed otherwise | NOT RUN | |
| Synthetic USERS/PERMISSIONS fixtures prepared | No production personal data | NOT RUN | |

## Runtime cases

For each case, record the test account class/role only. Do not write personal email addresses, spreadsheet IDs, tokens, or secrets here.

| ID | Scenario | Expected result | Observed result | Side-effect check | Status | Timestamp (Asia/Jakarta) / correlation ID |
|---|---|---|---|---|---|---|
| WI-01 | Allowlisted Workspace user, one ACTIVE mapping | Identity accepted; permission evaluated | | No mutation | NOT RUN | |
| WI-02 | Uppercase or padded email | Normalized lowercase identity | | No mutation | NOT RUN | |
| WI-03 | Non-allowlisted domain | UNAUTHENTICATED | | No mutation | NOT RUN | |
| WI-04 | Active-user email blank/unavailable | UNAUTHENTICATED | | No mutation | NOT RUN | |
| WI-05 | Missing/empty UAT allowed-domain policy | WORKSPACE_UAT_DOMAIN_POLICY_MISSING | | No mutation | NOT RUN | |
| WI-06 | Malformed email | UNAUTHENTICATED | | No mutation | NOT RUN | |
| WI-07 | Duplicate USERS mappings, including inactive duplicate | UNAUTHENTICATED | | No mutation | NOT RUN | |
| WI-08 | No matching USERS row | UNAUTHENTICATED | | No mutation | NOT RUN | |
| WI-09 | Matching INACTIVE USERS row | UNAUTHENTICATED | | No mutation | NOT RUN | |
| WI-10 | VIEWER calls dashboard.read | Allowed | | Read-only | NOT RUN | |
| WI-11 | VIEWER calls admin.config | FORBIDDEN | | No state change | NOT RUN | |
| WI-12 | Permission removed from PERMISSIONS | Next protected call denied | | No state change | NOT RUN | |
| WI-13 | Caller supplies another user's email/user ID | No substitution or elevation | | No state change | NOT RUN | |
| WI-14 | Anonymous caller invokes protected RPC | Denied server-side | | No state change | NOT RUN | |
| WI-15 | Anonymous caller invokes allowlisted Public TV endpoint | Only approved public projection | | Read-only | NOT RUN | |
| WI-16 | Anonymous caller invokes write/admin RPC | Denied | | No data/config/audit mutation | NOT RUN | |

## Storage and access checks

The probe must resolve the signed-in identity and UAT domain before opening storage. The dedicated permission is necessarily evaluated from the synthetic UAT PERMISSIONS fixture after the UAT spreadsheet is opened; therefore, the denied operator test must verify that only synthetic UAT fixtures were read, no result payload was returned, and no state was changed. It must not be described as denial before spreadsheet open.


| Check | Expected | Result | Evidence |
|---|---|---|---|
| UAT probe opens only UAT spreadsheet | No fallback to canonical storage | NOT RUN | |
| UAT spreadsheet access under USER_ACCESSING | Actual caller ACL behavior recorded | NOT RUN | |
| Operator without UAT admin permission | Denied after reading only synthetic UAT USERS/PERMISSIONS fixtures; no success payload | NOT RUN | |
| UAT spreadsheet missing/unshared | UAT_STORAGE_UNAVAILABLE; no canonical fallback | NOT RUN | |
| UAT USERS/PERMISSIONS fixture schema invalid | UAT_FIXTURE_SCHEMA_INVALID; no data returned | NOT RUN | |
| Public TV routes | Allowlisted aggregate projection only | NOT RUN | |
| Protected RPC guard | Server-side authorization before side effects | CI PASS / runtime NOT RUN | |

## Certification gate

- [ ] WI-01 through WI-16 passed.
- [ ] Negative cases prove no state changes.
- [ ] UAT storage isolation and least-privilege ACL behavior verified.
- [ ] Canonical production deployment and Script Properties unchanged.
- [ ] Exact source commit and UAT deployment evidence retained privately.
- [ ] Independent review completed.
- [ ] Owner approval recorded.

**Release status:** BLOCKED until every item above is evidenced. CI success is not runtime UAT or production certification.