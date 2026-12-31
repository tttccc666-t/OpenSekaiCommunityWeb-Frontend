import { ref, watch } from 'vue';
import { accentTokens, glassEdges, parseAccent } from './accent';
import type { Festival } from './festival';

export type Theme = 'system' | 'light' | 'dark' | 'game';
export type SurfaceStyle = 'standard' | 'glass';
export type GlassQuality = 'standard' | 'eco' | 'full';
export type Motion = 'system' | 'reduced';
export type Density = 'comfortable' | 'compact';
export type FontSize = 'standard' | 'large';
export type TitlePreference = 'original' | 'translated';

// Versionless namespace; original pages retain their cookies and renderer flow key.
const STORAGE_KEY = 'ojsk.preferences';
const FLOW_KEY = 'ojsk-chart-flow-v70';
export const previewSpeeds = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
export const storageStatus = ref<'saved' | 'unavailable'>('saved');

function cookie(name: string): string | undefined {
  try {
    if (typeof document === 'undefined') return undefined;
    const value = document.cookie
      .split(';')
      .map((item) => item.trim())
      .find((item) => item.startsWith(`${name}=`));
    return value ? decodeURIComponent(value.slice(name.length + 1)) : undefined;
  } catch {
    return undefined;
  }
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    storageStatus.value = 'unavailable';
    return null;
  }
}

function readPreferences(): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(readStorage(STORAGE_KEY) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    // Malformed or older values must never prevent the page from opening.
    return {};
  }
}

function option<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return typeof value === 'string' && choices.includes(value as T) ? (value as T) : fallback;
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function volume(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0.5;
}

function speed(value: unknown): number {
  return typeof value === 'number' &&
    previewSpeeds.includes(value as (typeof previewSpeeds)[number])
    ? value
    : 1;
}

const initial = readPreferences();
const legacyTheme = cookie('ojsk_theme58');
const legacySkip = cookie('ojsk_skip_filler58');
const legacyFlow = readStorage(FLOW_KEY);
// Capture this before the initial persist() creates default settings for new visitors.
export const returningBrowser =
  Object.keys(initial).length > 0 ||
  legacyTheme !== undefined ||
  legacySkip !== undefined ||
  legacyFlow !== null;
function unchangedFailedCookie(key: 'theme' | 'skipFiller', value: string | undefined): boolean {
  const failure = initial.legacyCookieWriteFailure;
  if (!failure || typeof failure !== 'object' || Array.isArray(failure)) return false;
  const recorded = failure as Record<string, unknown>;
  return Object.prototype.hasOwnProperty.call(recorded, key) && recorded[key] === (value ?? null);
}
// Only bypass a legacy cookie when our last verified JSON write recorded that
// exact cookie as stale. A later change made by an original page still wins.
export const theme = ref<Theme>(
  option(
    unchangedFailedCookie('theme', legacyTheme) ? initial.theme : (legacyTheme ?? initial.theme),
    ['system', 'light', 'dark', 'game'],
    'system',
  ),
);
export const graphite = ref(boolean(initial.graphite, false));
export const celebrate = ref(boolean(initial.celebrate, true));
// The presentation is transient, never write a seasonal accent over user choices.
export const festival = ref<Festival>('');
export const accentColor = ref(parseAccent(initial.accentColor));
export const resolvedTheme = ref<Exclude<Theme, 'system'>>('light');
export const skipFiller = ref(
  unchangedFailedCookie('skipFiller', legacySkip)
    ? boolean(initial.skipFiller, true)
    : legacySkip === '0'
      ? false
      : legacySkip === '1'
        ? true
        : boolean(initial.skipFiller, true),
);
export const surfaceStyle = ref<SurfaceStyle>(
  option(initial.surfaceStyle, ['standard', 'glass'], 'standard'),
);
export const glassQuality = ref<GlassQuality>(
  option(initial.glassQuality, ['standard', 'eco', 'full'], 'standard'),
);
export const motion = ref<Motion>(option(initial.motion, ['system', 'reduced'], 'system'));
export const density = ref<Density>(
  option(initial.density, ['comfortable', 'compact'], 'comfortable'),
);
export const fontSize = ref<FontSize>(option(initial.fontSize, ['standard', 'large'], 'standard'));
export const titlePreference = ref<TitlePreference>(
  option(initial.titlePreference, ['original', 'translated'], 'original'),
);
export const rememberFilters = ref(boolean(initial.rememberFilters, false));
export const audioVolume = ref(volume(initial.audioVolume));
export const autoplayPreview = ref(boolean(initial.autoplayPreview, true));
export const previewSpeed = ref(
  speed(legacyFlow !== null ? Number(legacyFlow) : initial.previewSpeed),
);

import { ratingTraits } from '../features/rating/traits';
const queryOptions: Record<string, readonly string[]> = {
  zone: ['all', 'quality', 'beginner', 'abstract'],
  sort: ['new', 'hot', 'level_asc', 'level_desc', 'rating'],
  difficulty_mode: ['none', 'type', 'level', 'estimate'],
  trait: ratingTraits,
  exclude_trait: ratingTraits,
  level_type: ['easy', 'normal', 'hard', 'expert', 'master', 'append'],
  level_plus: ['1'],
  difficulty: ['easy', 'normal', 'hard', 'expert', 'master', 'append'],
};

function sanitizeCatalogQuery(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const input = value as Record<string, unknown>;
  const result: Record<string, string> = {};
  for (const [key, options] of Object.entries(queryOptions)) {
    if (typeof input[key] === 'string' && options.includes(input[key] as string))
      result[key] = input[key] as string;
  }
  for (const key of ['level_min', 'level_max']) {
    const raw = input[key];
    if (typeof raw === 'string' && /^[1-9]\d{0,9}$/.test(raw) && Number(raw) <= 2147483647)
      result[key] = raw;
  }
  return result;
}

let catalogQuery = rememberFilters.value ? sanitizeCatalogQuery(initial.catalogQuery) : {};
const system = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
let lastPalette: string | undefined;
let swapFrame: number | undefined;

// A page changes its ink and background together. Otherwise the old dark
// link text lingers on the new dark canvas for the duration of a hover effect.
function syncThemePaint() {
  if (typeof requestAnimationFrame !== 'function') return;
  if (swapFrame !== undefined) cancelAnimationFrame(swapFrame);
  const root = document.documentElement;
  root.dataset.swappingTheme = '';
  swapFrame = requestAnimationFrame(() => {
    swapFrame = requestAnimationFrame(() => {
      delete root.dataset.swappingTheme;
      swapFrame = undefined;
    });
  });
}
function apply() {
  if (typeof document === 'undefined') return;
  const selected = theme.value === 'system' ? (system?.matches ? 'dark' : 'light') : theme.value;
  if (lastPalette !== undefined && resolvedTheme.value !== selected) syncThemePaint();
  resolvedTheme.value = selected;
  const muted = selected === 'dark' && graphite.value;
  const palette = selected + surfaceStyle.value + accentColor.value + muted + festival.value;
  if (palette !== lastPalette) {
    const style = document.documentElement.style;
    const tokens = accentTokens(festival.value ? '' : accentColor.value, selected !== 'light');
    for (const [key, value] of Object.entries(tokens)) {
      if (value) style.setProperty(key, value);
      else style.removeProperty(key);
    }
    const edges =
      surfaceStyle.value === 'glass'
        ? glassEdges(selected, accentColor.value, muted, !!festival.value)
        : null;
    if (edges) {
      style.setProperty('--glass-edge-top', edges.top);
      style.setProperty('--glass-edge-bottom', edges.bottom);
    } else {
      style.removeProperty('--glass-edge-top');
      style.removeProperty('--glass-edge-bottom');
    }
    const browserTint = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (browserTint)
      browserTint.content =
        edges?.top ||
        (festival.value
          ? selected === 'light'
            ? '#fff5ec'
            : '#160c11'
          : muted
            ? '#101216'
            : accentColor.value) ||
        (selected === 'light' ? '#6b4fc8' : selected === 'game' ? '#302d4b' : '#100f1c');
    lastPalette = palette;
  }
  const appearance = {
    theme: `ojsk-${selected}`,
    darkTone: muted ? 'graphite' : 'classic',
    festival: festival.value,
    surface: surfaceStyle.value,
    glassQuality: glassQuality.value,
    motion: motion.value,
    density: density.value,
    fontSize: fontSize.value,
    glisseRefraction: surfaceStyle.value === 'glass' && glassQuality.value !== 'eco' ? 'on' : 'off',
  };
  for (const [key, value] of Object.entries(appearance)) {
    // Glisse observes theme boundaries. A volume input must not repaint every
    // lens by redundantly assigning an unchanged data-theme attribute.
    if (document.documentElement.dataset[key] !== value)
      document.documentElement.dataset[key] = value;
  }
}

function persist(): void {
  let cookiesSaved = true;
  try {
    document.cookie = `ojsk_theme58=${theme.value}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch {
    cookiesSaved = false;
  }
  try {
    document.cookie = `ojsk_skip_filler58=${skipFiller.value ? '1' : '0'}; Path=/; Max-Age=31536000; SameSite=Lax`;
  } catch {
    cookiesSaved = false;
  }
  const actualTheme = cookie('ojsk_theme58');
  const actualSkip = cookie('ojsk_skip_filler58');
  const legacyCookieWriteFailure: { theme?: string | null; skipFiller?: string | null } = {};
  if (actualTheme !== theme.value) legacyCookieWriteFailure.theme = actualTheme ?? null;
  if (actualSkip !== (skipFiller.value ? '1' : '0'))
    legacyCookieWriteFailure.skipFiller = actualSkip ?? null;
  if (Object.keys(legacyCookieWriteFailure).length) cookiesSaved = false;
  const value = JSON.stringify({
    theme: theme.value,
    graphite: graphite.value,
    celebrate: celebrate.value,
    accentColor: accentColor.value,
    skipFiller: skipFiller.value,
    surfaceStyle: surfaceStyle.value,
    glassQuality: glassQuality.value,
    motion: motion.value,
    density: density.value,
    fontSize: fontSize.value,
    titlePreference: titlePreference.value,
    rememberFilters: rememberFilters.value,
    audioVolume: audioVolume.value,
    autoplayPreview: autoplayPreview.value,
    previewSpeed: previewSpeed.value,
    catalogQuery: rememberFilters.value ? catalogQuery : {},
    ...(Object.keys(legacyCookieWriteFailure).length ? { legacyCookieWriteFailure } : {}),
  });
  try {
    localStorage.setItem(STORAGE_KEY, value);
    localStorage.setItem(FLOW_KEY, String(previewSpeed.value));
    const localSaved =
      localStorage.getItem(STORAGE_KEY) === value &&
      localStorage.getItem(FLOW_KEY) === String(previewSpeed.value);
    storageStatus.value = cookiesSaved && localSaved ? 'saved' : 'unavailable';
  } catch {
    storageStatus.value = 'unavailable';
  }
}

export function getSavedCatalogQuery(): Record<string, string> {
  return rememberFilters.value ? { ...catalogQuery } : {};
}

export function saveCatalogQuery(query: Record<string, string>): void {
  if (!rememberFilters.value) return;
  catalogQuery = sanitizeCatalogQuery(query);
  persist();
}

export function preferredTitles(chart: {
  title: string;
  translatedTitle: string;
  scoreTitle: string;
}): { primary: string; secondary: string } {
  const original = chart.title.trim();
  const translated = chart.translatedTitle.trim();
  const score = chart.scoreTitle.trim();
  const primary =
    (titlePreference.value === 'translated' ? translated : original) ||
    original ||
    translated ||
    score;
  const candidates =
    titlePreference.value === 'translated' ? [original, score] : [translated, score];
  return { primary, secondary: candidates.find((title) => title && title !== primary) ?? '' };
}

let resetting = false;
export function resetPreferences(): void {
  resetting = true;
  theme.value = 'system';
  graphite.value = false;
  celebrate.value = true;
  accentColor.value = '';
  skipFiller.value = true;
  surfaceStyle.value = 'standard';
  glassQuality.value = 'standard';
  motion.value = 'system';
  density.value = 'comfortable';
  fontSize.value = 'standard';
  titlePreference.value = 'original';
  rememberFilters.value = false;
  audioVolume.value = 0.5;
  autoplayPreview.value = true;
  previewSpeed.value = 1;
  catalogQuery = {};
  resetting = false;
  apply();
  persist();
}

watch(
  [
    theme,
    graphite,
    celebrate,
    accentColor,
    skipFiller,
    surfaceStyle,
    glassQuality,
    motion,
    density,
    fontSize,
    titlePreference,
    rememberFilters,
    audioVolume,
    autoplayPreview,
    previewSpeed,
  ],
  () => {
    if (resetting) return;
    if (!rememberFilters.value) catalogQuery = {};
    apply();
    persist();
  },
  { flush: 'sync' },
);
watch(festival, apply, { flush: 'sync' });
apply();
system?.addEventListener('change', apply);
// Verify persistence before saying that preferences have been saved.
persist();
