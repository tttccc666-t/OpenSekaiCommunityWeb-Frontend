import { computed, shallowRef } from 'vue';
import { aprilDay, keboText } from './kebo';

export const languages = [
  ['zhs', 'zh-Hans', '简体中文'],
  ['zht', 'zh-Hant', '繁體中文'],
  ['en', 'en', 'English'],
  ['ja', 'ja', '日本語'],
  ['ko', 'ko', '한국어'],
  ['de', 'de', 'Deutsch'],
  ['el', 'el', 'Ελληνικά'],
  ['es', 'es', 'Español'],
  ['fr', 'fr', 'Français'],
  ['id', 'id', 'Bahasa Indonesia'],
  ['it', 'it', 'Italiano'],
  ['pt', 'pt', 'Português'],
  ['ru', 'ru', 'Русский'],
  ['tr', 'tr', 'Türkçe'],
  ['vi', 'vi', 'Tiếng Việt'],
] as const;

export type Language = (typeof languages)[number][0];
export type Preference = 'auto' | 'kebo' | Language;
export type Messages = readonly string[];
type Dictionary = Readonly<Record<string, string>>;
export const languageKey = 'ojsk.ui-language';
const skipKey = 'ojsk.april-language-skip';
let skipYear = '';
// The two catalog sections share the same lookup rules. Keep core UI copy in
// locales/ and editor, job and server messages in extra/. When adding a string,
// append the Chinese key to zhs.ts and its translations at the same array index
// in every language in that section. Never sort just one file. Preserve {0},
// {1}, etc. (order may differ); index.test.ts checks alignment and placeholders.
const bundles = import.meta.glob<Messages>('./locales/*.ts', { import: 'default' });
const supplemental = import.meta.glob<Messages>('./extra/*.ts', { import: 'default' });

async function section(
  load: Record<string, () => Promise<Messages>>,
  dir: string,
  next: Language,
): Promise<Dictionary> {
  const [keys, values] = await Promise.all([load[dir + 'zhs.ts'](), load[dir + next + '.ts']()]);
  if (keys.length !== values.length) throw new Error('Incomplete language pack');
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}

// Commit the two chunks together. A broken or stale asset must not leave a
// partially translated interface, or prevent the app mounting on first load.
async function loadMessages(next: Language): Promise<Dictionary> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const [ui, extra] = await Promise.race([
      Promise.all([section(bundles, './locales/', next), section(supplemental, './extra/', next)]),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Language load timed out')), 8000);
      }),
    ]);
    return { ...ui, ...extra };
  } finally {
    clearTimeout(timer);
  }
}
const initial = {
  preference: 'auto' as Preference,
  kebo: false,
  language: 'zhs' as Language,
  messages: {} as Dictionary,
};
const active = shallowRef(initial);
export const language = computed(() => active.value.language);
const localeOf = (code: Language) => languages.find((entry) => entry[0] === code)![1];
export const locale = computed(() => localeOf(language.value));
export const preference = computed(() => (active.value.kebo ? 'kebo' : active.value.preference));
export const aprilLanguage = computed(
  () => active.value.kebo && active.value.preference !== 'kebo',
);
export const languagePending = shallowRef(false);
export const languageNotice = shallowRef<'failed' | 'temporary' | ''>('');
let requestId = 0;

export function validPreference(value: unknown): value is Preference {
  return value === 'auto' || value === 'kebo' || languages.some(([code]) => value === code);
}

export function detectLanguage(locales: readonly string[]): Language {
  for (const raw of locales) {
    const [code, ...tags] = raw.toLowerCase().replaceAll('_', '-').split('-');
    if (code === 'zh') {
      if (tags.includes('hans')) return 'zhs';
      return tags.some((tag) => ['hant', 'tw', 'hk', 'mo'].includes(tag)) ? 'zht' : 'zhs';
    }
    if (code === 'in') return 'id';
    const match = languages.find(([name]) => name === code);
    if (match) return match[0];
  }
  return 'zhs';
}

// Keys are the original UI strings. Only call this for site-owned copy, not
// arbitrary DOM text, API fields, filenames, user content or submitted values.
export function tr(source: string, ...params: unknown[]): string {
  const { messages, kebo } = active.value;
  const pattern = kebo
    ? keboText(source)
    : Object.hasOwn(messages, source)
      ? messages[source]
      : source;
  if (!params.length) return pattern;
  return pattern.replace(/\{(\d+)\}/g, (token, index) =>
    Number(index) < params.length ? String(params[Number(index)] ?? '') : token,
  );
}

export async function setLanguage(value: Preference, persist = true) {
  if (!validPreference(value)) return false;
  const id = ++requestId;
  const today = aprilDay();
  const kebo = value === 'kebo' || (!persist && !!today && today !== skipYear);
  const next = kebo
    ? 'zhs'
    : value === 'auto'
      ? detectLanguage(navigator.languages?.length ? navigator.languages : [navigator.language])
      : value;
  languagePending.value = true;
  languageNotice.value = '';
  try {
    const messages =
      next === active.value.language
        ? active.value.messages
        : next === 'zhs'
          ? initial.messages
          : await loadMessages(next);
    if (id !== requestId) return false;
    document.documentElement.lang = localeOf(next);
    active.value = { preference: value, language: next, messages, kebo };
    if (persist) {
      if (today) skipYear = kebo ? '' : today;
      try {
        if (today) localStorage.setItem(skipKey, skipYear);
        if (value === 'auto') localStorage.removeItem(languageKey);
        else localStorage.setItem(languageKey, value);
      } catch {
        languageNotice.value = 'temporary';
      }
    }
    return true;
  } catch {
    if (id === requestId) languageNotice.value = 'failed';
    return false;
  } finally {
    if (id === requestId) languagePending.value = false;
  }
}

let dispose: (() => void) | undefined;
export function initLanguage() {
  dispose?.();
  let saved: string | null = null;
  skipYear = '';
  try {
    saved = localStorage.getItem(languageKey);
    skipYear = localStorage.getItem(skipKey) ?? '';
  } catch {
    /* Storage is optional. */
  }
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let timer: number;
  const checkDate = () => {
    const now = new Date();
    const today = aprilDay(now);
    if (
      !languagePending.value &&
      active.value.preference !== 'kebo' &&
      aprilLanguage.value !== (!!today && skipYear !== today)
    )
      void setLanguage(active.value.preference, false);
    window.clearTimeout(timer);
    const next = new Date(now);
    next.setHours(24, 0, 0, 100);
    timer = window.setTimeout(checkDate, next.getTime() - now.getTime());
  };
  window.addEventListener('focus', checkDate, options);
  document.addEventListener('visibilitychange', checkDate, options);
  window.addEventListener(
    'languagechange',
    () => {
      if (preference.value === 'auto' && !languagePending.value) void setLanguage('auto', false);
    },
    options,
  );
  window.addEventListener(
    'storage',
    (event) => {
      if (event.key === null || event.key === skipKey) skipYear = event.newValue ?? '';
      if (event.key === skipKey) void setLanguage(active.value.preference, false);
      if (event.key === languageKey || event.key === null)
        void setLanguage(validPreference(event.newValue) ? event.newValue : 'auto', false);
    },
    options,
  );
  dispose = () => {
    listeners.abort();
    window.clearTimeout(timer);
  };
  const result = setLanguage(validPreference(saved) ? saved : 'auto', false);
  checkDate();
  return result;
}
