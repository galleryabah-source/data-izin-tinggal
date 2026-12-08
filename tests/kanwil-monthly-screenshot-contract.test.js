const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const fixturePath = path.join(__dirname, '..', 'fixtures', 'kanwil-monthly-screenshot-nov-2026-review.json');
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));

assert.equal(fixture.dataset_key, 'INTAL_KANWIL_MONTHLY_SCREENSHOT_MONITORING');
assert.equal(fixture.reporting_period, '2026-11');
assert.equal(fixture.status, 'REVIEW_FIXTURE_NOT_APPROVED');
assert.equal(fixture.offices.length, 10);
assert.equal(fixture.source_files.length, 10);
assert.equal(new Set(fixture.offices.map(x => x.office_code)).size, 10);
assert.equal(new Set(fixture.source_files.map(x => x.office_code)).size, 10);

for (const file of fixture.source_files) {
  assert.match(file.sha256, /^[a-f0-9]{64}$/i, `Invalid SHA-256 for ${file.filename}`);
  assert.equal(file.hash_algorithm, 'SHA-256');
  assert.equal(file.verification_status, 'HASH_COMPUTED_FROM_ORIGINAL_BYTES');
  assert.ok(file.file_size_bytes > 0);
  assert.ok(file.image_width > 0 && file.image_height > 0);
  assert.ok(fixture.offices.some(office => office.office_code === file.office_code));
}

const sum = key => fixture.offices.reduce((total, office) => total + office[key], 0);
assert.equal(sum('total_intal'), 32125);
assert.equal(sum('penerbitan'), 25425);
assert.equal(sum('perpanjangan'), 3025);
assert.equal(sum('alih_status'), 542);
assert.equal(sum('lain_lain'), 3133);
assert.equal(sum('pnbp_current'), 10975600000);
assert.equal(sum('total_intal_previous'), 37252);
assert.equal(sum('pnbp_previous'), 11049150000);

for (const office of fixture.offices) {
  assert.equal(
    office.total_intal,
    office.penerbitan + office.perpanjangan + office.alih_status + office.lain_lain,
    `Service group reconciliation failed for ${office.office_code}`
  );
}

for (const office of fixture.offices) {
  assert.equal(office.pnbp_calculated_difference, office.pnbp_current - office.pnbp_previous);
  if (office.pnbp_previous === 0) {
    assert.equal(office.pnbp_calculated_growth_percent, null);
    assert.equal(office.pnbp_calculation_state, 'BASELINE_ZERO');
  } else {
    const expected = Math.round(((office.pnbp_current - office.pnbp_previous) / office.pnbp_previous) * 10000) / 100;
    assert.equal(office.pnbp_calculated_growth_percent, expected);
    assert.equal(office.pnbp_calculation_state, 'CALCULATED');
  }
}

const garut = fixture.offices.find(x => x.office_code === 'GARUT');
assert.equal(garut.pnbp_previous, 0, 'Garut zero baseline must remain explicit');
assert.equal(garut.pnbp_calculated_growth_percent, null);
assert.equal(fixture.aggregate_checks.pnbp_calculated_difference, -73550000);
assert.equal(fixture.aggregate_checks.pnbp_calculated_growth_percent, -0.67);
assert.equal(fixture.aggregate_checks.status, 'REVIEW_REQUIRED_BEFORE_APPROVAL');

assert.equal(fixture.geographic_values.length, 121);
assert.equal(fixture.geographic_extraction_summary.office_count, 10);
assert.equal(fixture.geographic_extraction_summary.residual_row_count, 10);
assert.equal(fixture.geographic_extraction_summary.unreadable_value_count, 7);
assert.ok(fixture.geographic_values.every(row => row.review_status === 'NEEDS_HUMAN_REVIEW'));
assert.ok(fixture.geographic_values.filter(row => row.row_type === 'RESIDUAL')
  .every(row => row.official_area_code === null && row.displayed_rank === null));
assert.ok(fixture.geographic_values.filter(row => row.observed_state === 'UNREADABLE')
  .every(row => row.numeric_value === null), 'Unreadable values must not be coerced to zero');

console.log('Kanwil monthly screenshot review fixture: PASS');
