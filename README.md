# Absence

A Svelte 5 PTO planner with a July to June fiscal calendar. Each fiscal year starts afresh with no
personal PTO. Enter your own starting balance in settings, including zero if appropriate.
Projections remain pending until then.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Use `npm run build` to produce a static site in `dist`, and
`npm run preview` to preview that build.

## GitHub Pages

```sh
npm run deploy
```

`npm run deploy` (or `make deploy`) builds `dist/` and publishes it to the `gh-pages` branch for
<https://sporkyy.github.io/absence-tracker/>. Because this repository uses local deployment rather
than GitHub Actions, set **Settings -> Pages -> Build and deployment** on GitHub to **Deploy from a
branch**, choose `gh-pages` and `/ (root)`, and make the repository public unless using GitHub Pro.
Browser `localStorage` is scoped per origin, so plans saved on `http://localhost:5173` must be moved
with **Export plan** and **Import plan**.

## Planning

- Select a weekday to add, edit, move, or remove an entry. Entries support partial-day hours and
  notes.
- Use **Plan time off** for a date range. Weekends and existing holidays are skipped for PTO.
  Editing a holiday directly can convert it to PTO.
- Paid holidays are prefilled using the Mercer University 5-Year Holiday Schedule (2026 to 2030),
  including Thanksgiving Friday and the highlighted Christmas closure. Names follow the PDF: New
  Year's Day, Martin Luther King's Birthday, Good Friday, Memorial Day, Independence Day, Labor Day,
  Thanksgiving Day, Christmas Eve, and Christmas Day. Additional closure days share the associated
  holiday name. Outside the published years, recurring dates are estimates. All holidays remain
  editable and consume no PTO. Use **Impromptu Holiday** in the entry editor for additional
  closures, such as Faculty (and Staff) Appreciation Days.
- Use the settings button for opening balance, monthly accrual, and workday hours. Each month closes
  at `opening + accrual - PTO`, then carries that balance into the next month. Negative balances
  remain visible.
- Enable **Use service-based accrual** in settings to enter a hire month/year and choose a Mercer
  staff schedule or custom monthly-hour levels. Settings show current completed service and the
  calendar month/year when each level takes effect. The calendar's **EARN** column and annual earned
  total use the applicable rate for each month.
- Service rules apply across all fiscal plans; opening balances and PTO entries remain separate.
  Disabling service-based accrual restores each plan's fixed monthly rate. Existing saved plans
  continue to work without a hire date.
- Choose **System**, **Light**, or **Dark** from the theme control in the header. Colors follow the
  official Quoin light and dark palettes (`github.com/Sporkyy/quoin`); System follows your device's
  appearance, including changes while the app is open. Explicit preferences are saved separately
  from your plan and synchronized between browser tabs.
- Use the year arrows to switch between independent fiscal plans. New years start with the same
  default accrual/workday settings, prefilled holidays, and a blank starting balance. Opening
  balances and personal PTO never automatically roll between fiscal years. Saved years retain their
  existing balances and entries. The calendar groups July to December and January to June under
  vertical calendar-year labels.
- Plans save in this browser's local storage. **Export plan** downloads all fiscal plans as a JSON
  backup, and **Import plan** restores one after validating it and asking before replacing every
  saved plan. Changes saved in one tab appear in other open tabs, so a stale tab cannot overwrite
  them. There is no account, server storage, cross-device sync, or Google Sheets integration.
  Clearing browser data removes locally saved plans.
- If saved data cannot be read, it is left untouched, changes are not saved, and the notice offers
  **Download saved data** so the original text can be recovered before importing a backup.

## Service-based accrual

The
[Mercer personal leave policy](https://policies.mercer.edu/personal-leave-vacation-and-sick-leave/),
effective July 1, 2023, provides these annual staff allowances:

| Service level     | Exempt staff | Non-exempt staff |
| ----------------- | ------------ | ---------------- |
| 0 through 3 years | 12 days      | 10 days          |
| 4 through 6 years | 15 days      | 12 days          |
| 7 through 9 years | 18 days      | 15 days          |
| “Over 10” years   | 22 days      | 18 days          |

Higher rates begin in the anniversary month, and the final Mercer staff service level begins at the
10th anniversary. These rules are fixed, confirmed by the user's FY2019 spreadsheet, which increases
monthly accrual from 10 to 12 hours in January. Custom schedules still accept editable
completed-year thresholds and monthly hours, with increases effective in the anniversary month.
Existing saved schedules and imported backups adopt the confirmed timing and 10-year Mercer boundary
when loaded; other plan data and custom service levels are preserved.

Full-time staff presets calculate monthly hours as `annual days × workday hours ÷ 12`, retaining
precision internally and displaying two decimal places. Months before hire earn zero. The model
assumes full eligible months, starts the initial rate in the hire month, and does not model the
policy's pay-status eligibility minimum, payroll rounding, year-end balance cap, or faculty annual
grants.

The optional employment schedule is stored alongside the existing plans under `absence-planner-v1`
and included in JSON exports. A null opening balance means it has not yet been entered. Missing
employment data retains fixed-rate behavior. Invalid schedules are rejected without overwriting
saved data.

## Verification

```sh
npm test
npm run check
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

`make check`, `make test`, `make lint`, `make format`, and `make build` run the same local tooling.
`npm run check` verifies Prettier formatting, `markdownlint`, ESLint, Stylelint, and `svelte-check`.

The calculation tests compare all twelve FY27 month-end balances with the screenshot, including
leap-year alignment, date ranges, partial days, holiday exclusions, and negative balances. Browser
tests exercise editing, persistence, range planning, settings, fiscal-year isolation, export,
import, unreadable-data recovery, cross-tab saves, keyboard dismissal, and narrow-screen layout.

To use an installed Chrome executable instead of Playwright's Chromium:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:e2e
```

Google Fonts supplies DM Sans and Manrope, with local fallback fonts when unavailable. No plan data
is sent to a server. Both production and development dependency audits are clean.
