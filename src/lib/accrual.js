const monthNumber = (month) => {
  if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    return null;
  const [year, index] = month.split("-").map(Number);
  return year * 12 + index - 1;
};

const monthKey = (number) =>
  `${Math.floor(number / 12)}-${String((number % 12) + 1).padStart(2, "0")}`;

export function formatMonth(month) {
  if (monthNumber(month) === null) return "";
  return new Date(`${month}-01T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function serviceAt(hireMonth, month) {
  const hire = monthNumber(hireMonth);
  const current = monthNumber(month);
  if (hire === null || current === null || current < hire) return null;
  const count = current - hire;
  return { years: Math.floor(count / 12), months: count % 12 };
}

export function tierMonth(employment, years) {
  const hire = monthNumber(employment?.hireMonth);
  if (hire === null || !Number.isInteger(years) || years < 0) return "";
  return monthKey(hire + years * 12);
}

export function accrualTiers(employment, dayHours = 8) {
  const category = employment?.category ?? "custom";
  if (category === "custom") return employment?.tiers ?? [];
  const annualDays =
    category === "exempt" ? [12, 15, 18, 22] : [10, 12, 15, 18];
  return [0, 4, 7, 10].map((years, index) => ({
    years,
    annualDays: annualDays[index],
    hours: (annualDays[index] * dayHours) / 12,
  }));
}

export function monthlyAccrual(fallback, employment, month, dayHours = 8) {
  if (!employment) return fallback;
  const tiers = accrualTiers(employment, dayHours);
  let hours = 0;
  for (const tier of tiers) {
    const start = tierMonth(employment, tier.years);
    if (start && month >= start) hours = tier.hours;
  }
  return hours;
}

export function validateEmployment(employment) {
  // Missing data is the existing fixed-rate format
  if (employment == null) return true;
  if (typeof employment !== "object" || Array.isArray(employment)) return false;
  const hire = monthNumber(employment.hireMonth);
  if (hire === null || hire < 1900 * 12 || hire >= 2101 * 12) return false;
  if (!["anniversary", "following"].includes(employment.effective))
    return false;
  const category = employment.category ?? "custom";
  if (!["custom", "exempt", "nonexempt"].includes(category)) return false;
  if (category !== "custom")
    return [10, 11].includes(employment.finalTierYears);
  if (
    !Array.isArray(employment.tiers) ||
    !employment.tiers.length ||
    employment.tiers[0]?.years !== 0
  )
    return false;
  return employment.tiers.every(
    (tier, index) =>
      tier &&
      Number.isInteger(tier.years) &&
      tier.years >= 0 &&
      tier.years <= 150 &&
      (index === 0 || tier.years > employment.tiers[index - 1].years) &&
      Number.isFinite(tier.hours) &&
      tier.hours >= 0,
  );
}

// Keep the existing storage shape while applying the confirmed service rules.
export function normalizeEmployment(employment) {
  if (employment == null) return null;
  const normalized = {
    ...employment,
    effective: "anniversary",
    finalTierYears: 10,
  };
  if ((normalized.category ?? "custom") !== "custom") delete normalized.tiers;
  return normalized;
}
