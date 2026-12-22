import { test, expect } from "@playwright/test";

test("fresh years require a balance, preserve saved years, and allow impromptu holidays", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-28T12:00:00"));
  await page.goto("/");
  await expect(page.locator(".blue-text")).toHaveText("0hrs");
  await expect(page.locator(".remaining .stat-value")).toContainText("Pending");
  await page.getByRole("button", { name: "Set starting balance" }).click();
  const balance = page.getByLabel("Opening balance in July (hours)");
  await expect(balance).toHaveValue("");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await balance.fill("40");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("184hrs");
  await page
    .getByRole("button", { name: "Plan time off", exact: true })
    .click();
  await page
    .getByRole("radio", { name: "Impromptu Holiday", exact: true })
    .check();
  await page.getByLabel("From", { exact: true }).fill("2026-07-02");
  await page.getByLabel("Through", { exact: true }).fill("2026-07-02");
  await page
    .getByPlaceholder("Impromptu Holiday name")
    .fill("Faculty (and Staff) Appreciation Day");
  await page.getByRole("button", { name: "Save Impromptu Holiday" }).click();
  await expect(
    page.getByRole("button", { name: /July 2, 2026, holiday, Faculty/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next fiscal year" }).click();
  await expect(page.locator(".remaining .stat-value")).toContainText("Pending");
  await page.getByRole("button", { name: "Set starting balance" }).click();
  await expect(balance).toHaveValue("");
  await balance.fill("0");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("144hrs");
  await page.getByRole("button", { name: "Previous fiscal year" }).click();
  await page.reload();
  await expect(page.locator(".remaining .stat-value")).toHaveText("184hrs");
});

for (const theme of ["light", "dark"]) {
  for (const width of [1440, 390]) {
    test(`calendar year groups in ${theme} at ${width}px`, async ({
      page,
    }, testInfo) => {
      await page.clock.setFixedTime(new Date("2026-10-28T12:00:00"));
      await page.setViewportSize({ width, height: 1100 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/");
      const groups = page.locator('th[scope="rowgroup"]');
      await expect(groups).toHaveText(["2026", "2027"]);
      for (const group of await groups.all()) {
        await expect(group).toHaveAttribute("rowspan", "6");
        expect((await group.boundingBox()).height).toBeGreaterThan(300);
      }
      await expect(page.locator(".month-year")).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.locator(".calendar-scroll").evaluate((el) => {
        el.scrollLeft = 150;
      });
      await expect(groups.first()).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath("calendar.png"),
        fullPage: true,
      });
    });
  }
}

test("pending balances do not show negative styling and scheduled holidays use paid holiday labels", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-10-28T12:00:00"));
  await page.goto("/");
  await page
    .getByRole("button", { name: "July 2, 2026, no time off", exact: true })
    .click();
  await page.getByLabel("Hours per workday").fill("24");
  await page.getByRole("button", { name: "Save time off" }).click();
  await expect(page.locator(".remaining .stat-value")).toHaveText("Pending");
  await expect(page.locator(".remaining .stat-value")).not.toHaveClass(
    /negative/,
  );
  await expect(page.locator(".end-balance.negative")).toHaveCount(0);
  await page
    .getByRole("button", { name: /July 3, 2026, holiday/ })
    .click();
  const editor = page.getByRole("dialog", { name: "Edit your day." });
  await expect(
    editor.getByRole("radio", { name: "Paid holiday", exact: true }),
  ).toBeChecked();
  await expect(
    editor.getByRole("button", { name: "Save holiday", exact: true }),
  ).toBeVisible();
});
