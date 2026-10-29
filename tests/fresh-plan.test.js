import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createPlan,
  holidayEntries,
  validatePlan,
  parseSaved,
  datesBetween,
  projectYear,
} from "../src/lib/planner.js";

test("every fresh fiscal year requires its own starting balance and has only holidays", () => {
  for (const year of [2001, 2026, 2027, 2028, 2100]) {
    const plan = createPlan(year);
    assert.equal(plan.opening, null);
    assert.equal(plan.accrual, 12);
    assert.equal(plan.dayHours, 8);
    assert.ok(
      Object.values(plan.entries).every(
        (entry) => entry.type === "holiday" && entry.hours === 0,
      ),
    );
    assert.ok(validatePlan(plan));
    assert.equal(
      parseSaved(JSON.stringify({ year, plans: { [year]: plan } })).plans[year]
        .opening,
      null,
    );
    plan.opening = 0;
    assert.equal(projectYear(plan)[11].closing, 144);
  }
});

test("published Mercer holidays match highlighted 2026 to 2030 calendar dates", () => {
  const published = {
    2026: [
      "01-01",
      "01-19",
      "04-03",
      "05-25",
      "07-03",
      "09-07",
      "11-26",
      "11-27",
    ],
    2027: [
      "01-01",
      "01-18",
      "03-26",
      "05-31",
      "07-05",
      "09-06",
      "11-25",
      "11-26",
    ],
    2028: ["01-17", "04-14", "05-29", "07-04", "09-04", "11-23", "11-24"],
    2029: [
      "01-01",
      "01-15",
      "03-30",
      "05-28",
      "07-04",
      "09-03",
      "11-22",
      "11-23",
    ],
    2030: [
      "01-01",
      "01-21",
      "04-19",
      "05-27",
      "07-04",
      "09-02",
      "11-28",
      "11-29",
    ],
  };
  const christmasStarts = {
    2026: "23",
    2027: "23",
    2028: "22",
    2029: "24",
    2030: "23",
  };
  for (const [year, dates] of Object.entries(published)) {
    const entries = { ...holidayEntries(+year), ...holidayEntries(+year + 1) };
    const expected = [
      ...dates.map((date) => `${year}-${date}`),
      ...datesBetween(`${year}-12-${christmasStarts[year]}`, `${year}-12-31`),
    ];
    assert.deepEqual(
      Object.keys(entries)
        .filter((key) => key.startsWith(year))
        .sort(),
      expected.sort(),
      year,
    );
  }
  const entries = holidayEntries(2027);
  assert.equal(entries["2027-01-18"].note, "Martin Luther King's Birthday");
  assert.equal(entries["2026-11-27"].note, "Thanksgiving Day");
  assert.equal(entries["2026-12-24"].note, "Christmas Eve");
  assert.equal(entries["2026-12-25"].note, "Christmas Day");
});
