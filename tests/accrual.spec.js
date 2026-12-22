import { createReferencePlan as createPlan } from "./reference-plan.js";
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { STORAGE_KEY } from "../src/lib/planner.js";

async function openServiceSettings(page) {
  await page
    .getByRole("button", { name: "Plan settings", exact: true })
    .click();
  const settings = page.getByRole("dialog", { name: "Your plan, your pace." });
  await settings.getByLabel("Use service-based accrual").check();
  return settings;
}

test("hire month drives service counts, monthly earnings, and fiscal-year projections", async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date("2026-10-28T12:00:00"));
  // Load the original storage shape, without service data
  await page.addInitScript(
    ({ key, plan }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(
          key,
          JSON.stringify({ year: 2027, plans: { 2027: plan } }),
        );
    },
    { key: STORAGE_KEY, plan: createPlan(2027) },
  );
  await page.goto("/");
  await expect(page.locator(".remaining .stat-value")).toHaveText("75hrs");
  const settings = await openServiceSettings(page);
  await settings.getByLabel("Hire month and year").fill("2021-11");
  await expect(settings.locator(".tenure-summary")).toContainText(
    "4 years, 11 months",
  );
  await settings.getByRole("button", { name: "Add service level" }).click();
  await settings.getByLabel("Level 2 years of service").fill("5");
  await settings.getByLabel("Level 2 monthly hours").fill("14");
  await expect(settings.locator(".milestone-month").nth(1)).toHaveText(
    "November 2026",
  );
  await settings.getByRole("button", { name: "Save settings" }).click();
  await expect(
    page.locator(".summary .stat").nth(1).locator(".stat-value"),
  ).toHaveText("160hrs");
  await expect(page.locator(".remaining .stat-value")).toHaveText("91hrs");
  await expect(
    page.locator(".calendar-table tbody tr").nth(3).locator(".earned-balance"),
  ).toHaveText("12");
  await expect(
    page.locator(".calendar-table tbody tr").nth(4).locator(".earned-balance"),
  ).toHaveText("14");
  await page.reload();
  await expect(page.locator(".remaining .stat-value")).toHaveText("91hrs");
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export plan" }).click();
  const download = await downloaded;
  const exported = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(exported.employment.hireMonth).toBe("2021-11");
  expect(exported.employment.tiers).toEqual([
    { years: 0, hours: 12 },
    { years: 5, hours: 14 },
  ]);
  await page.getByRole("button", { name: "Next fiscal year" }).click();
  await expect(
    page.locator(".summary .stat").nth(1).locator(".stat-value"),
  ).toHaveText("168hrs");
  await page.getByRole("button", { name: "Previous fiscal year" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("91hrs");
  await page.screenshot({
    path: testInfo.outputPath("service-calendar.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Plan settings", exact: true })
    .click();
  await settings.getByLabel("Level 2 monthly hours").fill("20");
  await settings.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("91hrs");
  await page
    .getByRole("button", { name: "Plan settings", exact: true })
    .click();
  await settings.getByLabel("Use service-based accrual").uncheck();
  await settings.getByRole("button", { name: "Save settings" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("75hrs");
});

test("policy schedules use fixed rules and render in both themes on mobile", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(
    (plan) =>
      localStorage.setItem(
        "absence-planner-v1",
        JSON.stringify({ year: 2027, plans: { 2027: plan } }),
      ),
    createPlan(2027),
  );
  await page.goto("/");
  await page.setViewportSize({ width: 390, height: 844 });
  const settings = await openServiceSettings(page);
  await settings.getByLabel("Hire month and year").fill("2016-11");
  await settings
    .getByRole("combobox", { name: "Accrual schedule", exact: true })
    .selectOption("exempt");
  await expect(settings.getByRole("combobox")).toHaveCount(1);
  await expect(settings).toContainText(
    "Higher rates begin: In the anniversary month.",
  );
  await expect(settings).toContainText(
    "Final service level begins: At the 10th anniversary.",
  );
  await expect(
    settings.locator(".service-table tbody tr").last(),
  ).toContainText("22 days / year");
  await expect(
    settings.locator(".service-table tbody tr").last(),
  ).toContainText("14.67");
  await expect(settings.locator(".milestone-month").last()).toHaveText(
    "November 2026",
  );
  await page.screenshot({
    path: testInfo.outputPath("service-settings-light.png"),
    fullPage: true,
  });
  await settings.getByRole("button", { name: "Save settings" }).click();
  // Four months at 12h, eight at 22 * 8 / 12h
  await expect(page.locator(".remaining .stat-value")).toHaveText("96.33hrs");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator(".chart-compact").nth(4)).toHaveText("146");
  await page.screenshot({
    path: testInfo.outputPath("fractional-calendar-mobile.png"),
    fullPage: true,
  });
  await page
    .getByRole("combobox", { name: "Color theme" })
    .selectOption("dark");
  await page
    .getByRole("button", { name: "Plan settings", exact: true })
    .click();
  await expect(settings.locator(".milestone-month").last()).toHaveText(
    "November 2026",
  );
  await settings.locator(".service-table").scrollIntoViewIfNeeded();
  await page.screenshot({
    path: testInfo.outputPath("service-settings-dark.png"),
    fullPage: true,
  });
  expect(
    await settings.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await settings.getByRole("button", { name: "Save settings" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("96.33hrs");
  expect(errors).toEqual([]);
});

test("saved and imported legacy boundaries adopt the confirmed fixed settings", async ({
  page,
}) => {
  const plan = createPlan(2027);
  const legacy = {
    year: 2027,
    plans: { 2027: plan },
    employment: {
      hireMonth: "2016-11",
      category: "exempt",
      effective: "following",
      finalTierYears: 11,
    },
  };
  await page.addInitScript((saved) => {
    if (!localStorage.getItem("absence-planner-v1"))
      localStorage.setItem("absence-planner-v1", JSON.stringify(saved));
  }, legacy);
  await page.goto("/");
  await expect(page.locator(".remaining .stat-value")).toHaveText("96.33hrs");
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("absence-planner-v1")).employment,
      ),
    )
    .toMatchObject({ effective: "anniversary", finalTierYears: 10 });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Import plan backup").setInputFiles({
    name: "legacy.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(legacy)),
  });
  const settings = await openServiceSettings(page);
  await expect(settings.getByRole("combobox")).toHaveCount(1);
  await expect(settings.locator(".milestone-month").last()).toHaveText(
    "November 2026",
  );
  await settings.getByRole("button", { name: "Save settings" }).click();
  await page.reload();
  await expect(page.locator(".remaining .stat-value")).toHaveText("96.33hrs");
});

test("switching a saved Mercer preset to custom seeds levels without crashing", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const saved = {
    year: 2027,
    plans: { 2027: createPlan(2027) },
    employment: {
      hireMonth: "2016-11",
      category: "exempt",
      effective: "anniversary",
      finalTierYears: 10,
    },
  };
  await page.addInitScript((data) => {
    if (!localStorage.getItem("absence-planner-v1"))
      localStorage.setItem("absence-planner-v1", JSON.stringify(data));
  }, saved);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Plan settings", exact: true })
    .click();
  const settings = page.getByRole("dialog", { name: "Your plan, your pace." });
  await settings
    .getByRole("combobox", { name: "Accrual schedule", exact: true })
    .selectOption("custom");
  await expect(settings.locator(".service-table tbody tr")).toHaveCount(4);
  await settings.getByRole("button", { name: "Add service level" }).click();
  await expect(settings.locator(".service-table tbody tr")).toHaveCount(5);
  await expect(settings.getByLabel("Level 5 years of service")).toHaveValue(
    "11",
  );
  expect(errors).toEqual([]);
});
