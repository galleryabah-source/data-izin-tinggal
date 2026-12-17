# Data Izin Tinggal

Aplikasi pengelolaan, monitoring, statistik, pemetaan, import otomatis, RBAC, dashboard, audit trail, dan deployment CI/CD untuk data layanan izin tinggal keimigrasian.

## Target Platform
- Google Apps Script
- Google Sheets
- GitHub Actions
- clasp

## Prinsip
- Schema-driven dataset registry.
- Setiap dataset memiliki contract/version dan business key yang eksplisit.
- Paste tabel -> schema detection -> normalization -> preview -> validasi -> commit.
- Dataset sheet dibuat otomatis bila schema baru yang disetujui dikenali.
- Dashboard, statistik, pencarian, dan peta membaca registry/data contract.
- RBAC dan authorization diperiksa di server-side Apps Script.
- Audit trail untuk perubahan penting.
- GitHub menjadi source of truth.

## Data Contract v1

Contract nyata pertama adalah `RESIDENCE_PERMIT_SERVICE_MONTHLY`.

- Grain: satu bulan × satu kantor imigrasi.
- Business key: `periode + kantor_imigrasi`.
- Coverage sumber yang diaudit: Januari–Agustus 2026.
- Operational rows: 80.
- Monthly `JUMLAH` rows tidak diimport.
- `total` dihitung ulang dari 13 metrik layanan dan divalidasi terhadap nilai sumber bila diberikan.
- Kolom sumber tambahan paling kanan di luar B:Q tidak menjadi bagian contract v1.

Lihat `docs/DATA-CONTRACT-v1.md` untuk contract lengkap.

## Current application scope
The production application is now a governed monthly-data platform with Residence Permit and Passport dataset isolation and a GIS First workspace shell. **Phase 10.2 production certification is CLOSED / PASS as of 2026-10-02.** Source implementation, CI validation, canonical deployment, production regression, seven-workspace UAT, monitoring verification, and authorization negative testing have been evidenced against canonical Apps Script deployment version `71`.

## Certified production baseline
- Main release commit: `d186faee120aea48f97a063725e105d7d48bd61b`.
- Canonical Apps Script deployment ID: `AKfycbzwhcpZWp8LhyidPFsvqwBQ6ZrgXjEB60NkyNmaQYsiewsvm9uZ_pwPdrG5xZINF2NK`.
- Canonical Apps Script immutable version at Phase 10.2 certification (2026-10-02): `71`.
- Residence baseline: 80 rows / 258,094 services / 8 periods / 10 offices.
- Passport baseline: 80 rows / 327,088 services / 8 periods / 10 offices.
- Combined service volume: 585,182.
- Production smoke and dashboard regression: PASS with `failedChecks: []`.
- Authorization negative test: unregistered authenticated user is denied protected application data; anonymous access is denied at the authentication boundary.

### Deployment inventory reconciliation (2026-12-06)
A read-only `clasp versions` / `clasp deployments` inventory (GitHub Actions run `47658500281`, repository commit `baa724e9a626a0c850d147bb1b490e4dc9282e78`) reported 200 retained versions and four deployment references.

- The canonical deployment ID above is listed at immutable Apps Script version `332`, associated with source commit `9ebff72199208430c3b525f4020bf470fbd7ce89`.
- The inventory's version `71` certification statement above is a historical certification record as of 2026-10-02; the later version `332` deployment reference does **not**, by itself, certify version 332 or establish a new production UAT result.
- Two other active versioned deployment IDs resolve to versions `7` and `8`; their continued operational need has not been established. Version `332` is the third active versioned deployment reference.
- Of the 200 retained versions, 197 are not referenced by these three active versioned deployment entries. This is only an initial unreferenced set, **not** an approved deletion list: archived deployments, rollback requirements, release evidence, and dependency/history checks still need review.
- One deployment is listed as `@HEAD` (`AKfycbwBFo2O3WRqyRaJCvvf98L9Kfz70zcjTGJM2ZT4ZUU`). This is the project's automatically maintained Head deployment, which tracks the latest saved project code and is intended for testing by users with script access; it is not an immutable versioned production release. It must not be treated as a candidate for version deletion. Its specific owner/use within this project is not established by the inventory.
- The inventory was read-only: no version deletion, deployment mutation, or production deployment change was performed.

**Retention control:** The Head deployment is a non-versioned development/test endpoint and is not part of version deletion. Do not delete any immutable version or change a deployment until active and archived versioned deployment references, rollback requirements, release evidence, and an owner-approved retention candidate list have been reviewed. The inventory reached the reported 200-version limit.

## Future-feature gate
Phase 10.2 certification is closed. New features may now enter the controlled delivery gate: requirement → contract/architecture impact → minimal implementation → CI → canonical deployment → live UAT → evidence. The canonical monthly production baseline must remain unchanged unless an explicit contract/migration gate is approved.

## Quick start — Apps Script

1. Create a Google Spreadsheet as the database.
2. Create a bound Apps Script project or Apps Script project connected to the repository source.
3. Push the `gas/` directory with clasp.
4. In Apps Script, run `setupApp()` once.
5. Run `bootstrapAdmin_(\"email@domain\", \"Administrator\")` once while the USERS sheet is empty.
6. Deploy as Web App and use the Google account registered in USERS.
7. Prepare the normalized Data Contract v1 table and paste it into Import Center.
8. Preview, verify 80 rows, then commit once.

### Security note
The first implementation uses Google account identity via `Session.getActiveUser()`; it deliberately does not store plaintext passwords. Authorization is enforced server-side through USERS -> ROLES -> PERMISSIONS.

## First real deployment gate

Before building complex dashboard/statistics/map features, the project must pass this sequence:

1. Prepare the real Google Spreadsheet containing residence-permit service data.
2. Use `docs/DATA-CONTRACT-v1.md` to normalize the eight monthly sheets into one 80-row flat table.
3. Create/open the Apps Script project that will own this application and record its Script ID.
4. Enable the Apps Script API for the Google account used by `clasp`.
5. Configure GitHub Actions production secrets:
   - `APPS_SCRIPT_ID`
   - `CLASPRC_JSON`.
6. Deploy from `main` after the contract branch is reviewed/merged.
7. Run `setupApp()` once against the real database spreadsheet.
8. Run `bootstrapAdmin_()` once while `USERS` is empty.
9. Preview/import the normalized 80-row contract.
10. Verify dataset row count, duplicate count, rejected rows, and derived totals.
11. Only after that contract is stable, implement the production dashboard, statistics, filters, and map layers.

The repository is the source of truth; avoid manual source edits in the Apps Script editor after CI/CD is active. Do not add a new persistent dataset or alter an existing contract implicitly through a UI feature.
