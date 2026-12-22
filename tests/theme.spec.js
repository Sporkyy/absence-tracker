import { createReferencePlan } from './reference-plan.js';
import { test, expect } from '@playwright/test';

const background = page => page.locator('html');
const darkBackground = 'rgb(21, 23, 30)';
const lightBackground = 'rgb(239, 241, 247)';

const contrastPairs = [
  ['h1', 'html'],
  ['.header-caption', '.site-header'],
  ['.intro p', 'html'],
  ['.stat-description', '.stat'],
  ['.remaining .stat-description', '.remaining'],
  ['.day-button.pto .day-number', '.day-button.pto'],
  ['.day-button.pto .day-value', '.day-button.pto'],
  ['.day-button.holiday .day-number', '.day-button.holiday'],
  ['.day-button.holiday .day-value', '.day-button.holiday'],
  ['.calendar-table .opening-balance', '.planner'],
  [
    '.calendar-table .end-balance > span',
    '.calendar-table .end-balance > span',
  ],
  ['.forecast-copy p', '.forecast'],
  ['.primary-button', '.primary-button'],
];

function luminance(color) {
  const channels = color
    .match(/[\d.]+/g)
    .slice(0, 3)
    .map(Number)
    .map(value => {
      const normalized = value / 255;
      return normalized <= 0.04045
        ? normalized / 12.92
        : ((normalized + 0.055) / 1.055) ** 2.4;
    });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

async function assertContrast(page) {
  for (const [foregroundSelector, backgroundSelector] of contrastPairs) {
    const foreground = await page
      .locator(foregroundSelector)
      .first()
      .evaluate(element => getComputedStyle(element).color);
    const fill = await page
      .locator(backgroundSelector)
      .first()
      .evaluate(element => getComputedStyle(element).backgroundColor);
    const a = luminance(foreground);
    const b = luminance(fill);
    expect(
      (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      `${foregroundSelector} (${foreground}) on ${backgroundSelector} (${fill})`,
    ).toBeGreaterThanOrEqual(4.5);
  }
}

test('system theme follows OS changes and explicit choices persist and sync across tabs', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const control = page.getByRole('combobox', { name: 'Color theme' });
  await expect(control).toHaveValue('system');
  await expect(background(page)).toHaveCSS('background-color', lightBackground);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(background(page)).toHaveCSS('background-color', darkBackground);
  await control.selectOption('light');
  await expect(background(page)).toHaveCSS('background-color', lightBackground);
  await page.reload();
  await expect(control).toHaveValue('light');
  await expect(background(page)).toHaveCSS('background-color', lightBackground);
  await page.emulateMedia({ colorScheme: 'light' });
  await control.selectOption('dark');
  await page.reload();
  await expect(control).toHaveValue('dark');
  await expect(background(page)).toHaveCSS('background-color', darkBackground);
  const second = await context.newPage();
  await second.emulateMedia({ colorScheme: 'light' });
  await second.goto('/');
  await expect(
    second.getByRole('combobox', { name: 'Color theme' }),
  ).toHaveValue('dark');
  await control.selectOption('system');
  await expect(background(page)).toHaveCSS('background-color', lightBackground);
  await expect(
    second.getByRole('combobox', { name: 'Color theme' }),
  ).toHaveValue('system');
  await expect(background(second)).toHaveCSS(
    'background-color',
    lightBackground,
  );
  await page.reload();
  await expect(control).toHaveValue('system');
  await second.close();
});

test('light calendar and dialogs remain readable and balanced', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(background(page)).toHaveCSS('background-color', lightBackground);
  await assertContrast(page);
  await page.screenshot({
    path: testInfo.outputPath('light-desktop.png'),
    fullPage: true,
  });
});

test('dark calendar and dialogs remain readable and functional on desktop and mobile', async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(background(page)).toHaveCSS('background-color', darkBackground);
  await expect(page.locator('.calendar-table .month-col').first()).toHaveCSS(
    'background-color',
    'rgb(24, 27, 35)',
  );
  await expect(page.locator('.planner')).toHaveCSS(
    'background-color',
    'rgb(29, 32, 41)',
  );
  await page.screenshot({
    path: testInfo.outputPath('dark-desktop.png'),
    fullPage: true,
  });
  await assertContrast(page);
  await page
    .getByRole('button', { name: 'Plan time off', exact: true })
    .click();
  const editor = page.getByRole('dialog', { name: 'A little time away.' });
  await expect(editor).toHaveCSS('background-color', 'rgb(24, 27, 35)');
  // In system mode this computed value lists both supported schemes.
  await expect(editor.getByLabel('Hours per workday')).toHaveCSS(
    'color-scheme',
    'light dark',
  );
  await editor.getByLabel('From', { exact: true }).fill('2026-07-02');
  await editor.getByLabel('Through', { exact: true }).fill('2026-07-02');
  await editor.getByRole('button', { name: 'Save time off' }).click();
  await expect(page.locator('.remaining .stat-value')).toHaveText('67hrs');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole('combobox', { name: 'Color theme' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath('dark-mobile.png'),
    fullPage: true,
  });
  await page
    .getByRole('button', { name: 'Plan settings', exact: true })
    .click();
  await page.screenshot({ path: testInfo.outputPath('dark-settings.png') });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('theme changes still apply when storage is blocked', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      Storage.prototype[method] = () => {
        throw new DOMException('Storage is blocked', 'SecurityError');
      };
    }
  });
  await page.goto('/');
  await page
    .getByRole('combobox', { name: 'Color theme' })
    .selectOption('dark');
  await expect(background(page)).toHaveCSS('background-color', darkBackground);
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Your theme changed for this visit' }),
  ).toBeVisible();
  await expect(page.locator('.remaining .stat-value')).toHaveText('Pending');
  expect(errors).toEqual([]);
});

// Exercise existing behavior against an explicitly saved legacy plan.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(plan => {
    try {
      if (!localStorage.getItem('absence-planner-v1'))
        localStorage.setItem(
          'absence-planner-v1',
          JSON.stringify({ year: 2027, plans: { 2027: plan } }),
        );
    } catch {
      /* Storage is deliberately blocked in one regression. */
    }
  }, createReferencePlan(2027));
});
