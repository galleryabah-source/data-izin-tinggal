# Import Request Idempotency — Isolated Runtime UAT

Status: PREPARED / NOT EXECUTED  
Scope: Apps Script runtime behavior for the canonical import transaction.  
Production impact: none. This plan must run only against a dedicated disposable UAT spreadsheet.

## Safety preconditions

1. Obtain an owner-approved UAT spreadsheet ID that is different from the canonical production spreadsheet ID and any daily-input staging spreadsheet ID.
2. Configure the UAT deployment to use that isolated spreadsheet only. Do not change the production Apps Script deployment, Script Properties, feature flags, or canonical spreadsheet.
3. Provision the exact required dataset registry, dataset, IMPORT_LOG, and AUDIT_LOG schemas in the UAT spreadsheet. Preserve canonical header order.
4. Use synthetic, non-PII rows and a dataset contract accepted by the importer. Do not copy production rows.
5. Record UAT deployment/version, spreadsheet ID fingerprint (not full ID in public logs), operator identity, start/end time in Asia/Jakarta, and baseline row counts.
6. Confirm rollback/export of the disposable UAT spreadsheet before testing.

## Test matrix

| ID | Scenario | Procedure | Expected result |
|---|---|---|---|
| IDEM-01 | First commit | Preview valid synthetic payload; Commit once | One batch ID; accepted rows appended once; IMPORT_LOG becomes SUCCESS |
| IDEM-02 | Lost response / retry | Simulate client timeout after server commit; retry in the same tab without Preview | Same batch ID returned with idempotentReplay=true; dataset row count unchanged |
| IDEM-03 | Browser reload / retry | After simulated lost response, reload the same tab, restore the same source, Preview, then Commit | sessionStorage restores request key; same batch returned; no additional rows |
| IDEM-04 | Same key, changed payload | Keep request key but alter one submitted row, including a row that would be rejected | IMPORT_IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD; no append |
| IDEM-05 | In-flight journal | Seed a matching IMPORT_LOG row with PENDING; retry same key and payload | Fail closed with IMPORT_IDEMPOTENCY_RECONCILIATION_REQUIRED; no append |
| IDEM-06 | Ambiguous reconciliation | Seed matching RECONCILIATION_REQUIRED row; retry | Fail closed; no append |
| IDEM-07 | Confirmed rollback | Seed matching FAILED row only after independently verifying no payload rows remain and registry count is reconciled; retry | Retry may proceed; exactly one successful append |
| IDEM-08 | Intentional identical re-import | Clear completed request state, Preview identical payload, Commit with a new key | New batch is allowed; business duplicate validation still applies |
| IDEM-09 | Concurrent retry | Submit same key/payload from two isolated browser sessions at nearly the same time | Script Lock serializes; one append only; second receives replay or safe in-flight reconciliation |
| IDEM-10 | Key validation | Submit missing/malformed request key directly to RPC | IMPORT_REQUEST_KEY_INVALID; no dataset provisioning or row append |

## Evidence to collect per case

- Test ID and result (PASS/FAIL/BLOCKED).
- UAT deployment version and synthetic request key.
- Before/after dataset row count and exact target range.
- IMPORT_LOG row(s): batch_id, status, accepted/rejected/duplicates.
- Relevant AUDIT_LOG events.
- Browser result and server error code.
- Proof that canonical production spreadsheet and production deployment were not used.

Do not place raw payloads, names, passport numbers, or full spreadsheet IDs in issue comments or public CI logs.

## Exit criteria

- All applicable cases IDEM-01 through IDEM-10 PASS.
- No duplicate append after any retry scenario.
- No PENDING/RECONCILIATION_REQUIRED request is silently replayed.
- An intentional new request key permits a new import subject to the dataset's existing duplicate rules.
- Before/after row counts, IMPORT_LOG, AUDIT_LOG, and rollback evidence reconcile.
- Owner signs off on UAT evidence.

## Current execution status

NOT EXECUTED. No isolated UAT spreadsheet ID or Apps Script UAT deployment has been verified in this work session. CI and mocked helper tests are not substitutes for this runtime UAT.