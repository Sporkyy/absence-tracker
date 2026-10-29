import {
  datesBetween,
  updateEntries,
  createPlan as freshPlan,
} from "../src/lib/planner.js";

// Original spreadsheet fixture, retained to test legacy saved plans.
export function createReferencePlan(year) {
  const plan = { year, opening: 91, accrual: 12, dayHours: 8, entries: {} };
  if (year !== 2027) return { ...freshPlan(year), opening: 0 };
  const holidays = {
    "2026-07-03": "Independence Day (observed)",
    "2026-09-07": "Labor Day",
    "2026-11-26": "Thanksgiving",
    "2026-11-27": "Thanksgiving break",
    "2026-12-23": "Winter break",
    "2026-12-24": "Winter break",
    "2026-12-25": "Winter break",
    "2026-12-28": "Winter break",
    "2026-12-29": "Winter break",
    "2026-12-30": "Winter break",
    "2026-12-31": "Winter break",
    "2027-01-01": "New Year’s Day",
    "2027-01-18": "Martin Luther King Jr. Day",
    "2027-03-26": "Good Friday",
    "2027-05-31": "Memorial Day",
  };
  for (const [key, note] of Object.entries(holidays))
    plan.entries[key] = { type: "holiday", hours: 0, note };
  for (const [start, end] of [
    ["2026-11-30", "2026-12-04"],
    ["2027-01-04", "2027-01-08"],
    ["2027-01-19", "2027-01-19"],
    ["2027-03-22", "2027-03-25"],
    ["2027-03-29", "2027-03-29"],
    ["2027-06-01", "2027-06-04"],
  ]) {
    plan.entries = updateEntries(plan.entries, datesBetween(start, end), {
      type: "pto",
      hours: 8,
      note: "",
    });
  }
  return plan;
}
