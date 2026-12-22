<script>
  import Icon from './Icon.svelte';
  import {
    accrualTiers,
    serviceAt,
    tierMonth,
    formatMonth,
  } from './lib/accrual.js';

  let {
    employment = $bindable(null),
    flatRate = 12,
    dayHours = 8,
    currentMonth,
  } = $props();
  let tenure = $derived(
    employment ? serviceAt(employment.hireMonth, currentMonth) : null,
  );
  let tiers = $derived(
    employment
      ? accrualTiers(employment, Number.isFinite(dayHours) ? dayHours : 8)
      : [],
  );
  const number = value =>
    Number.isFinite(value)
      ? (Number(value.toFixed(2)) || 0).toLocaleString('en-US')
      : '';

  function defaultTier() {
    return { years: 0, hours: Number.isFinite(flatRate) ? flatRate : 12 };
  }

  function enable(event) {
    employment = event.currentTarget.checked
      ? {
          hireMonth: '',
          category: 'custom',
          effective: 'anniversary',
          finalTierYears: 10,
          tiers: [defaultTier()],
        }
      : null;
  }

  function changeCategory(event) {
    const next = event.currentTarget.value;
    if (
      next === 'custom' &&
      (!Array.isArray(employment.tiers) || !employment.tiers.length)
    ) {
      const seeded = accrualTiers(
        employment,
        Number.isFinite(dayHours) ? dayHours : 8,
      ).map(tier => ({
        years: tier.years,
        hours: Number(tier.hours.toFixed(2)),
      }));
      employment.tiers = seeded.length ? seeded : [defaultTier()];
    }
    employment.category = next;
  }

  function addLevel() {
    if (!Array.isArray(employment.tiers) || !employment.tiers.length) {
      employment.tiers = [defaultTier()];
      return;
    }
    const last = employment.tiers.at(-1);
    if (Number.isInteger(last.years) && last.years >= 150) return;
    employment.tiers.push({
      years: Number.isInteger(last.years) ? Math.min(150, last.years + 1) : 1,
      hours: Number.isFinite(last.hours) ? last.hours : 0,
    });
  }
</script>

<fieldset class="service-settings">
  <legend>Years of service</legend>
  <label class="service-toggle">
    <input type="checkbox" checked={employment !== null} onchange={enable} /> Use
    service-based accrual
  </label>
  <p class="form-help">
    Hire date and service rules apply across all fiscal plans. Opening balances
    stay separate.
  </p>
  {#if employment}
    <label>
      Hire month and year<input
        type="month"
        placeholder="YYYY-MM"
        pattern="[0-9]{4}-(0[1-9]|1[0-2])"
        title="Use YYYY-MM, such as 2021-11"
        min="1900-01"
        max="2100-12"
        required
        bind:value={employment.hireMonth}
      />
    </label>
    {#if tenure}<p class="tenure-summary" role="status">
        As of {formatMonth(currentMonth)}:
        <strong>
          {tenure.years}
          {tenure.years === 1 ? 'year' : 'years'}, {tenure.months}
          {tenure.months === 1 ? 'month' : 'months'}
        </strong> of service.
      </p>{/if}
    <label>
      Accrual schedule<select
        value={employment.category}
        onchange={changeCategory}
      >
        <option value="custom">Custom monthly hours</option>
        <option value="exempt">Mercer full-time exempt staff</option>
        <option value="nonexempt">Mercer full-time non-exempt staff</option>
      </select>
    </label>
    <p class="form-help">
      Higher rates begin: <strong>In the anniversary month</strong>.
    </p>
    {#if employment.category !== 'custom'}
      <p class="form-help">
        Final service level begins: <strong>At the 10th anniversary</strong>.
      </p>
    {/if}
    <div class="service-table-wrap">
      <table class="service-table">
        <caption>Service milestones</caption>
        <thead>
          <tr>
            <th scope="col">Service years</th><th scope="col">
              Hours / month
            </th><th scope="col">
              Effective from
            </th>{#if employment.category === 'custom'}<th scope="col">
                <span class="sr-only">Actions</span>
              </th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each tiers as tier, index (index)}
            <tr>
              <td>
                {#if employment.category === 'custom'}<label>
                    <span class="sr-only">
                      Level {index + 1} years of service
                    </span><input
                      type="number"
                      min="0"
                      max="150"
                      step="1"
                      required
                      disabled={index === 0}
                      bind:value={employment.tiers[index].years}
                    />
                  </label>{:else}<span>
                    {index === 0 ? 'From hire' : `${tier.years}+ years`}
                  </span><small>{tier.annualDays} days / year</small>{/if}
              </td>
              <td>
                {#if employment.category === 'custom'}<label>
                    <span class="sr-only">
                      Level {index + 1} monthly hours
                    </span><input
                      type="number"
                      min="0"
                      step="any"
                      required
                      bind:value={employment.tiers[index].hours}
                    />
                  </label>{:else}{number(tier.hours)}{/if}
              </td>
              <td class="milestone-month">
                {formatMonth(tierMonth(employment, tier.years)) || 'Not set'}
              </td>
              {#if employment.category === 'custom'}<td>
                  {#if index > 0}<button
                      type="button"
                      class="icon-button"
                      aria-label={`Remove level ${index + 1}`}
                      onclick={() => employment.tiers.splice(index, 1)}
                    >
                      <Icon name="close" size={13} />
                    </button>{/if}
                </td>{/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if employment.category === 'custom'}<button
        type="button"
        class="text-button add-level"
        disabled={(employment.tiers?.at(-1)?.years ?? 0) >= 150}
        onclick={addLevel}
      >
        <Icon name="plus" size={13} /> Add service level
      </button>{:else}<p class="form-help">
        Monthly hours = annual days × {number(dayHours)} workday hours ÷ 12. Displayed
        rates are rounded to two decimals; projections retain precision. Assumes each
        month meets pay-status eligibility.
      </p>{/if}
    <a
      class="policy-link"
      href="https://policies.mercer.edu/personal-leave-vacation-and-sick-leave/"
      target="_blank"
      rel="noreferrer"
    >
      Mercer personal leave policy <Icon name="arrow" size={12} />
    </a>
  {/if}
</fieldset>
