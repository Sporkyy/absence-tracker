<script>
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  import AccrualSettings from './AccrualSettings.svelte';
  import {
    validateEmployment,
    formatMonth,
    normalizeEmployment,
  } from './lib/accrual.js';
  import {
    STORAGE_KEY,
    MIN_YEAR,
    MAX_YEAR,
    defaultFiscalYear,
    weekdays,
    createPlan,
    projectYear,
    fiscalBounds,
    datesBetween,
    updateEntries,
    parseSaved,
    formatDate,
    dateKey,
  } from './lib/planner.js';

  const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
  const slots = Array.from({ length: 37 }, (_, i) => i);
  const initialYear = defaultFiscalYear();
  let plans = $state({ [initialYear]: createPlan(initialYear) });
  let year = $state(initialYear);
  let ready = $state(false);
  let storageError = $state('');
  // Stored text that failed validation, kept so it can be downloaded for recovery
  let unreadable = $state('');
  let importError = $state('');
  let importInput;
  let status = $state('');
  let statusTimer;
  let lastSaved = '';
  let theme = $state(document.documentElement.dataset.theme || 'system');
  let systemDark = $state(
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  let themeError = $state('');
  let dark = $derived(theme === 'dark' || (theme === 'system' && systemDark));
  let editor;
  let settings;
  let formStart = $state('');
  let formEnd = $state('');
  let formType = $state('pto');
  let formHours = $state(8);
  let formNote = $state('');
  let formError = $state('');
  let editingKey = $state('');
  let settingsYear = $state(initialYear);
  let opening = $state(undefined);
  let accrual = $state(12);
  let dayHours = $state(8);
  let settingsError = $state('');
  let employment = $state(null);
  let employmentDraft = $state(null);

  let today = $state(dateKey(new Date()));
  let plan = $derived(plans[year]);
  let editingHoliday = $derived(
    Boolean(editingKey && plan.entries[editingKey]?.type === 'holiday'),
  );
  let months = $derived(projectYear(plan, employment));
  let earned = $derived(
    months.reduce((total, month) => total + month.accrual, 0),
  );
  let minAccrual = $derived(Math.min(...months.map(month => month.accrual)));
  let maxAccrual = $derived(Math.max(...months.map(month => month.accrual)));
  let bounds = $derived(fiscalBounds(year));
  let used = $derived(months.reduce((total, month) => total + month.used, 0));
  let closing = $derived(months[11].closing);
  let lowest = $derived(
    Math.min(plan.opening, ...months.map(month => month.closing)),
  );
  let chartMax = $derived(
    Math.max(1, plan.opening, ...months.map(month => month.closing)) * 1.12,
  );
  let holidays = $derived(
    Object.values(plan.entries).filter(entry => entry.type === 'holiday')
      .length,
  );
  const balanceNumber = n => (plan.opening === null ? 'Pending' : number(n));
  const number = n => (Number(n.toFixed(2)) || 0).toLocaleString('en-US');

  function getLocalStorage() {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  function announce(message) {
    clearTimeout(statusTimer);
    if (status === message) {
      status = '';
      statusTimer = setTimeout(() => {
        status = message;
      }, 0);
      return;
    }
    status = message;
  }

  onMount(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const followSystem = () => {
      systemDark = media.matches;
    };
    const refreshToday = () => {
      if (document.visibilityState === 'visible') today = dateKey(new Date());
    };
    const syncTheme = event => {
      const storage = getLocalStorage();
      if (
        storage &&
        event.storageArea === storage &&
        (event.key === 'absence-theme' || event.key === null)
      ) {
        theme = ['light', 'dark'].includes(event.newValue)
          ? event.newValue
          : 'system';
      }
    };
    // Adopt plans saved in another tab so this tab's next save cannot discard them
    const syncPlans = event => {
      const storage = getLocalStorage();
      if (
        (!ready && !unreadable) ||
        !storage ||
        event.storageArea !== storage ||
        event.key !== STORAGE_KEY ||
        !event.newValue
      )
        return;
      const data = parseSaved(event.newValue);
      if (!data) return;
      lastSaved = event.newValue;
      plans = data.plans;
      employment = data.employment;
      unreadable = '';
      storageError = '';
      ready = true;
      const dialogOpen = Boolean(editor?.open || settings?.open);
      if (!dialogOpen) {
        year = data.year;
      } else if (!Object.hasOwn(data.plans, String(year))) {
        editor?.close();
        settings?.close();
        year = data.year;
      } else if (
        settings?.open &&
        !Object.hasOwn(data.plans, String(settingsYear))
      ) {
        settings.close();
      }
      announce('Plan updated from another tab.');
    };
    media.addEventListener('change', followSystem);
    window.addEventListener('storage', syncTheme);
    window.addEventListener('storage', syncPlans);
    window.addEventListener('focus', refreshToday);
    document.addEventListener('visibilitychange', refreshToday);
    return () => {
      clearTimeout(statusTimer);
      media.removeEventListener('change', followSystem);
      window.removeEventListener('storage', syncTheme);
      window.removeEventListener('storage', syncPlans);
      window.removeEventListener('focus', refreshToday);
      document.removeEventListener('visibilitychange', refreshToday);
    };
  });

  $effect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="color-scheme"]').content =
      theme === 'system' ? 'light dark' : theme;
  });

  function changeTheme(event) {
    theme = event.currentTarget.value;
    themeError = '';
    try {
      if (theme === 'system') localStorage.removeItem('absence-theme');
      else localStorage.setItem('absence-theme', theme);
    } catch {
      themeError =
        'Your theme changed for this visit, but the browser could not save your preference.';
    }
  }

  onMount(() => {
    let stored;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      storageError =
        'Browser storage is unavailable, so changes last only for this visit. Export a backup to keep them.';
      return;
    }
    if (stored) {
      const data = parseSaved(stored);
      if (!data) {
        unreadable = stored;
        storageError =
          'Saved data could not be loaded, so it has been left untouched and changes are not being saved. A fresh plan is shown.';
        return;
      }
      // Keep the raw string so legacy normalization still persists once on load
      lastSaved = stored;
      plans = data.plans;
      year = data.year;
      employment = data.employment;
    }
    ready = true;
  });

  $effect(() => {
    const data = JSON.stringify({ year, plans, employment });
    if (ready && data !== lastSaved) {
      try {
        localStorage.setItem(STORAGE_KEY, data);
        lastSaved = data;
        storageError = '';
      } catch {
        storageError =
          'Browser storage is unavailable. Export a backup to keep your changes.';
      }
    }
  });

  function changeYear(next) {
    if (next < MIN_YEAR || next > MAX_YEAR) return;
    if (!plans[next]) plans[next] = createPlan(next);
    year = next;
    announce(`Fiscal year ${next} selected.`);
  }

  function openEditor(key = '') {
    editingKey = key;
    const entry = plan.entries[key];
    formStart =
      key ||
      (today >= bounds.start && today <= bounds.end ? today : bounds.start);
    formEnd = formStart;
    formType = entry?.type ?? 'pto';
    formHours = entry?.type === 'pto' ? entry.hours : plan.dayHours;
    formNote = entry?.note ?? '';
    formError = '';
    editor.showModal();
  }

  function saveEntry(event) {
    event.preventDefault();
    if (
      formStart < bounds.start ||
      formEnd > bounds.end ||
      formStart > formEnd
    ) {
      formError =
        'Choose a date range within this fiscal year, with the end on or after the start.';
      return;
    }
    const dates = datesBetween(formStart, formEnd);
    const editable = dates.filter(
      key =>
        formType === 'holiday' ||
        key === editingKey ||
        plan.entries[key]?.type !== 'holiday',
    );
    if (!editable.length) {
      formError =
        'This range has no available workdays. Weekends and existing holidays are excluded.';
      return;
    }
    if (
      formType === 'pto' &&
      (!Number.isFinite(formHours) || formHours <= 0 || formHours > 24)
    ) {
      formError = 'Enter PTO hours greater than 0 and no more than 24.';
      return;
    }
    // Editing can move an entry or explicitly convert a holiday to PTO.
    const entries = { ...plan.entries };
    if (editingKey) delete entries[editingKey];
    plan.entries = updateEntries(entries, dates, {
      type: formType,
      hours: formType === 'holiday' ? 0 : formHours,
      note: formNote.trim(),
    });
    announce(
      editable.length === 1
        ? `${formType === 'pto' ? 'PTO' : 'Holiday'} saved for ${formatDate(editable[0])}.`
        : `${editable.length} ${formType === 'pto' ? 'PTO' : 'holiday'} days saved.`,
    );
    editor.close();
  }

  function removeEntry() {
    plan.entries = updateEntries(plan.entries, [editingKey], null);
    announce(`Entry removed for ${formatDate(editingKey)}.`);
    editor.close();
  }

  function openSettings() {
    settingsYear = year;
    opening = plan.opening ?? undefined;
    accrual = plan.accrual;
    dayHours = plan.dayHours;
    employmentDraft = employment
      ? JSON.parse(JSON.stringify(employment))
      : null;
    settingsError = '';
    settings.showModal();
  }

  function saveSettings(event) {
    event.preventDefault();
    if (
      ![opening, accrual, dayHours].every(Number.isFinite) ||
      opening < 0 ||
      accrual < 0 ||
      dayHours <= 0 ||
      dayHours > 24
    ) {
      settingsError =
        'Enter valid balances and a workday between 0 and 24 hours.';
      return;
    }
    if (!validateEmployment(employmentDraft)) {
      settingsError =
        'Complete the hire month and service levels. Custom levels must start at year 0 and increase without duplicates.';
      return;
    }
    plans[settingsYear] = {
      ...plans[settingsYear],
      opening,
      accrual,
      dayHours,
    };
    employment = normalizeEmployment(
      employmentDraft ? JSON.parse(JSON.stringify(employmentDraft)) : null,
    );
    announce('Plan settings updated.');
    settings.close();
  }

  function download(text, filename) {
    const url = URL.createObjectURL(
      new Blob([text], { type: 'application/json' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    // Revoking immediately can cancel the download in Safari and WebKit
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportPlan() {
    download(
      JSON.stringify({ year, plans, employment }, null, 2),
      `absence-fy${year}.json`,
    );
    announce('Plan exported as a JSON backup.');
  }

  function downloadUnreadable() {
    download(unreadable, 'absence-unreadable-saved-data.json');
    announce('Unreadable saved data downloaded.');
  }

  async function importPlan(event) {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!file) return;
    importError = '';
    if (file.size > MAX_IMPORT_BYTES) {
      importError = `${file.name} is too large to be an Absence backup. Your plans have not changed.`;
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch {
      importError = `Could not read ${file.name}. Your plans have not changed.`;
      return;
    }
    const data = parseSaved(text);
    if (!data) {
      importError = `${file.name} is not a valid Absence backup. Your plans have not changed.`;
      return;
    }
    const count = Object.keys(data.plans).length;
    if (
      !confirm(
        `Replace all fiscal plans in this browser with the ${count} ${count === 1 ? 'plan' : 'plans'} in ${file.name}?${unreadable ? ' The saved data that could not be loaded will be overwritten.' : ''}`,
      )
    )
      return;
    const serialized = JSON.stringify({
      year: data.year,
      plans: data.plans,
      employment: data.employment,
    });
    let saved = false;
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
      lastSaved = serialized;
      saved = true;
    } catch {
      storageError =
        'Imported for this visit, but browser storage could not save it. Export a backup to keep your changes.';
    }
    plans = data.plans;
    year = data.year;
    employment = data.employment;
    if (saved) {
      unreadable = '';
      storageError = '';
      ready = true;
    }
    announce(
      `Imported ${count} ${count === 1 ? 'plan' : 'plans'} from ${file.name}.`,
    );
  }
</script>

<svelte:head>
  <title>FY{String(year).slice(-2)} planner | Absence</title>
  <meta name="theme-color" content={dark ? '#15171e' : '#eff1f7'} />
</svelte:head>

<header class="site-header">
  <span class="brand">
    <span class="brand-mark">a<span>↗</span></span>absence<span
      class="brand-dot"
    >
      .
    </span>
  </span>
  <span class="header-divider"></span>
  <span class="header-caption">A little space for time away</span>
  <div class="header-right">
    <span class="local-note">
      <span class={['status-dot', { warning: Boolean(storageError) }]}
      ></span>{storageError
        ? 'Storage needs attention'
        : 'Saved on this device'}
    </span>
    <label class="theme-control">
      <Icon name={dark ? 'moon' : 'sun'} size={16} />
      <span class="sr-only">Color theme</span>
      <select value={theme} onchange={changeTheme}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
    <button
      class="icon-button"
      onclick={openSettings}
      aria-label="Plan settings"
    >
      <Icon name="settings" />
    </button>
  </div>
</header>

<main>
  {#if themeError}<div class="notice" role="status">{themeError}</div>{/if}
  {#if storageError}<div class="notice" role="alert">
      {storageError}
      {#if unreadable}Download it to recover your plans, or import a backup.
        <button class="text-button" onclick={downloadUnreadable}>
          <Icon name="download" size={14} /> Download saved data
        </button>{/if}
    </div>{/if}
  {#if importError}<div class="notice" role="alert">{importError}</div>{/if}
  <section class="intro" aria-labelledby="page-title">
    <div>
      <div class="eyebrow">
        <span class="tiny-line"></span> YOUR TIME, THOUGHTFULLY PLANNED
      </div>
      <h1 id="page-title">Good things take time <span>off.</span></h1>
      <p>See the whole year. Make a little room for yourself.</p>
    </div>
    <button class="primary-button" onclick={() => openEditor()}>
      <Icon name="plus" size={17} /> Plan time off
    </button>
  </section>

  {#if plan.opening === null}
    <p class="balance-setup">
      Start FY{String(year).slice(-2)} afresh. Enter your own starting balance.
      <button class="text-button" onclick={openSettings}>
        Set starting balance
      </button>
    </p>
  {/if}

  <section class="summary" aria-label="Annual PTO summary">
    <article class="stat">
      <div class="stat-label">
        Opening balance <Icon name="calendar" size={16} />
      </div>
      <div class="stat-value">
        {balanceNumber(plan.opening)}{#if plan.opening !== null}<span>
            hrs
          </span>{/if}
      </div>
      <div class="stat-description">Starting balance for July {year - 1}</div>
    </article>
    <article class="stat">
      <div class="stat-label">
        Earned this year <span class="small-plus">+</span>
      </div>
      <div class="stat-value">{number(earned)}<span>hrs</span></div>
      <div class="stat-description">
        {minAccrual === maxAccrual
          ? `${number(minAccrual)} hours added each month`
          : `${number(minAccrual)} to ${number(maxAccrual)} hours per month`}
      </div>
    </article>
    <article class="stat">
      <div class="stat-label">
        Planned time off <Icon name="sun" size={17} />
      </div>
      <div class="stat-value blue-text">{number(used)}<span>hrs</span></div>
      <div class="stat-description">
        {number(used / plan.dayHours)} workdays to look forward to
      </div>
    </article>
    <article
      class={[
        'stat remaining',
        { overdrawn: plan.opening !== null && closing < 0 },
      ]}
    >
      <div class="stat-label">
        Projected year-end <Icon name="leaf" size={17} />
      </div>
      <div
        class={[
          'stat-value',
          { negative: plan.opening !== null && closing < 0 },
        ]}
      >
        {balanceNumber(closing)}{#if plan.opening !== null}<span>hrs</span>{/if}
      </div>
      <div class="stat-description">
        {plan.opening === null
          ? 'Enter your starting balance in settings'
          : `${number(closing / plan.dayHours)} workdays left in your pocket`}
      </div>
      <span class="card-decoration" aria-hidden="true">✳</span>
    </article>
  </section>

  {#if employment}<p class="service-plan-note">
      <Icon name="calendar" size={14} /> Service-based accrual · Hired {formatMonth(
        employment.hireMonth,
      )} · Rate changes in the anniversary month
    </p>{/if}

  <section class="planner" aria-labelledby="planner-title">
    <div class="planner-toolbar">
      <div class="planner-heading">
        <span class="section-icon"><Icon name="calendar" size={19} /></span>
        <h2 id="planner-title">Your year at a glance</h2>
        <span class="year-tag">FY{String(year).slice(-2)}</span>
      </div>
      <div class="year-controls">
        <button
          class="icon-button"
          aria-label="Previous fiscal year"
          onclick={() => changeYear(year - 1)}
          disabled={year <= MIN_YEAR}
        >
          <span class="rotate"><Icon name="chevron" size={15} /></span>
        </button><span>
          Jul {year - 1} <span class="range-arrow">→</span> Jun {year}
        </span><button
          class="icon-button"
          aria-label="Next fiscal year"
          onclick={() => changeYear(year + 1)}
          disabled={year >= MAX_YEAR}
        >
          <Icon name="chevron" size={15} />
        </button>
      </div>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard users need to focus this region to scroll the calendar.) -->
    <div
      class="calendar-scroll"
      tabindex="0"
      role="region"
      aria-label="Fiscal year calendar, scroll horizontally on small screens"
    >
      <table class="calendar-table">
        <caption class="sr-only">
          July {year - 1} through June {year}. Select a weekday to edit PTO or
          holidays. Balances are in hours.
        </caption>
        <thead>
          <tr>
            <th scope="col" class="calendar-year-col">
              <span class="sr-only">Calendar year</span>
            </th><th scope="col" class="month-col">
              MONTH
            </th>{#each slots as index (index)}<th
                scope="col"
                class={[
                  'day-heading',
                  {
                    weekend: index % 7 > 4,
                    'week-start': index % 7 === 0,
                  },
                ]}
              >
                <span class="sr-only">
                  Week {Math.floor(index / 7) + 1},
                </span>{weekdays[index % 7]}
              </th>{/each}<th scope="col" class="balance-heading">START</th><th
              scope="col"
              class="balance-heading"
            >
              EARN
            </th><th scope="col" class="balance-heading">USED</th><th
              scope="col"
              class="balance-heading end-heading"
            >
              END
            </th>
          </tr>
        </thead>
        {#each [0, 6] as half (half)}
          <tbody>
            {#each months.slice(half, half + 6) as month, localIndex (month.name)}
              {const index = $derived(half + localIndex)}
              <tr class={{ 'quarter-end': [2, 5, 8].includes(index) }}>
                {#if localIndex === 0}<th
                    scope="rowgroup"
                    rowspan="6"
                    class="calendar-year-col"
                  >
                    <span>{month.year}</span>
                  </th>{/if}
                <th scope="row" class="month-col">
                  <span class="month-name">{month.name}</span>
                </th>
                {#each slots as slot (slot)}
                  {const day = $derived(month.days[slot - month.offset])}
                  <td
                    class={[
                      'day-cell',
                      {
                        weekend: slot % 7 > 4,
                        'week-start': slot % 7 === 0,
                      },
                    ]}
                  >
                    {#if day}<button
                        class={[
                          'day-button',
                          {
                            pto: day.entry?.type === 'pto',
                            holiday: day.entry?.type === 'holiday',
                            today: day.key === today,
                          },
                        ]}
                        disabled={day.weekend && !day.entry}
                        onclick={() => openEditor(day.key)}
                        aria-label={`${formatDate(day.key)}${day.entry ? `, ${day.entry.type === 'pto' ? `${day.entry.hours} hours PTO` : 'holiday'}${day.entry.note ? `, ${day.entry.note}` : ''}` : ', no time off'}`}
                        title={day.entry?.note ||
                          (day.entry?.type === 'pto'
                            ? `${day.entry.hours} hours PTO`
                            : day.entry?.type === 'holiday'
                              ? 'Holiday'
                              : 'Plan time off')}
                      >
                        <span class="day-number">{day.number}</span><span
                          class="day-value"
                        >
                          {day.entry?.type === 'pto'
                            ? number(day.entry.hours)
                            : day.entry?.type === 'holiday'
                              ? 'H'
                              : ''}
                        </span>
                      </button>{/if}
                  </td>
                {/each}
                <td class="balance opening-balance">
                  {balanceNumber(month.opening)}
                </td><td class="balance earned-balance">
                  {number(month.accrual)}
                </td><td class={['balance', { 'has-used': month.used > 0 }]}>
                  {month.used ? number(month.used) : '·'}
                </td><td
                  class={[
                    'balance end-balance',
                    { negative: plan.opening !== null && month.closing < 0 },
                  ]}
                >
                  <span>{balanceNumber(month.closing)}</span>
                </td>
              </tr>
            {/each}
          </tbody>
        {/each}
        <tfoot>
          <tr>
            <th scope="row" colspan="39">
              <span class="footer-summary">
                <span class="footer-label">THE FULL PICTURE</span><span
                  class="footer-detail"
                >
                  12 months · {holidays} holidays · {number(earned)} hours earned
                </span>
              </span>
            </th><td class="balance">{balanceNumber(plan.opening)}</td><td
              class="balance earned-balance"
            >
              {number(earned)}
            </td><td class="balance has-used">{number(used)}</td><td
              class={[
                'balance end-balance',
                { negative: plan.opening !== null && closing < 0 },
              ]}
            >
              <span>{balanceNumber(closing)}</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
    <p class="holiday-schedule-note">
      Holidays follow the Mercer 2026 to 2030 schedule. Other years are
      recurring estimates. Dates and names are editable.
    </p>
    <div class="planner-footer">
      <div class="legend">
        <span><i class="legend-pto"></i> Planned PTO</span><span>
          <i class="legend-holiday"></i> Paid holiday
        </span><span><i class="legend-weekend"></i> Weekend</span>
      </div>
      <span class="calendar-hint">
        Click a weekday to make a plan <Icon name="arrow" size={13} />
      </span>
    </div>
  </section>

  {#if plan.opening !== null}
    <section class="forecast" aria-labelledby="forecast-title">
      <div class="forecast-copy">
        <span class="eyebrow">LOOKING AHEAD</span>
        <h2 id="forecast-title">A little breathing room.</h2>
        <p>
          {lowest < 0
            ? 'Your plan dips below zero. Adjust your time off or opening balance to get back on track.'
            : `Your lowest projected balance is ${number(lowest)} hours. There’s room to enjoy the year.`}
        </p>
        <span class={['forecast-pill', { warning: lowest < 0 }]}>
          <Icon name={lowest < 0 ? 'calendar' : 'check'} size={14} />
          {lowest < 0 ? 'Review your balance' : 'Your plan stays in balance'}
        </span>
      </div>
      <div
        class="balance-chart"
        role="img"
        aria-label={`Monthly closing balances: ${months.map(m => `${m.name} ${number(m.closing)} hours`).join(', ')}`}
      >
        <div class="chart-label">MONTH-END BALANCE <span>HOURS</span></div>
        <div class="chart-bars">
          {#each months as month (month.name)}<div class="chart-column">
              <span
                class={{ negative: month.closing < 0 }}
                title={`${balanceNumber(month.closing)} hours`}
              >
                <span class="chart-precise">
                  {balanceNumber(month.closing)}
                </span><span class="chart-compact">
                  {number(Math.round(month.closing))}
                </span>
              </span>
              <div class="bar-space">
                <div
                  class={[
                    'chart-bar',
                    {
                      low: month.closing === lowest,
                      overdrawn: month.closing < 0,
                    },
                  ]}
                  style={`height: ${Math.max(3, (Math.max(0, month.closing) / chartMax) * 100)}%`}
                ></div>
              </div>
              <span class="chart-month">{month.short}</span>
            </div>{/each}
        </div>
      </div>
    </section>
  {/if}

  <footer class="page-footer">
    <span><Icon name="leaf" size={15} /> Time off is time well spent.</span>
    <div>
      <span>Stored in this browser</span><button
        class="text-button"
        onclick={() => importInput.click()}
      >
        <Icon name="upload" size={14} /> Import plan
      </button><input
        bind:this={importInput}
        type="file"
        accept=".json,application/json"
        aria-label="Import plan backup"
        hidden
        onchange={importPlan}
      /><button class="text-button" onclick={exportPlan}>
        <Icon name="download" size={14} /> Export plan
      </button>
    </div>
  </footer>
  <p class="sr-only" role="status">{status}</p>
</main>

<dialog bind:this={editor} class="modal" aria-labelledby="editor-title">
  <form onsubmit={saveEntry}>
    <div class="modal-top">
      <span class="eyebrow">MAKE ROOM FOR YOU</span><button
        type="button"
        class="icon-button"
        aria-label="Close time off editor"
        onclick={() => editor.close()}
      >
        <Icon name="close" />
      </button>
    </div>
    <h2 id="editor-title">
      {editingKey ? 'Edit your day.' : 'A little time away.'}
    </h2>
    <p class="modal-description">
      Plan a day or a whole stretch. Your balance follows along.
    </p>
    <div class="type-options">
      <label class={{ active: formType === 'pto' }}>
        <input type="radio" bind:group={formType} value="pto" /> Planned PTO
      </label><label class={{ active: formType === 'holiday' }}>
        <input type="radio" bind:group={formType} value="holiday" />
        {editingHoliday ? 'Paid holiday' : 'Impromptu Holiday'}
      </label>
    </div>
    <div class="form-row">
      <label>
        From<input
          type="date"
          bind:value={formStart}
          min={bounds.start}
          max={bounds.end}
          required
          onchange={() => {
            if (formEnd < formStart) formEnd = formStart;
          }}
        />
      </label><label>
        Through<input
          type="date"
          bind:value={formEnd}
          min={formStart || bounds.start}
          max={bounds.end}
          required
        />
      </label>
    </div>
    {#if formType === 'pto'}<label>
        Hours per workday<input
          type="number"
          bind:value={formHours}
          min="0.01"
          max="24"
          step="any"
          required
        />
      </label>{/if}
    <label>
      A note for yourself <span class="optional">(optional)</span><input
        type="text"
        bind:value={formNote}
        maxlength="200"
        placeholder={formType === 'pto'
          ? 'A trip, a slow morning, a fresh start…'
          : editingHoliday
            ? 'Holiday name'
            : 'Impromptu Holiday name'}
      />
    </label>
    <p class="form-help">
      Weekends are excluded. Paid holidays do not use PTO.{formType === 'pto'
        ? ' Existing holidays are skipped when adding a range.'
        : ''}
    </p>
    {#if formError}<p class="form-error" role="alert">{formError}</p>{/if}
    <div class="modal-actions">
      {#if editingKey && plan.entries[editingKey]}<button
          class="delete-button"
          type="button"
          onclick={removeEntry}
        >
          Remove entry
        </button>{:else}<button
          class="text-button"
          type="button"
          onclick={() => editor.close()}
        >
          Cancel
        </button>{/if}<button class="primary-button" type="submit">
        <Icon name="check" size={16} /> Save {formType === 'pto'
          ? 'time off'
          : editingHoliday
            ? 'holiday'
            : 'Impromptu Holiday'}
      </button>
    </div>
  </form>
</dialog>

<dialog bind:this={settings} class="modal" aria-labelledby="settings-title">
  <form onsubmit={saveSettings}>
    <div class="modal-top">
      <span class="eyebrow">THE STARTING POINT</span><button
        type="button"
        class="icon-button"
        aria-label="Close settings"
        onclick={() => settings.close()}
      >
        <Icon name="close" />
      </button>
    </div>
    <h2 id="settings-title">Your plan, your pace.</h2>
    <p class="modal-description">
      Set the numbers for FY{String(settingsYear).slice(-2)}. Balances update
      across the year.
    </p>
    <label>
      Opening balance in July (hours)<input
        type="number"
        min="0"
        step="any"
        required
        bind:value={opening}
      />
    </label>
    <label>
      Monthly accrual (hours)<input
        type="number"
        min="0"
        step="any"
        required
        bind:value={accrual}
      />
    </label>
    {#if employmentDraft}<p class="form-help">
        The fixed monthly rate applies when service-based accrual is off.
      </p>{/if}
    <label>
      Hours in a workday<input
        type="number"
        min="0.01"
        max="24"
        step="any"
        required
        bind:value={dayHours}
      />
    </label>
    <AccrualSettings
      bind:employment={employmentDraft}
      flatRate={accrual}
      {dayHours}
      currentMonth={today.slice(0, 7)}
    />
    <p class="form-help">
      Each month: opening balance + accrual − PTO = closing balance. Workday
      hours set the default for new entries and the days shown in your summary.
    </p>
    {#if settingsError}<p class="form-error" role="alert">
        {settingsError}
      </p>{/if}
    <div class="modal-actions">
      <button
        class="text-button"
        type="button"
        onclick={() => settings.close()}
      >
        Cancel
      </button><button class="primary-button" type="submit">
        Save settings
      </button>
    </div>
  </form>
</dialog>
