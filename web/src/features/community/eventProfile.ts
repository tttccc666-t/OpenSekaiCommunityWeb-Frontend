import { eventFontUrl, isEventFont } from './eventDesign';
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
export type EventTrack = {
  title: string;
  audioUrl?: string;
  audioExt?: 'mp3' | 'ogg' | 'wav';
  coverUrl?: string;
  coverExt?: 'jpg' | 'png';
};

function validTracks(value: unknown, songs: string[]) {
  if (!Array.isArray(value) || value.length > songs.length) return false;
  const seen = new Set<string>();
  return value.every((track) => {
    if (
      !track ||
      typeof track !== 'object' ||
      !songs.includes(track.title) ||
      seen.has(track.title)
    )
      return false;
    seen.add(track.title);
    const number = songs.indexOf(track.title) + 1;
    return (
      !!(track.audioUrl || track.coverUrl) &&
      (['audio', 'cover'] as const).every((kind) => {
        const src = track[kind + 'Url'],
          ext = track[kind + 'Ext'];
        if (src === undefined) return ext === undefined;
        if (
          typeof src !== 'string' ||
          !(kind === 'audio' ? ['mp3', 'ogg', 'wav'] : ['jpg', 'png']).includes(ext)
        )
          return false;
        const parts =
          /^\/web-api\/chart-media\.php\?event=[1-9]\d*&track=(\d+)&kind=(audio|cover)&v=[a-f\d]{24}$/.exec(
            src,
          );
        return !!parts && Number(parts[1]) === number && parts[2] === kind;
      })
    );
  });
}

export type EventProfile = {
  mode: EventMode;
  theme: string;
  songs: string[];
  tracks?: EventTrack[];
  bannerUrl: string;
  teaserBannerUrl?: string;
  titleImageUrl: string;
  rulesMarkdown?: string;
  campaign?: EventDesign;
  fontUrl?: string;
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
export function isEventProfile(
  value: unknown,
  concealed = false,
  songsConcealed = concealed,
): value is EventProfile {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    eventMode(p.mode) &&
    (p.fontUrl === undefined ||
      (!concealed &&
        eventFontUrl(p.fontUrl) &&
        isEventFont((p.campaign as EventDesign | undefined)?.font))) &&
    (!(p.campaign as EventDesign | undefined)?.font || !!p.fontUrl) &&
    (p.teaserBannerUrl === undefined ||
      p.teaserBannerUrl === '' ||
      eventImage(p.teaserBannerUrl)) &&
    (!concealed ||
      (p.theme === '' &&
        p.bannerUrl === '' &&
        p.titleImageUrl === '' &&
        !p.campaign &&
        !p.rulesMarkdown)) &&
    (!songsConcealed || p.tracks === undefined) &&
    typeof p.theme === 'string' &&
    (!concealed && p.mode === 'theme') === Boolean(p.theme.trim()) &&
    Array.isArray(p.songs) &&
    p.songs.length <= 12 &&
    (!songsConcealed && p.mode === 'limited') === Boolean(p.songs.length) &&
    p.songs.every((song) => typeof song === 'string' && song.trim()) &&
    (p.tracks === undefined || validTracks(p.tracks, p.songs)) &&
    [p.bannerUrl, p.titleImageUrl].every((url) => url === '' || eventImage(url)) &&
    (p.titleSlots === undefined || isTitleSlots(p.titleSlots)) &&
    (p.titlePlacement === undefined || isTitlePlacement(p.titlePlacement)) &&
    (p.rulesMarkdown === undefined || typeof p.rulesMarkdown === 'string')
  );
}
