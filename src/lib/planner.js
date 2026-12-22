import {
  monthlyAccrual,
  validateEmployment,
  normalizeEmployment,
} from "./accrual.js";

export const STORAGE_KEY = "absence-planner-v1";
export const MIN_YEAR = 2001;
export const MAX_YEAR = 2100;
export const weekdays = ["M", "T", "W", "T", "F", "S", "S"];

export function defaultFiscalYear(date = new Date()) {
  const year =
    date.getMonth() >= 6 ? date.getFullYear() + 1 : date.getFullYear();
  return Math.min(MAX_YEAR, Math.max(MIN_YEAR, year));
}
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
  return {
    year,
    opening: null,
    accrual: 12,
    dayHours: 8,
    entries: holidayEntries(year),
  };
}

// Recurring planning dates follow the supplied Mercer 2026 to 2030 schedule.
// Dates outside that publication are estimates and remain editable.
export function holidayEntries(fiscalYear) {
  const entries = {};
  const bounds = fiscalBounds(fiscalYear);
  const add = (date, note) => {
    const key = dateKey(date);
    if (key >= bounds.start && key <= bounds.end)
      entries[key] = { type: "holiday", hours: 0, note };
  };
  const observed = (date) => {
    if (date.getDay() === 6) date.setDate(date.getDate() - 1);
    else if (date.getDay() === 0) date.setDate(date.getDate() + 1);
    return date;
  };
  const nth = (year, month, weekday, occurrence) => {
    const date = new Date(year, month, 1, 12);
    date.setDate(
      1 + ((weekday - date.getDay() + 7) % 7) + 7 * (occurrence - 1),
    );
    return date;
  };
  for (const year of [fiscalYear - 1, fiscalYear, fiscalYear + 1]) {
    add(observed(new Date(year, 0, 1, 12)), "New Year's Day");
    add(nth(year, 0, 1, 3), "Martin Luther King's Birthday");
    // Gregorian Easter computus; Good Friday is two days before Easter.
    const a = year % 19,
      b = Math.floor(year / 100),
      c = year % 100;
    const d = Math.floor(b / 4),
      e = b % 4,
      f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4),
      k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const easter = h + l - 7 * m + 114;
    add(
      new Date(year, Math.floor(easter / 31) - 1, (easter % 31) - 1, 12),
      "Good Friday",
    );
    const memorial = new Date(year, 4, 31, 12);
    memorial.setDate(31 - ((memorial.getDay() + 6) % 7));
    add(memorial, "Memorial Day");
    add(observed(new Date(year, 6, 4, 12)), "Independence Day");
    add(nth(year, 8, 1, 1), "Labor Day");
    const thanksgiving = nth(year, 10, 4, 4);
    add(thanksgiving, "Thanksgiving Day");
    thanksgiving.setDate(thanksgiving.getDate() + 1);
    add(thanksgiving, "Thanksgiving Day");
    const christmas = observed(new Date(year, 11, 25, 12));
    const eve = new Date(christmas);
    do {
      eve.setDate(eve.getDate() - 1);
    } while ([0, 6].includes(eve.getDay()));
    const start = observed(new Date(year, 11, 23, 12));
    const end = new Date(year, 11, 31, 12);
    for (const key of datesBetween(dateKey(start), dateKey(end)))
      add(
        parseDate(key),
        key <= dateKey(eve) ? "Christmas Eve" : "Christmas Day",
      );
  }
  return entries;
}

export function projectYear(plan, employment = null) {
  let balance = plan.opening ?? 0;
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
    plan.year < MIN_YEAR ||
    plan.year > MAX_YEAR
  )
    return false;
  if (
    plan.opening !== null &&
    (!Number.isFinite(plan.opening) || plan.opening < 0)
  )
    return false;
  if (!Number.isFinite(plan.accrual) || plan.accrual < 0) return false;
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
      ([key, value]) => key === String(value.year),
    ) ||
    !Object.hasOwn(data.plans, String(data.year))
  )
    return null;
  return {
    year: data.year,
    plans: data.plans,
    employment: normalizeEmployment(data.employment),
  };
}
