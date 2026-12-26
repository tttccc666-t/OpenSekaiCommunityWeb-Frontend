import { tr } from '../../i18n';
import type { EventDesign } from './eventDesign';
import { safeWebUrl } from './urls';

export const modeLabels = {
  get open() {
    return tr('自由活动');
  },
  get theme() {
    return tr('主题活动');
  },
  get limited() {
    return tr('限定曲目');
  },
} as const;
export type EventMode = keyof typeof modeLabels;
// x/y are percentages of the *free* space around the image. Endpoints
// always mean flush with the safe edge, regardless of the viewport shape.
export type TitlePlacement = { x: number; y: number; width: number };
export function isTitlePlacement(value: unknown): value is TitlePlacement {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 3) return false;
  const { x, y, width } = value as TitlePlacement;
  return [x, y, width].every((n) => Number.isInteger(n) && n >= 0 && n <= 100) && width >= 20;
}
export const chapterSlots = ['chapter-1', 'chapter-2', 'chapter-3', 'chapter-4'] as const;
export type TitleSlot = 'hero' | 'overview' | 'footer' | (typeof chapterSlots)[number];
export function isTitleSlots(value: unknown): value is TitleSlot[] {
  return (
    Array.isArray(value) &&
    value.length <= 7 &&
    new Set(value).size === value.length &&
    value.every((slot) => ['hero', 'overview', 'footer', ...chapterSlots].includes(slot))
  );
}
export type EventProfile = {
  mode: EventMode;
  theme: string;
  songs: string[];
  bannerUrl: string;
  titleImageUrl: string;
  rulesMarkdown?: string;
  campaign?: EventDesign;
  titlePlacement?: TitlePlacement;
  titleSlots?: TitleSlot[];
};
export function eventMode(value: unknown): value is EventMode {
  return typeof value === 'string' && Object.hasOwn(modeLabels, value);
}
export function eventImage(value: unknown): value is string {
  return (
    safeWebUrl(value) &&
    value.startsWith('https://') &&
    /\.[a-z]{2,}$/i.test(new URL(value).hostname) &&
    !value.includes('#')
  );
}
export function isEventProfile(value: unknown): value is EventProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    eventMode(p.mode) &&
    typeof p.theme === 'string' &&
    (p.mode === 'theme') === Boolean(p.theme.trim()) &&
    Array.isArray(p.songs) &&
    p.songs.length <= 12 &&
    (p.mode === 'limited') === Boolean(p.songs.length) &&
    p.songs.every((song) => typeof song === 'string' && song.trim()) &&
    [p.bannerUrl, p.titleImageUrl].every((url) => url === '' || eventImage(url)) &&
    (p.titleSlots === undefined || isTitleSlots(p.titleSlots)) &&
    (p.titlePlacement === undefined || isTitlePlacement(p.titlePlacement)) &&
    (p.rulesMarkdown === undefined || typeof p.rulesMarkdown === 'string')
  );
}
