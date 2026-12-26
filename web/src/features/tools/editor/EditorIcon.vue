<script setup lang="ts">
const paths = {
  observe: 'M2 12S5.5 5 12 5s10 7 10 7-3.5 7-10 7S2 12 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  locate:
    'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 2v4m0 12v4M2 12h4m12 0h4M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  collaborate:
    'M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M12.5 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 4a4 4 0 0 1 0 7.5M18 15a4 4 0 0 1 4 4v2',
  sendChat: 'M3 3l19 9-19 9 4-9Z M7 12h15',
  menu: 'M3 5h18M3 12h18M3 19h18',
  list: 'M3 5h1M3 12h1M3 19h1M8 5h13M8 12h13M8 19h13',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  reverse: 'M2 12h20M12 2v7m-3-4 3-3 3 3M12 15v7m-3-3 3 3 3-3',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  collapse: 'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3',
  counter: 'M2 6h20v12H2zM6 10v4m4-4h3v4h-3zM17 10v4',
  step: 'M3 12h5m8 0h5M12 8l4 4-4 4-4-4z M12 3v3m0 12v3',
  critical: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  guide: 'M2 20L14 4h8L10 20z M7 17l2-3m2-3 2-3',
  bpm: 'M2 12h5l3-9 4 18 3-9h5',
  timing: 'M2 10v4m4-9v14m4-16v18m4-14v10m4-12v14m4-9v4',
  meter: 'M7 3v6m4-6v6m-4 6v6m4-6v6 M3 12h18 M16 3h3v6h-3z M16 15h3v6h-3z',
  speed: 'M2 6l6 6-6 6M9 6l6 6-6 6 M16 6l6 6-6 6',
  volume: 'M3 9h4l6-5v16l-6-5H3z M16 9a5 5 0 0 1 0 6M19 5a10 10 0 0 1 0 14',

  image: 'M3 4h18v16H3z M3 16l6-6 6 6 3-3 3 3 M17 8a1 1 0 1 0 -2 0 1 1 0 1 0 2 0',
  forward: 'M4 12h16m-7-7 7 7-7 7',
  download: 'M3 15v6h18v-6M12 3v13m-5-5 5 5 5-5',
  check: 'M4 12l5 5L20 6',
  cloud: 'M7 18H6a4 4 0 0 1-1-8A7 7 0 0 1 18 8a5 5 0 0 1 0 10h-1M12 20V10m-4 4 4-4 4 4',
  save: 'M4 3h13l4 4v14H3V3z M7 3v7h9V3 M8 21v-7h8v7',
  cut: 'M9 6a3 3 0 1 0-6 0 3 3 0 0 0 6 0 M9 18a3 3 0 1 0-6 0 3 3 0 0 0 6 0 M8 8l13 13M8 16L21 3',
  paste: 'M8 5H4v16h16V5h-4M8 3h8v5H8z M8 12h8m-8 4h6',
  help: 'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1M12 17h.1',
  sliders: 'M3 7h4m4 0h10 M3 17h10m4 0h4 M7 4h4v6H7z M13 14h4v6h-4z',
  folder: 'M2 18V4h8l3 3h7v3M2 19l3-9h17l-3 9z',
  back: 'M15 4l-8 8 8 8',
  new: 'M5 3h9l5 5v13H5z M14 3v6h5 M9 15h6 M12 12v6',
  import: 'M10 4h10v16H10 M3 12h11 M9 7l5 5-5 5',
  music:
    'M9 18V6l11-3v12 M9 10l11-3 M9 18a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0 M20 15a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0',
  export: 'M3 14v6h18v-6 M12 15V3 M7 8l5-5 5 5',
  undo: 'M8 4l-5 5 5 5 M3 9h12a5.5 5.5 0 0 1 0 11h-3',
  redo: 'M16 4l5 5-5 5 M21 9H9a5.5 5.5 0 0 0 0 11h3',
  snap: 'M12 3l-8 8a6.36 6.36 0 0 0 9 9l8-8-3-3-8 8a2.12 2.12 0 0 1-3-3l8-8z M9 6l3 3 M15 12l3 3',
  minus: 'M5 12h14',
  plus: 'M5 12h14 M12 5v14',
  tickUp: 'M5 15L12 8L19 15',
  tickDown: 'M5 9L12 16L19 9',
  gridUp: 'M5 12L12 5L19 12 M5 19L12 12L19 19',
  gridDown: 'M5 5L12 12L19 5 M5 12L12 19L19 12',
  stop: 'M5 5h14v14H5z',
  split: 'M2 4h20v16H2z M12 4v16 M5 8h4m-4 4h4m-4 4h4 M15 16l1.5-8m2 0l1.5 8',
  down: 'M6 9l6 6 6-6',
  select: 'M5 2l15 12-7 1 4 6-3 1-4-7-5 5z',
  tap: 'M5 7h14q3 0 3 3v4q0 3-3 3H5q-3 0-3-3v-4q0-3 3-3z',
  hold: 'M4 8h16q3 0 3 3v2q0 3-3 3H4q-3 0-3-3v-2q0-3 3-3z M7 8v8 M17 8v8',
  flick: 'M8 16l8-8 M9 18a3 3 0 1 0-6 0 3 3 0 1 0 6 0 M21 6a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  trace: 'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0',
  erase: 'M3 14l12-12 7 7-12 12H8l-5-5z M8 9l7 7 M9 21h12',
  copy: 'M8 8h13v13H8z M5 16H3V3h13v2',
  mirror: 'M12 2v3m0 3v3m0 3v3m0 3v2 M2 12h7m-4-3-3 3 3 3 M22 12h-7m4-3 3 3-3 3',
  delete: 'M3 6h18 M6 6l1 15h10l1-15 M9 6V3h6v3 M10 10v7m4 0v-7',
  home: 'M4 4v16 M19 4L7 12l12 8z',
  play: 'M6 3l14 9-14 9z',
  pause: 'M6 4h4v16H6z M14 4h4v16h-4z',
  metro: 'M10 3h4l6 18H4z M10 17l10-12 M8 17h8',
  inspector: 'M3 4h18v16H3z M14 4v16 M17 8h1m-1 4h1',
  close: 'M5 5l14 14M19 5L5 19',
};
defineProps<{ name: keyof typeof paths }>();
</script>
<template>
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    stroke="currentColor"
    stroke-width="1.55"
    stroke-linecap="round"
    stroke-linejoin="round"
    :stroke-dasharray="name === 'trace' ? '4 3' : undefined"
    :fill="name === 'play' || name === 'pause' ? 'currentColor' : 'none'"
  >
    <path :d="paths[name]" />
  </svg>
</template>
