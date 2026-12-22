import { createReferencePlan as createPlan } from "./reference-plan.js";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { STORAGE_KEY } from "../src/lib/planner.js";

test("invalid saved state shows a recovery notice without overwriting it", async ({
  page,
}) => {
  const saved = JSON.stringify({
    year: "2027",
    plans: { 2027: createPlan(2027) },
  });
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    { key: STORAGE_KEY, value: saved },
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "Saved data could not be loaded",
  );
  await expect(page.locator(".remaining .stat-value")).toHaveText("Pending");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY),
  ).toBe(saved);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download saved data" }).click();
  const download = await downloadEvent;
  expect(await readFile(await download.path(), "utf8")).toBe(saved);
});

test("importing a backup validates it, asks first, and replaces saved plans", async ({
  page,
}) => {
  await page.addInitScript(
    ({ key, value }) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, value);
        sessionStorage.setItem("seeded", "yes");
      }
    },
    { key: STORAGE_KEY, value: "{" },
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "Saved data could not be loaded",
  );
  const input = page.getByLabel("Import plan backup");
  await input.setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ year: 2027, plans: {} })),
  });
  await expect(
    page.getByRole("alert").filter({ hasText: "broken.json is not a valid" }),
  ).toBeVisible();
  const plan = createPlan(2028);
  plan.opening = 40;
  plan.entries["2027-07-01"] = { type: "pto", hours: 8, note: "" };
  const backup = {
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ year: 2028, plans: { 2028: plan } })),
  };
  page.once("dialog", (dialog) => dialog.dismiss());
  await input.setInputFiles(backup);
  await expect(page.locator(".year-tag")).toHaveText("FY27");
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("will be overwritten");
    dialog.accept();
  });
  await input.setInputFiles(backup);
  await expect(page.locator(".year-tag")).toHaveText("FY28");
  await expect(page.locator(".remaining .stat-value")).toHaveText("176hrs");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".remaining .stat-value")).toHaveText("176hrs");
});

test("plans saved in another tab are adopted instead of overwritten", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const second = await context.newPage();
  await second.goto("/");
  await page
    .getByRole("button", { name: "July 2, 2026, no time off", exact: true })
    .click();
  await page.getByRole("button", { name: "Save time off" }).click();
  await expect(second.locator(".remaining .stat-value")).toHaveText("67hrs");
  await second
    .getByRole("button", { name: "July 1, 2026, no time off", exact: true })
    .click();
  await second.getByRole("button", { name: "Save time off" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("59hrs");
  await page.reload();
  await expect(page.locator(".remaining .stat-value")).toHaveText("59hrs");
  await second.close();
});

test("settings accept balances that are not quarter-hour multiples", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Plan settings", exact: true })
    .click();
  await page.getByLabel("Opening balance in July (hours)").fill("45.33");
  await page.getByLabel("Monthly accrual (hours)").fill("6.67");
  await page.getByLabel("Hours in a workday").fill("7.6");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  // 45.33 + 12 × 6.67 − 160
  await expect(page.locator(".remaining .stat-value")).toHaveText("-34.63hrs");
});

test("editor accepts non-quarter-hour PTO entries", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "July 2, 2026, no time off", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Edit your day." });
  await editor.getByLabel("Hours per workday").fill("1.33");
  await editor.getByRole("button", { name: "Save time off" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("73.67hrs");
});

test("unreadable tab recovers when another tab imports a valid backup", async ({
  page,
  context,
}) => {
  await page.addInitScript(
    ({ key, value }) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, value);
        sessionStorage.setItem("seeded", "yes");
      }
    },
    { key: STORAGE_KEY, value: "{" },
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "Saved data could not be loaded",
  );
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByRole("alert")).toContainText(
    "Saved data could not be loaded",
  );
  const plan = createPlan(2028);
  plan.opening = 40;
  second.once("dialog", (dialog) => dialog.accept());
  await second.getByLabel("Import plan backup").setInputFiles({
    name: "recovery.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ year: 2028, plans: { 2028: plan } })),
  });
  await expect(second.locator(".remaining .stat-value")).toHaveText("184hrs");
  await expect(page.locator(".remaining .stat-value")).toHaveText("184hrs");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await second.close();
});

test("screenshot plan renders, edits propagate, and changes survive reload", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator(".remaining .stat-value")).toHaveText("75hrs");
  await expect(page.locator(".calendar-table tbody tr")).toHaveCount(12);
  await page.screenshot({
    path: testInfo.outputPath("desktop.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "July 2, 2026, no time off", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Edit your day." });
  await editor.getByLabel("Hours per workday").fill("4");
  await editor.getByLabel("A note for yourself").fill("A slow afternoon");
  await editor.getByRole("button", { name: "Save time off" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("71hrs");
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "July 2, 2026, 4 hours PTO, A slow afternoon",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".remaining .stat-value")).toHaveText("71hrs");
  await page
    .getByRole("button", {
      name: "July 2, 2026, 4 hours PTO, A slow afternoon",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Remove entry" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("75hrs");
  expect(errors).toEqual([]);
});

test("ranges skip weekends and holidays, settings update projections, and years stay separate", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Plan time off", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "A little time away." });
  await editor.getByLabel("From", { exact: true }).fill("2026-07-02");
  await editor.getByLabel("Through", { exact: true }).fill("2026-07-06");
  await editor.getByRole("button", { name: "Save time off" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("59hrs");
  await expect(
    page.getByRole("button", { name: /July 3, 2026, holiday/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Plan settings", exact: true })
    .click();
  await page.getByLabel("Monthly accrual (hours)").fill("13");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("71hrs");
  await page.getByRole("button", { name: "Next fiscal year" }).click();
  await expect(page.locator(".year-tag")).toHaveText("FY28");
  await expect(page.locator(".blue-text")).toHaveText("0hrs");
  await page.getByRole("button", { name: "Previous fiscal year" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("71hrs");
  await page
    .getByRole("button", { name: "Plan settings", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Plan settings", exact: true }),
  ).toBeFocused();
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export plan" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("absence-fy2027.json");
});

test("narrow screens contain calendar scrolling and support day editing", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const scroll = page.getByRole("region", { name: /Fiscal year calendar/ });
  expect(
    await scroll.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("mobile.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Plan time off", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "A little time away." }),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("mobile-editor.png") });
  await page.getByRole("button", { name: "Close time off editor" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

// Exercise existing behavior against an explicitly saved legacy plan.
test.beforeEach(async ({ page }) => {
  await page.addInitScript((plan) => {
    if (!localStorage.getItem("absence-planner-v1"))
      localStorage.setItem(
        "absence-planner-v1",
        JSON.stringify({ year: 2027, plans: { 2027: plan } }),
      );
  }, createPlan(2027));
});
