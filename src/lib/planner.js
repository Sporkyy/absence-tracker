import { monthlyAccrual, validateEmployment } from "./accrual.js";

export const STORAGE_KEY = "absence-planner-v1";
export const weekdays = ["M", "T", "W", "T", "F", "S", "S"];
export const dateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const parseDate = (key) => new Date(`${key}T12:00:00`);
export const formatDate = (key) =>
  parseDate(key).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
export const fiscalBounds = (year) => ({
  start: `${year - 1}-07-01`,
  end: `${year}-06-30`,
});

export function datesBetween(start, end) {
  const dates = [];
  const current = parseDate(start);
  const last = parseDate(end);
  // Bound iteration even if malformed data reaches this public seam.
  for (let i = 0; current <= last && i < 366; i++) {
    if (current.getDay() !== 0 && current.getDay() !== 6)
      dates.push(dateKey(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}

export function updateEntries(entries, dates, value) {
  const updated = { ...entries };
  for (const key of dates) {
    if (!value) delete updated[key];
    else if (value.type === "holiday" || updated[key]?.type !== "holiday")
      updated[key] = { ...value };
  }
  return updated;
}

export function createPlan(year) {
  const plan = { year, opening: 91, accrual: 12, dayHours: 8, entries: {} };
  if (year !== 2027) return plan;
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

export function projectYear(plan, employment = null) {
  let balance = plan.opening;
  return Array.from({ length: 12 }, (_, index) => {
    const first = new Date(plan.year - 1, 6 + index, 1, 12);
    const count = new Date(
      first.getFullYear(),
      first.getMonth() + 1,
      0,
    ).getDate();
    const days = Array.from({ length: count }, (_, i) => {
      const date = new Date(first.getFullYear(), first.getMonth(), i + 1, 12);
      const key = dateKey(date);
      return {
        key,
        number: i + 1,
        weekend: [0, 6].includes(date.getDay()),
        entry: plan.entries[key],
      };
    });
    const used = days.reduce(
      (total, day) => total + (day.entry?.type === "pto" ? day.entry.hours : 0),
      0,
    );
    const opening = balance;
    const accrual = monthlyAccrual(
      plan.accrual,
      employment,
      dateKey(first).slice(0, 7),
      plan.dayHours,
    );
    balance += accrual - used;
    // Remove machine roundoff around zero without rounding the monthly rates
    const roundoff =
      Number.EPSILON * Math.max(1, Math.abs(opening), accrual, used) * 12;
    if (Math.abs(balance) < roundoff) balance = 0;
    return {
      name: first.toLocaleDateString("en-US", { month: "long" }),
      short: first.toLocaleDateString("en-US", { month: "short" }),
      year: first.getFullYear(),
      offset: (first.getDay() + 6) % 7,
      days,
      accrual,
      used,
      opening,
      closing: balance,
    };
  });
}

export function validatePlan(plan) {
  if (
    !plan ||
    !Number.isInteger(plan.year) ||
    plan.year < 2000 ||
    plan.year > 2100
  )
    return false;
  if (
    !Number.isFinite(plan.opening) ||
    plan.opening < 0 ||
    !Number.isFinite(plan.accrual) ||
    plan.accrual < 0
  )
    return false;
  if (
    !Number.isFinite(plan.dayHours) ||
    plan.dayHours <= 0 ||
    plan.dayHours > 24
  )
    return false;
  if (
    !plan.entries ||
    typeof plan.entries !== "object" ||
    Array.isArray(plan.entries)
  )
    return false;
  const bounds = fiscalBounds(plan.year);
  return Object.entries(plan.entries).every(([key, entry]) => {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(key) ||
      key < bounds.start ||
      key > bounds.end
    )
      return false;
    if (
      Number.isNaN(parseDate(key).valueOf()) ||
      dateKey(parseDate(key)) !== key
    )
      return false;
    return (
      entry &&
      ["pto", "holiday"].includes(entry.type) &&
      Number.isFinite(entry.hours) &&
      entry.hours >= 0 &&
      entry.hours <= 24 &&
      (entry.type !== "pto" || entry.hours > 0) &&
      typeof entry.note === "string"
    );
  });
}

// Read browser storage or an exported backup; null means the text is unusable.
export function parseSaved(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (
    !data ||
    typeof data !== "object" ||
    !Number.isInteger(data.year) ||
    !data.plans ||
    typeof data.plans !== "object" ||
    Array.isArray(data.plans) ||
    !validateEmployment(data.employment) ||
    !Object.values(data.plans).every(validatePlan) ||
    !Object.entries(data.plans).every(
      ([key, value]) => Number(key) === value.year,
    ) ||
    !data.plans[data.year]
  )
    return null;
  return {
    year: data.year,
    plans: data.plans,
    employment: data.employment ?? null,
  };
}
