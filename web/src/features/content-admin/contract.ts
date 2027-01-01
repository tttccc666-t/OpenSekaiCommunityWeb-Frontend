import { eventInstant, validPolicy, type EventPolicy } from '../community/eventPolicy';
import { tr } from '../../i18n';
import { isEventProfile, type EventProfile, type EventTrack } from '../community/eventProfile';
import { validRef } from './eventDraft';
export const contentResources = [
  {
    key: 'announcements',
    get label() {
      return tr('公告');
    },
    icon: 'bell',
  },
  {
    key: 'events',
    get label() {
      return tr('活动');
    },
    icon: 'calendar',
  },
  {
    key: 'friends',
    get label() {
      return tr('友情链接');
    },
    icon: 'external',
  },
  {
    key: 'sponsors',
    get label() {
      return tr('赞助者');
    },
    icon: 'heart',
  },
] as const;
export type ContentResource = (typeof contentResources)[number]['key'];
type BaseItem = { id: number; version: string; createdAt: string };
export type AnnouncementItem = BaseItem & {
  title: string;
  bodyMarkdown: string;
  authorId: number;
  updatedAt: string | null;
};
export type EventItem = BaseItem & {
  policy?: EventPolicy;
  profile?: EventProfile & {
    bannerRef: string;
    teaserBannerRef?: string;
    titleImageRef: string;
    tracks?: (EventTrack & { audioRef?: string; coverRef?: string })[];
  };
  hasEntries?: boolean;
  registrationOpensAt?: string;
  registrationCount?: number;
  title: string;
  summary: string;
  startsAt: string;
  endsAt: string;
  resultsMarkdown: string;
  authorId: number;
};
export type FriendItem = BaseItem & {
  name: string;
  url: string;
  description: string;
  sortOrder: number;
  visible: boolean;
  updatedAt: string;
};
export type SponsorItem = BaseItem & {
  name: string;
  displayText: string;
  avatarUrl: string;
  sortOrder: number;
  visible: boolean;
  updatedAt: string;
};
export type ContentItem = AnnouncementItem | EventItem | FriendItem | SponsorItem;
export type ContentPage = {
  resource: ContentResource;
  actorId: number;
  items: ContentItem[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
};
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, limit: number): value is string =>
  typeof value === 'string' &&
  value.length <= limit &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const integer = (value: unknown, min = 0) =>
  Number.isSafeInteger(value) && (value as number) >= min;
const invalid = () => new Error(tr('内容管理响应格式异常，请刷新后重试。'));
export function isContentResource(value: unknown): value is ContentResource {
  return contentResources.some((item) => item.key === value);
}
function safeImage(value: unknown): value is string {
  if (value === '') return true;
  if (typeof value !== 'string' || value.length > 4096 || /[\\\s\u0000-\u001f\u007f]/.test(value))
    return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
}
export function parseContentPage(
  value: unknown,
  resource: ContentResource,
  actorId: number,
): ContentPage {
  if (
    !object(value) ||
    value.actorId !== actorId ||
    value.resource !== resource ||
    !Array.isArray(value.items) ||
    !integer(value.total) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    !integer(value.perPage, 1) ||
    (value.perPage as number) > 30 ||
    value.items.length > (value.perPage as number) ||
    (value.page as number) > (value.pages as number)
  )
    throw invalid();
  const ids = new Set<number>();
  for (const item of value.items) {
    if (
      !object(item) ||
      !integer(item.id, 1) ||
      ids.has(item.id as number) ||
      typeof item.version !== 'string' ||
      !/^[a-f0-9]{64}$/.test(item.version) ||
      !text(item.createdAt, 40)
    )
      throw invalid();
    ids.add(item.id as number);
    if (
      resource === 'announcements' &&
      (!text(item.title, 240) ||
        !text(item.bodyMarkdown, 24000) ||
        !integer(item.authorId, 1) ||
        !(item.updatedAt === null || text(item.updatedAt, 40)))
    )
      throw invalid();
    if (
      resource === 'events' &&
      (!text(item.title, 240) ||
        !text(item.summary, 4000) ||
        (item.registrationOpensAt === undefined
          ? item.registrationCount !== undefined
          : typeof item.registrationOpensAt !== 'string' ||
            !Number.isFinite(eventInstant(item.registrationOpensAt)) ||
            !integer(item.registrationCount)) ||
        (item.hasEntries !== undefined && typeof item.hasEntries !== 'boolean') ||
        (item.policy !== undefined && !validPolicy(item.policy)) ||
        (item.profile !== undefined &&
          (!object(item.profile) ||
            !validRef(item.profile.bannerRef, 'banner') ||
            (item.profile.teaserBannerRef !== undefined &&
              !validRef(item.profile.teaserBannerRef, 'banner')) ||
            !validRef(item.profile.titleImageRef, 'title') ||
            !text(item.profile.rulesMarkdown, 12000) ||
            !isEventProfile(item.profile) ||
            (item.profile.fontUrl && !item.profile.campaign?.font?.reference) ||
            item.profile.tracks?.some(
              (row) =>
                ('audioUrl' in row &&
                  (!('audioRef' in row) || !row.audioRef || !validRef(row.audioRef, 'audio'))) ||
                ('coverUrl' in row &&
                  (!('coverRef' in row) || !row.coverRef || !validRef(row.coverRef, 'cover'))),
            ))) ||
        !text(item.resultsMarkdown, 24000) ||
        !text(item.startsAt, 40) ||
        !text(item.endsAt, 40) ||
        !integer(item.authorId, 1))
    )
      throw invalid();
    if (
      (resource === 'friends' || resource === 'sponsors') &&
      (!text(item.name, 160) ||
        !integer(item.sortOrder) ||
        (item.sortOrder as number) > 9999 ||
        typeof item.visible !== 'boolean' ||
        !text(item.updatedAt, 40))
    )
      throw invalid();
    if (resource === 'friends' && (!text(item.url, 2048) || !text(item.description, 600)))
      throw invalid();
    if (resource === 'sponsors' && (!text(item.displayText, 600) || !safeImage(item.avatarUrl)))
      throw invalid();
  }
  return value as unknown as ContentPage;
}
export function contentQuery(resource: ContentResource, q = '', page = 1, visibility = 'all') {
  return new URLSearchParams({
    resource,
    q,
    page: String(page),
    per_page: '15',
    visibility,
  }).toString();
}
export function contentName(item: ContentItem) {
  return 'title' in item ? item.title : item.name;
}
export function requestKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}
