# Absence agent guide

## Project and scope

Absence is a personal PTO calendar and balance planner, replacing a Google Sheet. It is a browser
application built with Svelte 5, plain JavaScript ES modules, and Vite. Node.js is for development
and testing. There is no backend, account system, or Google Sheets integration.

See [README.md](README.md) for setup and user-facing behavior.

## Git operations

All AI coding agents, including Codex and Claude, are authorized to commit completed, validated
project work and push to `origin main` autonomously, without asking for confirmation. This
authorization applies to every session in this repository. The authorized remote is
`https://github.com/Sporkyy/absence-tracker.git`.

**Commit directly to `main`; do not create feature branches.** Do not open a pull request unless the
user explicitly asks. Keep commits focused, inspect the staged diff, and preserve unrelated user
changes. Report the commit hashes and push result when finished.

This authorization does not cover destructive or history-rewriting operations, including force
pushes, hard resets, rebases, or branch deletion. Those require explicit user approval each time.
Deployments, publishing, and release tags also require an explicit request. Never bypass Git hooks
or weaken checks to get a change through.

- Start every commit title with one appropriate Gitmoji emoji, a space, and a concise description.
  Use the actual emoji, such as `✨ Add fiscal-year planning` or `📝 Update agent instructions`.
- Use a capitalized imperative verb and no trailing period.
- For commits containing Codex's work, include `Co-Authored-By: Codex <noreply@openai.com>` as a
  trailer, separated from the message by a blank line.

## Source map

- `src/App.svelte`: planner UI, dialogs, Svelte state, browser persistence, and theme preference.
- `src/lib/planner.js`: pure date, entry, validation, and balance calculations; fiscal-year bounds.
- `tests/reference-plan.js`: FY27 reference spreadsheet fixture for regression tests.
- `src/lib/accrual.js` and `src/AccrualSettings.svelte`: service counts, monthly staff rates, policy
  choices, milestone dates, and the shared employment schedule editor.
- `src/app.css`: layout and component styling consuming `--theme-*` variables.
- `src/themes.css`: official Quoin light and dark palette tokens mapped to `--theme-*` variables
  with system and explicit appearance rules. Keep both dark palette declarations synchronized when
  changing colors.
- `src/Icon.svelte`: shared SVG icons.
- `src/main.js` and `index.html`: application entry points. The early script in `index.html`
  restores an explicit theme before the application loads.
- `public/`: static assets copied into the build.
- `tests/*.test.js`: Node calculation and validation tests.
- `tests/*.spec.js`: Playwright browser, persistence, theme, contrast, and responsive tests.
- `playwright.config.js`: browser test setup and local Vite server lifecycle.
- `.vscode/extensions.json`, `.vscode/settings.json`, and `.vscode/tasks.json`: recommended
  extensions, Prettier format-on-save, Stylelint validation, and local tasks.
- `stylelint.config.mjs`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`,
  `.markdownlint.json`, `.editorconfig`, and `Makefile`: local lint, format, and task tooling.

Do not edit or commit generated `dist/`, `node_modules/`, or browser test output. Keep actual
browser-saved plans and exported backups out of source control; the intentional FY27 seed is already
part of the project.

## Planner contracts

- Fiscal years run July through June. FY27 means July 2026 through June 2027.
- The reference FY27 plan starts with 91 hours, accrues 12 hours each month, uses 160 PTO hours, and
  ends with 75 hours. Preserve its month-by-month regression coverage.
- Monthly closing balance is opening balance + monthly accrual - PTO hours used. Carry it into the
  next month, and display negative balances rather than clamping them to zero.
- Accrual may vary by month with the optional shared hire date and service schedule. Mercer staff
  presets convert annual days to monthly hours using the plan's workday length. Retain precision
  internally; display two decimals. Custom schedules use monthly hours directly.
- Service rate increases apply in the anniversary month. Mercer staff schedules reach the final
  service level at the 10th anniversary. The user confirmed both using their FY2019 spreadsheet;
  show these rules as fixed information, with no editable timing or final-boundary controls.
- PTO supports fractional hours. Paid holidays consume no PTO. Range entry skips weekends and
  preserves existing holidays; an explicit individual edit can convert a holiday to PTO.
- Fiscal opening balances and entries are independent; employment rules are shared across years. New
  years use default accrual/workday settings, a null opening balance requiring user entry, and
  prefilled Mercer holidays. Preserve saved years. Do not assume automatic year-to-year carryover.
- Dates are local calendar dates stored as `YYYY-MM-DD`. Preserve the local-noon parsing and date
  helpers; UTC conversion can move an entry to another calendar day.
- Browser plans use `absence-planner-v1`; theme preference uses `absence-theme`. Validate stored
  plans before use, preserve invalid stored data for recovery, and handle unavailable storage. Do
  not silently change storage formats or discard saved plans.
- The optional top-level `employment` field extends the existing saved format. Missing data means
  fixed monthly rates; invalid service rules must not overwrite stored data. See
  [service-based accrual](README.md#service-based-accrual) for policy scope and calculation limits.

## Interface and themes

Preserve the full-year calendar, Monday-first alignment, sticky month labels, and horizontal
calendar scrolling on narrow screens. Use native controls and dialogs, visible keyboard focus, and
accessible names. Hidden calendar labels must remain inside the positioned scroll container.

PTO is blue, paid holidays are amber, positive balances are green, and negative balances use a
distinct error color. Preserve these meanings in both themes. System mode follows device changes;
explicit Light/Dark preferences persist and synchronize between tabs. Keep native form controls,
scrollbars, dialogs, chart colors, and the browser theme color consistent with the selected scheme.

For visual changes, inspect real desktop and narrow-screen rendering in both themes. Keep the
existing 4.5:1 contrast assertions for tested readable text; do not lower thresholds to pass tests.

## Development and verification

Use Node.js 22.12 or newer and npm. Keep `package-lock.json` synchronized with dependency changes.

```sh
npm ci
npm run dev
npm test
npm run check
npm run lint
npm run format
npm run build
npm run test:e2e
git diff --check
```

`Makefile` wraps these same local commands (`make bootstrap`, `make test`, `make check`,
`make lint`, `make format`, `make format-md`, `make build`, `make test-e2e`, `make deploy`).
`npm run check` runs Prettier, `markdownlint`, ESLint (`--max-warnings 0`), Stylelint
(`stylelint-config-recess-order` across `src/**/*.{css,svelte}`), and
`svelte-check --fail-on-warnings`. `npm run deploy` builds `dist/` and publishes it to the
`gh-pages` branch; only run deployments when explicitly requested.

Install Playwright's Chromium with `npx playwright install chromium` when needed, or use the
installed Chrome path described in [README.md](README.md#verification). Browser tests start Vite and
reuse an existing local server outside CI. Build success alone does not verify UI behavior.

Run checks appropriate to the change. For behavior changes, add a focused regression, then run the
calculation tests, `npm run check`, build, and affected browser tests. Report failures and runtime
gaps accurately. Documentation-only edits need `npm run lint:md`, link checks, and diff review.

Use Context7 for current framework, library, API, configuration, and CLI documentation: resolve the
library ID first, then query the specific concept. It is unnecessary for pure business logic,
general programming, or code review.

## Writing style

Never write an em dash, its HTML entity, or a doubled hyphen used as punctuation. Use commas,
colons, parentheses, or separate sentences. Command-line flags and operators are fine. Verbatim
quotations of existing text are the only exception.
