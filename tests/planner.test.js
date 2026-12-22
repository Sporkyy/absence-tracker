import { createReferencePlan as createPlan } from "./reference-plan.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultFiscalYear,
  projectYear,
  datesBetween,
  updateEntries,
  validatePlan,
  parseSaved,
} from "../src/lib/planner.js";

test("FY27 reproduces the screenshot balances and PTO totals", () => {
  const months = projectYear(createPlan(2027));
  assert.deepEqual(
    months.map((m) => m.used),
    [0, 0, 0, 0, 8, 32, 48, 0, 40, 0, 0, 32],
  );
  assert.deepEqual(
    months.map((m) => m.closing),
    [103, 115, 127, 139, 143, 123, 87, 99, 71, 83, 95, 75],
  );
  assert.equal(months[9].opening, 71);
});

test("date ranges cross year boundaries and exclude weekends", () => {
  assert.deepEqual(datesBetween("2026-12-31", "2027-01-04"), [
    "2026-12-31",
    "2027-01-01",
    "2027-01-04",
  ]);
  assert.deepEqual(datesBetween("2027-01-05", "2027-01-04"), []);
});

test("PTO range preserves holidays, supports partial days, and propagates balances", () => {
  const plan = createPlan(2027);
  const entries = updateEntries(plan.entries, ["2026-07-02", "2026-07-03"], {
    type: "pto",
    hours: 4,
    note: "Long weekend",
  });
  assert.equal(entries["2026-07-03"].type, "holiday");
  assert.equal(projectYear({ ...plan, entries })[11].closing, 71);
  const cleared = updateEntries(entries, ["2026-07-02"], null);
  assert.equal(projectYear({ ...plan, entries: cleared })[11].closing, 75);
});

test("calendar includes leap day and correctly aligns Monday first", () => {
  const feb = projectYear(createPlan(2028))[7];
  assert.equal(feb.days.length, 29);
  assert.equal(feb.offset, 1);
  assert.equal(feb.days[28].key, "2028-02-29");
});

test("overdrawn balances stay visible and other fiscal years have no personal PTO", () => {
  const plan = createPlan(2028);
  assert.ok(
    Object.values(plan.entries).every((entry) => entry.type === "holiday"),
  );
  plan.opening = 0;
  plan.accrual = 0;
  plan.entries["2027-07-01"] = { type: "pto", hours: 8, note: "" };
  assert.equal(projectYear(plan)[11].closing, -8);
});

test("stored plans are validated before use", () => {
  assert.equal(validatePlan(createPlan(2027)), true);
  assert.equal(validatePlan({ ...createPlan(2027), opening: "91" }), false);
  assert.equal(
    validatePlan({
      ...createPlan(2027),
      entries: { "2026-07-01": { type: "pto", hours: -8 } },
    }),
    false,
  );
});

test("saved data and backups parse only when every plan is valid", () => {
  const plans = { 2027: createPlan(2027), 2028: createPlan(2028) };
  // Plans saved before service-based accrual have no employment field
  assert.deepEqual(parseSaved(JSON.stringify({ year: 2028, plans })), {
    year: 2028,
    plans,
    employment: null,
  });
  for (const text of [
    "not json",
    "null",
    "[]",
    JSON.stringify({ year: "2027", plans }),
    JSON.stringify({ year: 2029, plans }),
    JSON.stringify({ year: 2027, plans: [createPlan(2027)] }),
    JSON.stringify({ year: 2027, plans: { 2028: createPlan(2027) } }),
    JSON.stringify({ year: 2027, plans: { "02027": createPlan(2027) } }),
    JSON.stringify({ year: 2027, plans: { " 2027 ": createPlan(2027) } }),
    JSON.stringify({ year: 2027, plans, employment: { hireMonth: "2020" } }),
  ])
    assert.equal(parseSaved(text), null, text);
});

test("defaultFiscalYear flips on July 1 and clamps to supported bounds", () => {
  assert.equal(defaultFiscalYear(new Date("2027-06-30T12:00:00")), 2027);
  assert.equal(defaultFiscalYear(new Date("2027-07-01T12:00:00")), 2028);
  assert.equal(defaultFiscalYear(new Date("1995-01-15T12:00:00")), 2001);
  assert.equal(defaultFiscalYear(new Date("2150-08-01T12:00:00")), 2100);
});

test("validatePlan rejects fiscal year 2000 below the UI floor", () => {
  assert.equal(validatePlan({ ...createPlan(2027), year: 2000 }), false);
});
