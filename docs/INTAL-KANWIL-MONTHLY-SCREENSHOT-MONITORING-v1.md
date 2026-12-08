# Kanwil Jawa Barat Monthly Monitoring Dashboard — Contract v1

Status: draft implementation contract; not production-enabled.
Scope: 10 Kantor Imigrasi in Kantor Wilayah Jawa Barat.
Reporting grain: one office × one calendar month.
Pilot period: 2026-11.
Source channel: dashboard screenshot (WEBP/PNG/JPEG).
Application boundary: this dashboard is a dedicated back-office module inside INTAL WEB APP, with its own menu entry, page route, metric/report domain, workflow, and dedicated report storage. It is not part of INTAL TV. INTAL TV receives no new route, menu, widget, chart, data feed, or presentation change. The existing INTAL WEB APP authentication/session boundary may be reused, but the module must have explicit server-side permission and Kanwil scope checks. Pure domain code currently lives under /kanwil-monitoring outside /gas as a testable contract; integration into the Apps Script source root is a later controlled implementation step. Google Sheets is a proposed persistence option only; provision a dedicated store after owner-controlled resource identity, ACL, and runtime access are verified.

## 1. Domain boundary

This module is a dedicated back-office page/module inside INTAL WEB APP. It is not a page, tab, route, widget, embedded view, or presentation mode inside INTAL TV.

It has its own menu entry, page interface, report workflow, storage boundary, and audit lifecycle within INTAL WEB APP. INTAL TV remains a separate operational display surface and is not extended or repurposed by this module.

This module stores monthly aggregate dashboard observations. It is NOT the existing 17-column Kanwil individual application/service-entry contract (KANWIL_PERMIT_COLUMNS_V1). Do not reuse its application staging/record schema, parser, or commit lifecycle.

Hard separation requirements:
- Add the module only to the authenticated back-office INTAL WEB APP navigation and route; never to INTAL TV.
- Do not embed the INTAL TV display inside the monitoring page, or the monitoring page inside INTAL TV.
- Do not change INTAL TV layout, runtime, GIS presentation, KPI, charts, or deployment as part of this feature.
- Do not read from or write to INTAL TV presentation state or its runtime storage.
- Keep the Kanwil monitoring report store, report lifecycle, permissions, and audit events separate.
- Shared office-reference data may be consumed read-only through an explicitly approved contract; it does not imply shared application UI or report storage.
- Domain code and tests currently live outside /gas while the contract is tested. When the page is ready, integrate it as a back-office-only route in INTAL WEB APP. Do not change any INTAL TV template, TV RPC, TV payload, or TV runtime behavior.

It must also remain isolated from RESIDENCE_PERMIT_SERVICE_MONTHLY, PASSPORT_SERVICE_MONTHLY, existing dataset registry/importer/aggregations, and Daily Input / Phase 9.

The screenshots are evidence for extraction, not verified canonical data. The back-office Monitoring Kanwil dashboard may display provisional workflow states to authorized internal users. Only APPROVED monthly reports may feed official INTAL TV KPI through the dedicated read-only bridge contract in Section 14.

## 2. Reporting identity

Required fields: report_id UUID; kanwil_scope_id; office_id resolved against OFFICE_REFERENCE; office_name_snapshot; reporting_period YYYY-MM; period_start; period_end; source_document_id; import_batch_id; source_sha256; extractor_version; contract_version; report_revision; status; created_by/at; verified_by/at; approved_by/at.

Business key: kanwil_scope_id + office_id + reporting_period. Only one current APPROVED revision per business key. Corrections create a new revision; never overwrite approved evidence.

## 3. Metric model

Use a metric registry and long-form metric values, not one database/sheet column per indicator.

Metric registry fields: metric_code, label, group_code, unit, value_type, definition, active_from, active_to, additive, source_aliases, required_policy.

Metric value fields: report_id, metric_code, numeric_value, text_value, displayed_value, calculated_value, source_bbox_json, extraction_confidence, source_section, observed_state.

Initial group codes: SUMMARY, SERVICE_GROUP, ISSUE_TYPE, EXTENSION_TYPE, STATUS_CHANGE, OTHER_SERVICE, PNBP, COMPARISON, GEOGRAPHIC.

Missingness semantics: NOT_SHOWN (not visible); UNREADABLE (visible but cannot reliably read); ZERO_EXPLICIT (source explicitly shows 0); PRESENT (source contains a value). Do not convert NOT_SHOWN or UNREADABLE to zero.

## 4. Initial summary metric codes

TOTAL_INTAL, TOTAL_PENERBITAN, TOTAL_PERPANJANGAN, TOTAL_ALIH_STATUS, TOTAL_LAIN_LAIN, PNBP_CURRENT, PNBP_PREVIOUS, PNBP_DISPLAYED_DIFFERENCE, PNBP_DISPLAYED_GROWTH, TOTAL_INTAL_PREVIOUS, PENERBITAN_PREVIOUS, PERPANJANGAN_PREVIOUS, ALIH_STATUS_PREVIOUS, LAIN_LAIN_PREVIOUS.

Observed issue-type labels include BVK, VOA, ITK, ITK PERALIHAN, ITAS, ITAP, ITKT, ITK KE ITAS, ITAS KE ITAP, EPO, and IMK. Labels are source aliases; register them separately. A metric not visible for an office remains NOT_SHOWN.

## 5. Dedicated Google Sheets storage boundary

Provision a dedicated spreadsheet only after owner-controlled resource identity, ACL, and runtime access are verified. Store its ID under `KANWIL_MONITORING_SPREADSHEET_ID`; it must be different from both `SPREADSHEET_ID` (canonical INTAL store) and `KANWIL_STAGING_SPREADSHEET_ID` (individual Kanwil entry staging store). The pure identity/schema checks live in `kanwil-monitoring/domain/storage-contract-v1.js`; they do not provision or write to a spreadsheet.

Required tabs: KANWIL_MON_IMPORT_BATCHES; KANWIL_MON_SOURCE_FILES; KANWIL_MON_REPORTS; KANWIL_MON_METRIC_CATALOG; KANWIL_MON_METRIC_VALUES; KANWIL_MON_GEOGRAPHIC_VALUES; KANWIL_MON_VALIDATION_RESULTS; KANWIL_MON_REVISIONS; KANWIL_MON_APPROVAL_EVENTS; KANWIL_MON_AUDIT_EVENTS.

This is a Google Sheets persistence contract, not an ACID database. Multi-tab writes must use LockService, idempotency keys, append-only events, deterministic reconciliation, and recovery markers. Never report a batch committed until all required writes have been read back and reconciled.

## 6. Screenshot ingestion lifecycle

RECEIVED -> EXTRACTED -> NEEDS_REVIEW -> VERIFIED -> APPROVED. Rejected reports are terminal. Corrections to APPROVED reports create a new revision; preserve the previous approved evidence.

Processing: upload screenshot to restricted storage; compute SHA-256; record immutable source metadata; extract text and geometry; preserve raw OCR text, bounding boxes, confidence, and extractor version; normalize recognized labels while retaining raw strings; create metric candidates with missingness states; run deterministic validation; human reviewer compares every extracted value with the source; approver authorizes the report; dashboard reads APPROVED revisions only.

No OCR result is automatically approved. Do not transmit screenshots to third-party AI services until data classification, processor approval, and transfer controls are confirmed.

## 7. Validation rules

Blocking before verification/approval: office_id not in approved office registry; invalid reporting period; duplicate business key without explicit revision; invalid numeric format, negative service count, or invalid currency; missing source document ID or server-computed source hash; missing required summary metric; source office/period mismatch. A review-only fixture may exist without original source bytes, but it cannot be verified or approved.

Warnings requiring reviewer disposition: TOTAL_INTAL differs from sum of four service groups; issue-type subtotal differs from parent group; EPO + IMK differs from TOTAL_LAIN_LAIN; displayed PNBP difference/growth differs from recalculation; comparison period absent or zero; geographic names ambiguous or residual LAIN-LAIN; visible metric below OCR confidence threshold.

Formula: calculated_difference = current_value - previous_value. calculated_growth_percent = calculated_difference / previous_value * 100 only when previous_value > 0. When previous_value = 0, calculated_growth_percent is NULL with reason BASELINE_ZERO; never manufacture 100%, infinity, or a finite percentage.

Validation never silently changes source values. Store displayed and calculated values separately.

## 8. Geography contract

Store every visible row, not only ten rows. Fields: report_id, office_id, reporting_period, raw_area_label, normalized_area_name, official_area_code (nullable until matched), displayed_rank, numeric_value, row_type (RANKED | RESIDUAL), source_bbox_json, review_status. The November review fixture contains 121 visible geography rows across 10 offices, including the nine visible residual LAIN-LAIN rows (the Cianjur screenshot has no residual row). Seven numeric labels in the Cianjur screenshot are not legible at source resolution and remain NULL/UNREADABLE rather than being estimated or converted to zero. No official kecamatan code has been assigned yet.

The screenshot label TOP 10 SEBARAN WNA DI KECAMATAN does not prove that the numeric measure is unique persons or residence population. Until the source owner confirms its business definition, label it nilai sebaran pada dashboard sumber and prohibit population interpretation. LAIN-LAIN is a residual bucket, not a kecamatan.

## 9. Access and audit

All read/write RPCs must perform server-side identity, permission, and Kanwil scope checks. Do not rely on hidden UI controls. Map roles to existing approved RBAC policy after inspection; do not implicitly broaden existing roles.

Audit events include actor, action, report_id, revision, before/after references, reason, correlation_id, and timestamp. Source files remain private and retrievable only by authorized roles.

## 10. Dashboard rules

Kanwil overview aggregates only APPROVED reports for the selected period. Office detail displays report status and provenance. Comparisons require same period, same metric definition, and comparable coverage. Missing office reports are MISSING, never zero. Ranking excludes missing/incomparable values and displays coverage count. GIS plots only rows matched to official area codes; unmatched names remain in a review table.

## 11. Pilot acceptance criteria

- 10/10 office identities match current OFFICE_REFERENCE.
- 10/10 original November 2026 screenshot files are re-uploaded through the restricted intake and have server-computed SHA-256 plus immutable metadata.
- All summary metrics have source evidence and human review.
- Every visible geographic row is retained; unreadable numeric labels remain NULL/UNREADABLE and residual rows are not mapped as kecamatan.
- Reconciliation warnings are resolved or explicitly accepted with reason.
- Previous-period zero is handled as NULL growth.
- No duplicate current report per office/month.
- Cross-scope and unauthorized access tests deny access.
- Dashboard queries only APPROVED revisions.
- Readback verifies every multi-tab write.
- Regression confirms canonical Residence, Passport, Daily Input, and INTAL TV paths unchanged.
- CI passes on exact commit; deployment and UAT are separate gates.

## 12. Pilot sample

The accompanying JSON fixture contains owner-provided November 2026 summary readings for 10 offices. It is a REVIEW fixture, not an approved production dataset. The original screenshot filenames and locally computed checksums are recorded; server-side archive/readback verification remains a separate production-ingestion gate. It preserves displayed PNBP comparison values separately from recalculated values. The standalone pure domain contract and tests live under /kanwil-monitoring and /tests, never under /gas.

## 13. Implementation boundary and current state

The pure report domain contract is implemented at `kanwil-monitoring/domain/monitoring-contract-v1.js`, with regression coverage in `tests/kanwil-monthly-domain-contract.test.js`. The dedicated spreadsheet identity/schema contract is implemented at `kanwil-monitoring/domain/storage-contract-v1.js`, with regression coverage in `tests/kanwil-monthly-storage-contract.test.js`. It validates monthly report identity, metric completeness and missingness, count/currency types, office-reference membership when supplied, reconciliation warnings, PNBP displayed-versus-calculated differences, zero-baseline semantics, report lifecycle transitions, and approved-only dashboard projection.

This is domain logic only. It does not implement OCR, UI, storage, RPC, or authentication. It is intentionally outside `/gas` while its contract is being tested. The next integration step is a dedicated back-office route/page in INTAL WEB APP, protected by server-side authorization, without adding or changing any INTAL TV route, template, RPC, payload, or runtime.

The November fixture records the original WebP filenames, locally computed SHA-256 hashes, image dimensions, summary readings, and 121 review-only geographic rows. Server-side archive/readback verification remains pending. Seven Cianjur geography values are explicitly unreadable and retained as NULL. Its values remain review-only and must not be used as approved reporting data.

## 14. Hybrid integration contract — owner decision

Owner-selected mode: **C. Hybrid**.

### 14.1 Internal monitoring channel

The authenticated INTAL WEB APP back-office Monitoring Kanwil module may show reports in RECEIVED, EXTRACTED, NEEDS_REVIEW, and VERIFIED states to authorized users within the assigned Kanwil scope. Every non-approved row must carry the explicit label **DATA SEMENTARA — BUKAN KPI RESMI** and expose its workflow status, revision, and provenance. This channel is for internal operational follow-up only.

REJECTED and SUPERSEDED reports are excluded from the current operational projection; they remain available only through authorized audit/history views. Provisional data must not be aggregated into official KPI totals, rankings, exports, or INTAL TV payloads.

### 14.2 Official INTAL TV channel

INTAL TV receives only APPROVED reports through `KANWIL_TV_READONLY_BRIDGE_V1`. The bridge is read-only and scoped by `office_id` and `reporting_period`. It includes report identity, revision, approval timestamp, source evidence reference/hash, approved metric allowlist, and provenance. It excludes internal notes, unreadable values, review-only fields, and non-approved reports.

If no APPROVED report exists for an office and period, the TV projection returns NOT FOUND / MISSING. It must not fall back to REVIEW or VERIFIED values and must not substitute zero. Multiple APPROVED revisions for the same office/period are resolved by highest revision only when unique; duplicate highest revisions are a blocking conflict.

### 14.3 Separation and release gates

- Back-office internal monitoring and official TV projection are separate data channels, even if both are derived from the same report repository.
- No REVIEW badge, draft value, or provisional total may enter official INTAL TV KPI.
- No direct spreadsheet access from INTAL TV; consume only the read-only bridge.
- No write-back from INTAL TV to Monitoring Kanwil.
- No mutation or replacement of canonical Residence/Passport monthly datasets, Daily Input, dataset registry, or existing TV presentation state.
- The bridge contract and unit tests do not constitute a deployed RPC, connected UI, production integration, or UAT certification.
- Before enabling the bridge in production: implement authenticated server-side RPC, verify identity/role/Kanwil scope on every call, test unauthorized and cross-office denial, verify approved revision selection and source provenance, run regression against existing INTAL TV, then obtain a separate deployment/UAT approval.

### 14.4 Pure contract implementation

The pure bridge and hybrid projection are defined in `kanwil-monitoring/integration/intal-tv-approved-readonly-v1.js`. Regression tests in `tests/kanwil-tv-approved-bridge-contract.test.js` prove that provisional records are available only in the back-office projection and that the INTAL TV projection contains APPROVED records only. No GAS RPC or TV runtime is added by this contract-only change.


### 14.5 Back-office read RPC implementation status

A deny-by-default read-only Apps Script service is implemented in `gas/KanwilMonitoringReadService.gs` as `getKanwilMonitoringDashboardV1(period)`. It requires the dedicated `kanwil.monitoring.read` permission, an explicit `KANWIL_MONITORING_SCOPE_ID`, a configured `KANWIL_MONITORING_SPREADSHEET_ID`, and exact schema/readiness checks. It rejects missing configuration and storage-ID collisions with both canonical and individual Kanwil staging stores.

The response has two distinct projections: provisional workflow rows for authenticated back-office monitoring, each explicitly labeled **DATA SEMENTARA — BUKAN KPI RESMI**, and an official per-office projection containing APPROVED reports only. Highest revision is selected; duplicate highest revisions are surfaced as `BLOCKED_REVISION_CONFLICT`. The RPC performs reads only.

The RPC is classified in `gas/RpcManifest.js`; regression coverage is in `tests/kanwil-monitoring-read-service.test.js`. The permission is intentionally not granted to any role by this change. Until an owner-approved role matrix and user/office scope policy are applied, all callers without the explicit permission are denied. No storage ID is provisioned by this code.

This is a back-office read-service foundation only. No route, HTML page, upload/write workflow, approval RPC, TV RPC/callsite, production deployment, or UAT has been implemented or enabled. The pure TV bridge contract remains separate and is not yet connected to INTAL TV runtime.
