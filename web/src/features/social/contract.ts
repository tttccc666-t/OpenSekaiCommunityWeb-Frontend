import { tr } from '../../i18n';
export interface InboxItem {
  id: number;
  type: string;
  title: string;
  body: string;
  url: string | null;
  isRead: boolean;
  createdAt: string;
}
export interface InboxPage {
  viewerId: number;
  items: InboxItem[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
  filter: 'all' | 'unread';
  unreadCount: number;
  throughId: number;
}
export interface FollowState {
  artistId: number;
  followers: number;
  following: boolean;
  canFollow: boolean;
  viewerId: number | null;
}
export interface FollowingPage {
  viewerId: number;
  items: {
    id: number;
    username: string;
    avatarUrl: string | null;
    verificationType: string;
    chartCount: number;
    followersCount: number;
    followedAt: string;
  }[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
  q: string;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, minimum = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
const text = (value: unknown, maximum: number): value is string =>
  typeof value === 'string' && value.length <= maximum;
function invalid(): never {
  throw new Error(tr('消息数据格式异常，请重新加载。'));
}
/** Defense in depth: even a malformed stored message can never navigate to an
 * action endpoint, another host, encoded redirect, or an unmigrated PHP page. */
export function socialRoute(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500 || /[\\\u0000-\u0020\u007f%]/.test(value))
    return null;
  if (!value.startsWith('/next/')) return null;
  const path = value.slice(5);
  if (
    /^\/(?:artists|inbox|following|events|announcements|about|sponsors|friends|account|upload|tickets|listings|my-charts)?$/.test(
      path,
    )
  )
    return path;
  if (
    /^\/(?:chart|artist|event|announcement|tickets|listings|my-chart)\?id=[1-9][0-9]{0,11}$/.test(
      path,
    )
  )
    return path;
  if (/^\/chart\?id=[1-9][0-9]{0,11}#comment-[1-9][0-9]{0,11}$/.test(path)) return path;
  if (/^\/chart-history\?id=[1-9][0-9]{0,11}&revision=[1-9][0-9]{0,11}$/.test(path)) return path;
  return null;
}
export function parseInbox(value: unknown, userId: number): InboxPage {
  if (
    !object(value) ||
    value.viewerId !== userId ||
    !integer(value.total) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    value.page > value.pages ||
    !integer(value.perPage, 1) ||
    value.perPage > 30 ||
    !integer(value.unreadCount) ||
    !integer(value.throughId) ||
    !['all', 'unread'].includes(String(value.filter)) ||
    !Array.isArray(value.items) ||
    value.items.length > value.perPage
  )
    invalid();
  const ids = new Set<number>();
  for (const item of value.items) {
    if (
      !object(item) ||
      !integer(item.id, 1) ||
      item.id > value.throughId ||
      ids.has(item.id) ||
      !text(item.type, 80) ||
      !text(item.title, 360) ||
      !text(item.body, 4000) ||
      !text(item.createdAt, 50) ||
      typeof item.isRead !== 'boolean' ||
      (item.url !== null && socialRoute(item.url) === null)
    )
      invalid();
    ids.add(item.id);
  }
  return value as unknown as InboxPage;
}
export function parseFollow(value: unknown, artistId: number, userId: number | null): FollowState {
  if (
    !object(value) ||
    value.artistId !== artistId ||
    value.viewerId !== userId ||
    !integer(value.followers) ||
    typeof value.following !== 'boolean' ||
    typeof value.canFollow !== 'boolean' ||
    (userId === null && (value.following || value.canFollow)) ||
    (userId === artistId && value.canFollow)
  )
    invalid();
  return value as unknown as FollowState;
}
export function parseReadAck(value: unknown, action: 'read' | 'read-all', userId: number) {
  if (
    !object(value) ||
    value.action !== action ||
    value.viewerId !== userId ||
    !integer(value.changed) ||
    !integer(value.unreadCount)
  )
    invalid();
  return { changed: value.changed, unreadCount: value.unreadCount };
}
export function parseFollowAck(value: unknown, artistId: number, userId: number) {
  if (!object(value) || value.action !== 'follow' || typeof value.replayed !== 'boolean') invalid();
  return parseFollow(value.artist, artistId, userId);
}
export function parseFollowing(value: unknown, userId: number): FollowingPage {
  if (
    !object(value) ||
    value.viewerId !== userId ||
    !integer(value.total) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    value.page > value.pages ||
    !integer(value.perPage, 1) ||
    value.perPage > 30 ||
    !text(value.q, 200) ||
    !Array.isArray(value.items) ||
    value.items.length > value.perPage
  )
    invalid();
  for (const item of value.items) {
    if (
      !object(item) ||
      !integer(item.id, 1) ||
      !text(item.username, 200) ||
      !text(item.verificationType, 10) ||
      !text(item.followedAt, 50) ||
      !integer(item.chartCount) ||
      !integer(item.followersCount) ||
      (item.avatarUrl !== null &&
        (!text(item.avatarUrl, 4096) ||
          /[\\\u0000-\u0020]/.test(item.avatarUrl) ||
          !/^(?:\/(?!\/)|https:\/\/)/.test(item.avatarUrl)))
    )
      invalid();
  }
  return value as unknown as FollowingPage;
}
