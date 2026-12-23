import type { EventDesign } from './eventDesign';
import { safeWebUrl } from './urls';

export const modeLabels = { open: '自由活动', theme: '主题活动', limited: '限定曲目' } as const;
export type EventMode = keyof typeof modeLabels;
export type EventProfile = {
  mode: EventMode;
  theme: string;
  songs: string[];
  bannerUrl: string;
  titleImageUrl: string;
  rulesMarkdown?: string;
  campaign?: EventDesign;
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
    (p.rulesMarkdown === undefined || typeof p.rulesMarkdown === 'string')
  );
}
