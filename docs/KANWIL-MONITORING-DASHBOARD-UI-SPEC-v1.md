# Kanwil Jawa Barat Monitoring Dashboard — UI/UX Specification v1

Status: design contract; no UI route or production screen implemented yet.
Host application: INTAL WEB APP back-office.
Proposed route: `?view=kanwil-monitoring`.
Explicit exclusion: INTAL TV. No TV route, template, widget, payload, presentation state, or runtime change is permitted.

## 1. Navigation and page identity

Add a dedicated navigation entry under the back-office operational/analysis navigation:
- Label: Monitoring Penerbitan Izin Tinggal
- Scope subtitle: Kantor Wilayah Jawa Barat
- Destination: `?view=kanwil-monitoring`

This is a separate page/module in INTAL WEB APP, not a panel inside the existing general dashboard and not an INTAL TV feature. Reuse the authenticated INTAL WEB APP session only after the dedicated permission and Kanwil scope are checked server-side.

## 2. Page hierarchy

1. Page header: Monitoring Penerbitan Izin Tinggal — Kanwil Jawa Barat.
2. Reporting period selector: month/year, default to latest APPROVED period (not latest uploaded period).
3. Office filter: all 10 Kanim or one selected office.
4. Report coverage/status: approved offices / 10, review pending, missing, rejected, latest source capture time.
5. KPI row: Total INTAL, Penerbitan, Perpanjangan, Alih Status, Lain-lain.
6. PNBP panel: current amount, comparison amount, source-displayed delta/growth, independently calculated delta/growth, and discrepancy warning.
7. Service-detail panel: issue type, extension type, status-change type, and other service categories.
8. Geographic distribution panel: all source-visible area rows, with ranking and residual bucket; only official-code-matched rows may appear on a map.
9. Office comparison panel: per-office monthly values and coverage-aware ranking.
10. Office report detail drawer/page: original screenshot preview, source hash/provenance, extracted metrics, validation warnings, reviewer decisions, approval events, and revision history.

## 3. Filter semantics

- Period is a calendar month (YYYY-MM), not an arbitrary date range.
- Office selection filters one Kanim; "All Kanim" aggregates only comparable APPROVED reports.
- A missing office report is MISSING, not zero.
- A report in NEEDS_REVIEW or VERIFIED is excluded from official aggregate KPIs until APPROVED.
- Comparison is shown only when the comparison period and metric definition are compatible.
- The selected period and office scope must remain visible in exports and report detail.

## 4. KPI and comparison presentation

For each service-group KPI show:
- current-period value;
- previous-period value when available;
- absolute difference;
- percentage difference only when the previous value is greater than zero.

For PNBP show source-displayed and system-calculated comparison values separately. Never overwrite the displayed source percentage with a recalculated percentage. If previous PNBP is zero, calculated percentage is NULL / BASELINE_ZERO; show the source-displayed percentage only as a source observation with a review warning.

## 5. Geographic presentation

The source title says "TOP 10 SEBARAN WNA DI KECAMATAN", but it does not define whether the value means unique persons, active stay permits, transactions, or another measure. Until the data owner confirms the definition:
- use neutral label "Nilai sebaran pada dashboard sumber";
- do not label it as population or number of unique foreigners;
- preserve all visible rows, including lists longer than ten;
- treat LAIN-LAIN as residual, not a district;
- do not map an area until its official code is verified;
- keep unreadable values NULL / UNREADABLE.

## 6. Visual and interaction rules

- Desktop-first, responsive down to mobile.
- Keep the page analytical and compact; do not copy the INTAL TV full-screen/kiosk presentation.
- Use neutral data cards, clear labels, consistent number formatting, and explicit data provenance.
- Clicking an office opens its report detail; clicking a metric opens the source-backed breakdown.
- Do not infer drilldown rows that are not present in the source.
- Avoid decorative map pins for unverified geography.
- Provide clear loading, empty, missing-period, review-pending, and error states.

## 7. Export and audit

Exports are available only to authorized roles and must carry period, office coverage, approval status, and generation timestamp. Audit export/download events. Do not include raw personal data; this module stores aggregate screenshot observations only.

## 8. Access-control proposal (role mapping pending)

Proposed permissions:
- `kanwil.monitoring.read`: open dashboard and approved reports.
- `kanwil.monitoring.upload`: upload original screenshots.
- `kanwil.monitoring.review`: compare extracted values with source and record review decisions.
- `kanwil.monitoring.approve`: approve verified reports.
- `kanwil.monitoring.export`: export authorized aggregate reports.
- `kanwil.monitoring.audit.read`: inspect provenance and audit history.

Do not assign these permissions to roles until the owner approves the role matrix. UI hiding is not authorization; every server RPC must enforce identity, permission, and Kanwil scope.

## 9. Acceptance gate

- Page is accessible only from INTAL WEB APP back-office navigation and dedicated route.
- No INTAL TV UI, RPC, payload, or runtime changes.
- Approved-only aggregation and explicit office coverage.
- Missing values and baseline-zero comparisons handled correctly.
- Screenshot provenance and report lifecycle visible in detail.
- Mobile and desktop UAT pass.
- Unauthorized and cross-scope requests are denied.
