<script>
  let { name, size = 18 } = $props();
  const paths = {
    plus: 'M12 5v14M5 12h14',
    arrow: 'M7 17 17 7M7 7h10v10',
    chevron: 'm9 5 7 7-7 7',
    download: 'M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5',
    upload: 'M12 15V3M7 8l5-5 5 5M5 16v5h14v-5',
    settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
    calendar: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2',
    leaf: 'M20 4C8 2 2 8 6 16c8 4 14-2 14-12ZM4 20 15 9',
    check: 'm5 12 4 4L19 6',
    close: 'm6 6 12 12M6 18 18 6',
    moon: 'M20.8 13A9 9 0 0 1 11 3.2 9 9 0 1 0 20.8 13Z',
    sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  };
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.6"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d={paths[name] ?? paths.calendar} />
</svg>
