# Absence

A Svelte 5 PTO planner with a July to June fiscal calendar. The initial FY27 plan reproduces the supplied spreadsheet: 91 opening hours, 12 accrued hours per month, 160 planned PTO hours, and 75 hours remaining at year-end.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Use `npm run build` to produce a static site in `dist`, and `npm run preview` to preview that build.

## Planning

- Select a weekday to add, edit, move, or remove an entry. Entries support partial-day hours and notes.
- Use **Plan time off** for a date range. Weekends and existing holidays are skipped for PTO. Editing a holiday directly can convert it to PTO.
- Mark paid holidays separately. They do not reduce the PTO balance. FY27 holidays are copied from the screenshot; their descriptive names are inferred and editable.
- Use the settings button for opening balance, monthly accrual, and workday hours. Each month closes at `opening + accrual - PTO`, then carries that balance into the next month. Negative balances remain visible.
- Choose **System**, **Light**, or **Dark** from the theme control in the header. System follows your device's appearance, including changes while the app is open. Explicit preferences are saved separately from your plan and synchronized between browser tabs.
- Use the year arrows to switch between independent fiscal plans. New years start with the same default settings and no entries. Opening balances do not automatically roll between fiscal years, and holidays are not automatically generated.
- Plans save in this browser's local storage. **Export plan** downloads all fiscal plans as a JSON backup. There is currently no import interface, account, server storage, cross-device sync, or Google Sheets integration. Clearing browser data removes locally saved plans.

## Verification

```sh
npm test
npm run check
npm run build
npx playwright install chromium
npm run test:e2e
```

The calculation tests compare all twelve FY27 month-end balances with the screenshot, including leap-year alignment, date ranges, partial days, holiday exclusions, and negative balances. Browser tests exercise editing, persistence, range planning, settings, fiscal-year isolation, export, keyboard dismissal, and narrow-screen layout.

To use an installed Chrome executable instead of Playwright's Chromium:

```sh
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' npm run test:e2e
```

Google Fonts supplies DM Sans and Manrope, with local fallback fonts when unavailable. No plan data is sent to a server. The dependency audit currently reports three low-severity development-tool advisories through the Svelte Vite plugin's `deepmerge` dependency, with no fix available. The production dependency audit is clean.
