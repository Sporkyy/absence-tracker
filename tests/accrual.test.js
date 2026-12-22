import { createReferencePlan as createPlan } from './reference-plan.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectYear, datesBetween, parseSaved } from '../src/lib/planner.js';
import {
  monthlyAccrual,
  serviceAt,
  tierMonth,
  validateEmployment,
  normalizeEmployment,
  accrualTiers,
} from '../src/lib/accrual.js';

// These rates are test examples, not an employer policy.
const employment = {
  hireMonth: '2021-11',
  effective: 'anniversary',
  tiers: [
    { years: 0, hours: 12 },
    { years: 5, hours: 14 },
    { years: 10, hours: 16 },
  ],
};

test('completed service counts change in the hire month, including January boundaries', () => {
  assert.deepEqual(serviceAt('2021-11', '2026-10'), { years: 4, months: 11 });
  assert.deepEqual(serviceAt('2021-11', '2026-11'), { years: 5, months: 0 });
  assert.deepEqual(serviceAt('2021-11', '2027-01'), { years: 5, months: 2 });
  assert.equal(serviceAt('2028-01', '2027-12'), null);
});

test('tier calendar dates are based on hire month and fixed anniversary timing', () => {
  assert.equal(tierMonth(employment, 5), '2026-11');
  assert.equal(
    tierMonth(
      { ...employment, hireMonth: '2020-12', effective: 'following' },
      5,
    ),
    '2025-12',
  );
  assert.equal(
    tierMonth({ ...employment, effective: 'following' }, 0),
    '2021-11',
  );
});

test('monthly rates change at the anniversary and remain zero before hire', () => {
  assert.equal(monthlyAccrual(12, employment, '2021-10'), 0);
  assert.equal(monthlyAccrual(12, employment, '2021-11'), 12);
  assert.equal(monthlyAccrual(12, employment, '2026-10'), 12);
  assert.equal(monthlyAccrual(12, employment, '2026-11'), 14);
  assert.equal(monthlyAccrual(12, employment, '2031-11'), 16);
  assert.equal(monthlyAccrual(13, null, '2026-11'), 13);
});

test('legacy following-month choices cannot delay the anniversary increase', () => {
  const profile = {
    ...employment,
    hireMonth: '2021-12',
    effective: 'following',
  };
  assert.equal(monthlyAccrual(12, profile, '2026-12'), 14);
  assert.equal(monthlyAccrual(12, profile, '2027-01'), 14);
});

test('fiscal projections use monthly rates and preserve existing entries', () => {
  const plan = createPlan(2027);
  const before = JSON.stringify(plan);
  const months = projectYear(plan, employment);
  assert.deepEqual(
    months.map(month => month.accrual),
    [12, 12, 12, 12, 14, 14, 14, 14, 14, 14, 14, 14],
  );
  assert.equal(
    months.reduce((sum, month) => sum + month.accrual, 0),
    160,
  );
  assert.equal(months[11].closing, 91);
  assert.equal(JSON.stringify(plan), before);
  assert.equal(projectYear(createPlan(2028), employment)[0].accrual, 14);
});

test('fractional rates and a hire within the fiscal year are supported', () => {
  const profile = {
    hireMonth: '2027-01',
    effective: 'anniversary',
    tiers: [{ years: 0, hours: 10.5 }],
  };
  const months = projectYear(createPlan(2027), profile);
  assert.deepEqual(
    months.map(month => month.accrual),
    [0, 0, 0, 0, 0, 0, 10.5, 10.5, 10.5, 10.5, 10.5, 10.5],
  );
  assert.equal(months[11].closing, -6);
});

test('employment validation rejects invalid months, missing starting rates, and ambiguous tiers', () => {
  assert.equal(validateEmployment(null), true);
  assert.equal(validateEmployment(employment), true);
  for (const hireMonth of ['2021-13', '2021-00', '2021-1', '', null]) {
    assert.equal(validateEmployment({ ...employment, hireMonth }), false);
  }
  for (const tiers of [
    [],
    [{ years: 5, hours: 12 }],
    [{ years: 0, hours: -1 }],
    [{ years: 0, hours: null }],
    [
      { years: 0, hours: 12 },
      { years: 0, hours: 14 },
    ],
    [
      { years: 0, hours: 12 },
      { years: 1.5, hours: 14 },
    ],
  ]) {
    assert.equal(validateEmployment({ ...employment, tiers }), false);
  }
  assert.equal(
    validateEmployment({ ...employment, effective: 'unknown' }),
    false,
  );
});

test('Mercer staff allowances convert annual days into monthly hours at 0, 4, 7, and the tenth anniversary', () => {
  const profile = {
    hireMonth: '2016-11',
    category: 'exempt',
    finalTierYears: 10,
    effective: 'anniversary',
  };
  assert.equal(validateEmployment(profile), true);
  assert.deepEqual(
    accrualTiers(profile).map(tier => tier.annualDays),
    [12, 15, 18, 22],
  );
  assert.deepEqual(
    accrualTiers(profile).map(tier => tier.years),
    [0, 4, 7, 10],
  );
  assert.equal(monthlyAccrual(12, profile, '2020-11'), 10);
  assert.equal(monthlyAccrual(12, profile, '2023-11'), 12);
  assert.equal(monthlyAccrual(12, profile, '2026-11'), (22 * 8) / 12);
  assert.equal(monthlyAccrual(12, profile, '2026-11', 7.5), (22 * 7.5) / 12);
  const classified = { ...profile, category: 'nonexempt' };
  assert.deepEqual(
    accrualTiers(classified).map(tier => tier.annualDays),
    [10, 12, 15, 18],
  );
  assert.equal(monthlyAccrual(12, classified, '2026-11'), 12);
  assert.ok(
    Math.abs(
      projectYear({ ...createPlan(2028), entries: {} }, profile).reduce(
        (sum, month) => sum + month.accrual,
        0,
      ) - 176,
    ) < 1e-9,
  );
});

test('invalid saved rules stay rejected and legacy choices adopt the fixed rules', () => {
  const profile = {
    hireMonth: '2016-11',
    category: 'exempt',
    finalTierYears: '',
    effective: '',
  };
  assert.equal(validateEmployment(profile), false);
  assert.equal(
    validateEmployment({ ...profile, effective: 'anniversary' }),
    false,
  );
  assert.equal(
    validateEmployment({
      ...profile,
      effective: 'anniversary',
      finalTierYears: 10,
    }),
    true,
  );
  assert.equal(
    validateEmployment({
      ...profile,
      effective: 'following',
      finalTierYears: 11,
    }),
    true,
  );
  assert.equal(
    monthlyAccrual(
      12,
      { ...profile, effective: 'following', finalTierYears: 11 },
      '2026-11',
    ),
    (22 * 8) / 12,
  );
  const saved = {
    year: 2027,
    plans: { 2027: createPlan(2027) },
    employment: { ...profile, effective: 'following', finalTierYears: 11 },
  };
  const restored = parseSaved(JSON.stringify(saved));
  assert.equal(restored.employment.effective, 'anniversary');
  assert.equal(restored.employment.finalTierYears, 10);
  assert.deepEqual(restored.plans, saved.plans);
});

test('spending an exact annual allowance does not create a floating-point overdraft', () => {
  const profile = {
    hireMonth: '2016-11',
    category: 'exempt',
    finalTierYears: 10,
    effective: 'anniversary',
  };
  const plan = { ...createPlan(2028), opening: 0, entries: {} };
  for (const date of datesBetween('2028-06-01', '2028-06-30'))
    plan.entries[date] = { type: 'pto', hours: 8, note: '' };
  assert.equal(Object.keys(plan.entries).length, 22);
  assert.equal(projectYear(plan, profile)[11].closing, 0);
});

test('FY2019 spreadsheet locks the tenth-anniversary increase into January', () => {
  const profile = {
    hireMonth: '2009-01',
    category: 'nonexempt',
    effective: 'following',
    finalTierYears: 11,
  };
  const plan = {
    year: 2019,
    opening: 117,
    accrual: 10,
    dayHours: 8,
    entries: {},
  };
  for (const [start, end] of [
    ['2018-09-04', '2018-09-07'],
    ['2018-11-26', '2018-11-30'],
    ['2019-01-02', '2019-01-04'],
    ['2019-05-28', '2019-05-31'],
    ['2019-06-24', '2019-06-28'],
  ]) {
    for (const key of datesBetween(start, end))
      plan.entries[key] = { type: 'pto', hours: 8, note: '' };
  }
  const months = projectYear(plan, profile);
  assert.deepEqual(
    months.map(m => m.accrual),
    [10, 10, 10, 10, 10, 10, 12, 12, 12, 12, 12, 12],
  );
  assert.deepEqual(
    months.map(m => m.closing),
    [127, 137, 115, 125, 95, 105, 93, 105, 117, 129, 109, 81],
  );
});

test('invalid or empty hire month yields zero accrual rather than the top tier', () => {
  const profile = {
    hireMonth: '',
    category: 'custom',
    effective: 'anniversary',
    tiers: [
      { years: 0, hours: 10 },
      { years: 5, hours: 15 },
    ],
  };
  assert.equal(monthlyAccrual(12, profile, '2026-11'), 0);
  assert.equal(
    monthlyAccrual(12, { ...profile, hireMonth: 'bad' }, '2026-11'),
    0,
  );
});

test('normalizeEmployment drops stale custom tiers from Mercer presets', () => {
  const stale = {
    hireMonth: '2016-11',
    category: 'exempt',
    effective: 'following',
    finalTierYears: 11,
    tiers: [{ years: 0, hours: 99 }],
  };
  const normalized = normalizeEmployment(stale);
  assert.equal(normalized.effective, 'anniversary');
  assert.equal(normalized.finalTierYears, 10);
  assert.equal('tiers' in normalized, false);
  const custom = {
    hireMonth: '2020-01',
    category: 'custom',
    effective: 'anniversary',
    finalTierYears: 10,
    tiers: [{ years: 0, hours: 11 }],
  };
  assert.deepEqual(normalizeEmployment(custom).tiers, [
    { years: 0, hours: 11 },
  ]);
});
