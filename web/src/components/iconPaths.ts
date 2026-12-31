export const iconPaths: Record<string, string> = {
  // Sonolus S mark (https://sonolus.com/icon.png), fitted to the 18×18 icon grid.
  sonolus:
    'M5 3H21V7H3V5a2 2 0 0 1 2-2Z M3 8h4v2h12a2 2 0 0 1 2 2v2H5a2 2 0 0 1-2-2Z M17 15h4v4a2 2 0 0 1-2 2H3v-4h14Z',
  image:
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 16l6-5 4 4 3-3 5 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  type: 'M4 8V5h16v3M12 5v14m-4 0h8',
  more: 'M4.8 12a.85.85 0 1 1-1.7 0 .85.85 0 1 1 1.7 0m8.05 0a.85.85 0 1 1-1.7 0 .85.85 0 1 1 1.7 0m8.05 0a.85.85 0 1 1-1.7 0 .85.85 0 1 1 1.7 0',
  home: 'm3 10 9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  layers: 'm2 7 10-5 10 5-10 5Z M2 12l10 5 10-5M2 17l10 5 10-5',
  'add-square': 'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4Z M12 8v8 M8 12h8',
  history: 'M3 4v5h5 M3.5 9a9 9 0 1 1-.1 5 M12 7v5l3 2',
  link: 'M10 13a4.5 4.5 0 0 0 6.5 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7 M14 11a4.5 4.5 0 0 0-6.5 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7',
  share:
    'M9 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm13-7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm0 14a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM8.6 10.35l6.8-3.7m-6.8 7 6.8 3.7',
  right: 'M4 12h16m-7-7 7 7-7 7',
  rewind: 'M5 5v14 M19 5 9 12l10 7Z',
  forward: 'M19 5v14 M5 5l10 7-10 7Z',
  metronome: 'M3 20h18L16 4H8Zm9-4 8-12M8 16h8',
  beat: 'M12 2v4 M12 18v4 M2 12h4 M18 12h4 M20 12a8 8 0 1 0-16 0 8 8 0 0 0 16 0',
  flag: 'M5 21V4q3-2 7 0t8 0v10q-4 2-8 0t-7 0',
  performance: 'M5 20v-5m7 5V9m7 11V3',
  send: 'm3 3 19 9-19 9 3-9-3-9Z M6 12h16',
  edit: 'm15 4 5 5 M4 20l5-1L20 8a3.54 3.54 0 0 0-5-5L4 14v6Z',
  move: 'M12 3v18M3 12h18M8 7l4-4 4 4M8 17l4 4 4-4M7 8l-4 4 4 4M17 8l4 4-4 4',
  like: 'M7 10v11H3V10h4Z M7 10l5-8h2v6h6l1 3-3 10H7',
  dislike: 'M7 14V3H3v11h4Z M7 14l5 8h2v-6h6l1-3-3-10H7',
  comment: 'M21 11a8 8 0 0 1-8 8H8l-5 3V11a9 9 0 0 1 18 0Z M7 9h10 M7 13h7',
  reply: 'M10 8V3l-8 8 8 8v-5h5a6 6 0 0 1 7 6v-5a7 7 0 0 0-7-7h-5Z',
  report: 'M5 22V3 M5 3c5-5 9 5 15 0v11c-6 5-10-5-15 0',
  delete: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
  trash: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
  user: 'M20 21v-2a8 8 0 0 0-16 0v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  filter: 'M4 6h16 M7 12h10 M10 18h4',
  monitor: 'M4 3h16a1 1 0 0 1 1 1v12H3V4a1 1 0 0 1 1-1 M12 16v5 M8 21h8',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z',
  volume: 'M11 4 6 8H3v8h3l5 4V4Z M15 8a6 6 0 0 1 0 8 M18 5a10 10 0 0 1 0 14',
  waveform: 'M2 10v4 M6 6v12 M10 3v18 M14 8v8 M18 5v14 M22 10v4',
  'volume-off': 'M11 4 6 8H3v8h3l5 4V4Z m5 5 6 6 M16 15l6-6',
  translate:
    'M2 5h12 M8 2v3 M11.5 5c-1 5-4.4 9.1-9 11.5 M4.5 8c1.1 2.6 3.3 5.1 6.3 6.8 M12 21l5-12 5 12 M13.8 17h6.4',
  sparkles: 'm12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z M20 2v4 M18 4h4',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  music:
    'M9 18V5l11-2v13 M9 9l11-2 M9 18a3 2.5 0 1 1-3-2.5A3 2.5 0 0 1 9 18 M20 16a3 2.5 0 1 1-3-2.5A3 2.5 0 0 1 20 16',
  users:
    'M16 21v-2a5 5 0 0 0-10 0v2 M11 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7 M22 21v-2a5 5 0 0 0-3-4.58',
  trophy:
    'M8 3h8v5a4 4 0 0 1-8 0V3z M8 5H4v2a4 4 0 0 0 4 4 M16 5h4v2a4 4 0 0 1-4 4 M12 12v7 M8 21h8 M10 19h4',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  rss: 'M4 11a9 9 0 0 1 9 9 M4 4a16 16 0 0 1 16 16 M4 20h.01',
  heart:
    'M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z',
  search: 'M16 16l5 5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  upload: 'M12 16V3 M7 8l5-5 5 5 M3 16v5h18v-5',
  clock: 'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  archive: 'M5 3h11l4 4v14H5V3Z M16 3v5h4 M10 3v3 M10 8v3 M10 13v3 M9 18h2',
  download: 'M12 3v13 M7 11l5 5 5-5 M3 17v4h18v-4',
  play: 'm8 4 12 8-12 8V4Z',
  pause: 'M8 4v16 M16 4v16',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  expand: 'M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5',
  arrow: 'm9 5 7 7-7 7',
  'chevron-left': 'm15 5-7 7 7 7',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  close: 'm6 6 12 12 M6 18 18 6',
  settings: 'M4 7h16 M4 17h16 M8 4v6 M16 14v6',
  info: 'M12 10v7 M12 6v.01 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  shuffle: 'M3 5h3l12 14h3 M17 15l4 4-4 4 M3 19h3l4-5 M14 10l4-5h3 M17 1l4 4-4 4',
  login: 'M14 3h7v18h-7 M3 12h13 M10 6l6 6-6 6',
  logout: 'M10 3H3v18h7 M8 12h13 M16 7l5 5-5 5',
  mail: 'M3 5h18v14H3V5Z m0 0 9 7 9-7',
  lock: 'M6 10h12v11H6V10Z M8 10V6a4 4 0 0 1 8 0v4 M12 14v3',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  'eye-off':
    'm3 3 18 18 M10.6 5.1A12 12 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.8 M6.3 6.3A20 20 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.7-1.5 M10 10a3 3 0 0 0 4 4',
  check: 'm5 12 4 4L19 6',
  refresh: 'M20 11a8 8 0 1 0-2 6 M20 4v7h-7',
  calendar:
    'M8 2v4 M16 2v4 M3 10h18 M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2',
  external: 'M14 3h7v7 M21 3 10 14 M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5',
  shield: 'm12 3 9 4v5c0 5-9 10-9 10S3 17 3 12V7l9-4Z m-4 9 3 3 5-6',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5l1.5 1.5 M5 19l1.5-1.5 M17.5 6.5l1.5-1.5',
};

// Vue and the glass controls both render this path inside a stroked SVG.
export function iconPathProps(name: string): { d: string; fill?: string; stroke?: string } {
  const d = iconPaths[name] ?? iconPaths.info;
  return name === 'sonolus' ? { d, fill: 'currentColor', stroke: 'none' } : { d };
}
