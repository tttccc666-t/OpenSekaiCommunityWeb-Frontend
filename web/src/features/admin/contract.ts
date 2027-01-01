import { allowed, banPolicy, validAccess, type StaffAccess } from '../account/staff';
import type { AccountUser } from '../account/contract';
import { tr } from '../../i18n';
import { isListingFields, isVersion, type ListingFields } from '../listings/edits';
import { isSummary, type RatingSummary } from '../rating/contract';
import type { Zone } from '../catalog/types';
export const adminTabs = [
  {
    id: 'users',
    get label() {
      return tr('用户管理');
    },
    icon: 'users',
  },
  {
    id: 'charts',
    get label() {
      return tr('谱面管理');
    },
    icon: 'music',
  },
  {
    id: 'comment-reports',
    get label() {
      return tr('评论举报');
    },
    icon: 'shield',
  },
  {
    id: 'chart-reports',
    get label() {
      return tr('谱面举报');
    },
    icon: 'shield',
  },
  {
    id: 'listings',
    get label() {
      return tr('上架申请');
    },
    icon: 'upload',
  },
  {
    id: 'staff',
    get label() {
      return tr('封禁审批');
    },
    icon: 'shield',
  },
  {
    id: 'domains',
    get label() {
      return tr('邮箱域管理');
    },
    icon: 'mail',
  },
] as const;
export type AdminTab = (typeof adminTabs)[number]['id'];
export function canReadTab(user: AccountUser | null | undefined, tab: AdminTab) {
  if (tab === 'staff') return !!user?.isOwner;
  if (tab === 'domains') return allowed(user, 'domains') && banPolicy(user) === 'direct';
  if (tab === 'comment-reports' || tab === 'chart-reports') return allowed(user, 'reports');
  return allowed(user, tab);
}
export const banStates = ['pending', 'active', 'declined', 'expired', 'lifted', 'void'] as const;
export type BanState = (typeof banStates)[number];
export interface BanCase {
  id: number;
  userId: number;
  username: string;
  requestedBy: string;
  requestedAt: number;
  state: BanState;
  reason: string;
  note: string;
  minutes: number;
  expiresAt: number | null;
}
export interface AdminUser {
  access?: StaffAccess;
  banPending?: boolean;
  banUntil?: number | null;
  id: number;
  username: string;
  email: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  isOwner: boolean;
  isBanned: boolean;
  verificationType: '' | 'yellow' | 'blue';
  verificationDescription: string;
  createdAt: string;
  chartCount: number;
  usedCount: number;
  canManage: boolean;
  canSetRole: boolean;
}
export interface AdminChart {
  canEdit?: boolean;
  id: number;
  title: string;
  scoreTitle: string;
  difficulty: string;
  playLevel: number;
  isPlus?: boolean;
  status: string;
  zone: Zone;
  views: number;
  downloads: number;
  createdAt: string;
  author: { id: number; username: string };
  coverUrl: string | null;
  imageUrl: string | null;
  chartUrl: string | null;
  previewUrl: string | null;
}
export interface AdminCommentReport {
  id: number;
  commentId: number;
  chartId: number;
  chartTitle: string;
  body: string;
  commentStatus: string;
  reason: string;
  reporterName: string;
  authorName: string;
  createdAt: string;
}
export interface AdminChartReport {
  id: number;
  chartId: number;
  chartTitle: string;
  authorName: string;
  difficulty: string;
  playLevel: number;
  isPlus?: boolean;
  status: string;
  statusLocked: boolean;
  ownChart: boolean;
  canReview: boolean;
  canWarn: boolean;
  pendingCount: number;
  lastReportId: number;
  version: string;
  coverUrl: string | null;
  imageUrl: string | null;
  chartUrl: string | null;
  previewUrl: string | null;
  zone: Zone;
  reason: string;
  details: string;
  reporterName: string;
  createdAt: string;
}
export interface AdminListing {
  fields?: ListingFields;
  editVersion?: string;
  analysis?: RatingSummary;
  id: number;
  revision: number;
  chartId: number;
  chartTitle: string;
  statement: string;
  username: string;
  difficulty: string;
  playLevel: number;
  isPlus?: boolean;
  zone: Zone;
  createdAt: string;
  coverUrl: string | null;
  imageUrl: string | null;
  chartUrl: string | null;
  previewUrl: string | null;
}
export interface AdminDomain {
  id: number;
  domain: string;
  reason: string;
  createdAt: string;
}
export type AdminItem =
  | AdminUser
  | AdminChart
  | AdminCommentReport
  | AdminChartReport
  | AdminListing
  | BanCase
  | AdminDomain;
export interface AdminPage {
  tab: AdminTab;
  actorId: number;
  actor: { id: number; isOwner: boolean };
  counts: {
    users: number;
    charts: number;
    commentReports: number;
    chartReports: number;
    listings: number;
    staff?: number;
    tickets?: number;
    events?: number;
    contributions?: number;
    translationReports?: number;
  };
  items: AdminItem[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
}
const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
const integer = (x: unknown, min = 0): x is number => Number.isSafeInteger(x) && Number(x) >= min;
const text = (x: unknown): x is string => typeof x === 'string' && x.length <= 20000;
const zone = (x: unknown): x is Zone => ['quality', 'beginner', 'abstract'].includes(String(x));
export function isAdminTab(x: unknown): x is AdminTab {
  return adminTabs.some((tab) => tab.id === x);
}
/** No arbitrary origins, protocol-relative navigation or JavaScript URLs. */
export function adminMedia(x: unknown): boolean {
  return (
    x === null ||
    (typeof x === 'string' &&
      /^\/web-api\/(?:cover|chart-media)\.php\?/.test(x) &&
      !/[\\\u0000-\u0020]/.test(x))
  );
}
function links(x: Record<string, unknown>) {
  return (
    adminMedia(x.coverUrl) &&
    adminMedia(x.imageUrl) &&
    ['chart', 'preview'].every(
      (key) => x[`${key}Url`] === null || x[`${key}Url`] === `/next/${key}?id=${x.chartId ?? x.id}`,
    )
  );
}
export function parseAdminPage(value: unknown, tab: AdminTab, actorId: number): AdminPage {
  const fail = () => new Error(tr('管理数据格式异常，请重新加载。'));
  if (
    !record(value) ||
    value.tab !== tab ||
    value.actorId !== actorId ||
    !record(value.actor) ||
    value.actor.id !== actorId ||
    typeof value.actor.isOwner !== 'boolean' ||
    !record(value.counts) ||
    !['users', 'charts', 'commentReports', 'chartReports', 'listings'].every((k) =>
      integer((value.counts as Record<string, unknown>)[k]),
    ) ||
    !['staff', 'tickets', 'events', 'contributions', 'translationReports'].every((k) => {
      const count = (value.counts as Record<string, unknown>)[k];
      return count === undefined || integer(count);
    }) ||
    !integer(value.total) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    value.page > value.pages ||
    !integer(value.perPage, 1) ||
    value.perPage > 30 ||
    !Array.isArray(value.items) ||
    value.items.length > value.perPage
  )
    throw fail();
  for (const x of value.items) {
    if (!record(x) || !integer(x.id, 1)) throw fail();
    if (tab === 'staff') {
      if (
        !value.actor.isOwner ||
        !integer(x.userId, 1) ||
        !integer(x.minutes) ||
        x.minutes > 5256000 ||
        !integer(x.requestedAt, 1) ||
        !['username', 'requestedBy', 'reason', 'note'].every((k) => text(x[k])) ||
        !banStates.some((s) => s === x.state) ||
        !(x.expiresAt === null || integer(x.expiresAt, 1))
      )
        throw fail();
      continue;
    }
    if (!text(x.createdAt)) throw fail();
    if (tab === 'users') {
      if (
        ('access' in x &&
          (!value.actor.isOwner || !x.isAdmin || x.isOwner || !validAccess(x.access))) ||
        ('banPending' in x && typeof x.banPending !== 'boolean') ||
        ('banUntil' in x && x.banUntil !== null && !integer(x.banUntil, 1)) ||
        !['username', 'email', 'verificationDescription'].every((k) => text(x[k])) ||
        !['isAdmin', 'isOwner', 'isBanned', 'canManage', 'canSetRole'].every(
          (k) => typeof x[k] === 'boolean',
        ) ||
        !['', 'yellow', 'blue'].includes(String(x.verificationType)) ||
        !integer(x.chartCount) ||
        !integer(x.usedCount) ||
        !(
          x.avatarUrl === null ||
          (text(x.avatarUrl) &&
            !/[\\\u0000-\u0020]/.test(x.avatarUrl) &&
            (/^\/web-api\/(cover|chart-media)\.php\?/.test(x.avatarUrl) ||
              /^https:\/\/[^/]/.test(x.avatarUrl)))
        )
      )
        throw fail();
    } else if (tab === 'charts') {
      if (
        (x.canEdit !== undefined && typeof x.canEdit !== 'boolean') ||
        !['title', 'scoreTitle', 'difficulty', 'status'].every((k) => text(x[k])) ||
        !zone(x.zone) ||
        typeof x.playLevel !== 'number' ||
        !Number.isFinite(x.playLevel) ||
        !integer(x.views) ||
        !integer(x.downloads) ||
        !record(x.author) ||
        !integer(x.author.id, 1) ||
        !text(x.author.username) ||
        !links(x)
      )
        throw fail();
    } else if (tab === 'domains') {
      if (!text(x.domain) || !/^[a-z0-9.-]{3,253}$/.test(x.domain) || !text(x.reason)) throw fail();
    } else {
      if (!integer(x.chartId, 1) || !text(x.chartTitle)) throw fail();
      if (
        tab === 'comment-reports' &&
        (!integer(x.commentId, 1) ||
          !['body', 'commentStatus', 'reason', 'reporterName', 'authorName'].every((k) =>
            text(x[k]),
          ))
      )
        throw fail();
      if (
        tab === 'chart-reports' &&
        (!zone(x.zone) ||
          !['reason', 'details', 'reporterName', 'authorName', 'difficulty', 'status'].every((k) =>
            text(x[k]),
          ) ||
          !['statusLocked', 'ownChart', 'canReview', 'canWarn'].every(
            (k) => typeof x[k] === 'boolean',
          ) ||
          !integer(x.pendingCount, 1) ||
          !integer(x.lastReportId, x.id) ||
          !text(x.version) ||
          !/^[a-f0-9]{64}$/.test(x.version) ||
          !Number.isFinite(x.playLevel) ||
          !links(x) ||
          (x.status !== 'published' &&
            [x.coverUrl, x.imageUrl, x.chartUrl, x.previewUrl].some((link) => link !== null)) ||
          (x.imageUrl !== null &&
            x.imageUrl !== `/web-api/chart-media.php?id=${x.chartId}&kind=image`) ||
          (x.coverUrl !== null &&
            (!text(x.coverUrl) ||
              !new RegExp(`^/web-api/cover[.]php[?]id=${x.chartId}&v=[1-9][0-9]*$`).test(
                x.coverUrl,
              ))))
      )
        throw fail();
      if (
        tab === 'listings' &&
        (!zone(x.zone) ||
          ((x.fields !== undefined || x.editVersion !== undefined) &&
            (!isListingFields(x.fields) || !isVersion(x.editVersion))) ||
          (x.analysis !== undefined && !isSummary(x.analysis)) ||
          !integer(x.revision, 1) ||
          (x.imageUrl !== null &&
            x.imageUrl !== `/web-api/chart-media.php?id=${x.chartId}&kind=image`) ||
          !['statement', 'username', 'difficulty'].every((k) => text(x[k])) ||
          typeof x.playLevel !== 'number' ||
          !Number.isFinite(x.playLevel) ||
          !links(x))
      )
        throw fail();
    }
  }
  return value as unknown as AdminPage;
}
export function adminQuery(tab: AdminTab, q: string, page = 1, zoneFilter = 'all') {
  const query = new URLSearchParams({ tab, page: String(page), per_page: '15' });
  if (q.trim()) query.set('q', q.trim().slice(0, 100));
  if (tab === 'charts' && zone(zoneFilter)) query.set('zone', zoneFilter);
  return query.toString();
}
