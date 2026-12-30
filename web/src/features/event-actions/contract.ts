import { validExtras, type EventExtras } from '../community/eventPolicy';
import { tr } from '../../i18n';
export type EventView = 'charts' | 'mine' | 'review';
export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export type ReviewFilter = 'all' | ReviewStatus;
export interface ParticipationEvent extends EventExtras {
  id: number;
  title: string;
  startsAt: string;
  endsAt: string;
  phase: 'upcoming' | 'active' | 'ended' | 'unknown';
  canSubmit: boolean;
}
export interface EventChartSummary {
  id: number;
  available: boolean;
  private?: boolean;
  title: string | null;
  scoreTitle: string | null;
  difficulty: string | null;
  playLevel: number | null;
  isPlus?: boolean;
  zone: string | null;
  coverUrl: string | null;
  imageUrl: string | null;
  detailUrl: string | null;
  previewUrl: string | null;
}
export interface EventChoice {
  chart: EventChartSummary;
  registered: boolean;
}
export interface ReviewEntry {
  eventId: number;
  chartId: number;
  event: { id: number; title: string };
  user: { id: number; username: string };
  chart: EventChartSummary;
  submittedAt: string;
  reviewStatus: ReviewStatus | null;
  reviewScore: number | null;
  reviewComment: string;
  version: string;
  canReview: boolean;
}
export interface EventActionPage<V extends EventView = EventView> {
  view: V;
  eventId: number;
  viewerId: number;
  isAdmin: boolean;
  event: ParticipationEvent | null;
  items: (V extends 'charts' ? EventChoice : ReviewEntry)[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
}
export interface EventAck {
  action: 'join' | 'review';
  eventId: number;
  chartId: number;
  viewerId: number;
  replayed: boolean;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, min = 0): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
const text = (value: unknown, max = 5000): value is string =>
  typeof value === 'string' && value.length <= max;
export const reviewStatusLabels: Record<ReviewStatus, string> = {
  get pending() {
    return tr('待评审');
  },
  get approved() {
    return tr('已通过');
  },
  get rejected() {
    return tr('未通过');
  },
};
export function scoreInput(value: string | number): number | null | 'invalid' {
  // Vue normalizes <input type="number"> to a number even without .number.
  if (typeof value === 'string' && value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 'invalid';
}
export function eventIdFromQuery(value: unknown): number {
  if (typeof value !== 'string' || !/^[0-9]{1,12}$/.test(value)) return 0;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}
export function requestKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}
function invalid(): never {
  throw new Error(tr('活动数据格式异常，请重新加载。'));
}
function media(value: unknown): value is string | null {
  if (value === null) return true;
  if (!text(value, 4096) || !value || /[\\\u0000-\u0020\u007f]/.test(value)) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password && !u.hash;
  } catch {
    return false;
  }
}
export function eventChartRoute(
  value: string | null,
  id: number,
  kind: 'chart' | 'preview' | 'my-chart' = 'chart',
): string | null {
  return value === `/next/${kind}?id=${id}` ? `/${kind}?id=${id}` : null;
}
export function parseSummary(value: unknown): EventChartSummary {
  if (!object(value) || !integer(value.id, 1) || typeof value.available !== 'boolean') invalid();
  const keys = [
    'title',
    'scoreTitle',
    'difficulty',
    'playLevel',
    'zone',
    'coverUrl',
    'imageUrl',
    'detailUrl',
    'previewUrl',
  ];
  if (!value.available) {
    if (keys.some((key) => value[key] !== null)) invalid();
    return value as unknown as EventChartSummary;
  }
  if (
    (value.private !== undefined && typeof value.private !== 'boolean') ||
    (value.private &&
      (value.coverUrl !== null || value.imageUrl !== null || value.previewUrl !== null)) ||
    !text(value.title, 1000) ||
    !text(value.scoreTitle, 1000) ||
    !text(value.difficulty, 30) ||
    !integer(value.playLevel) ||
    !text(value.zone, 30) ||
    !media(value.coverUrl) ||
    !media(value.imageUrl) ||
    (value.detailUrl !== null &&
      eventChartRoute(value.detailUrl as string, value.id, value.private ? 'my-chart' : 'chart') ===
        null) ||
    (value.previewUrl !== null &&
      eventChartRoute(value.previewUrl as string, value.id, 'preview') === null)
  )
    invalid();
  return value as unknown as EventChartSummary;
}
export function parseEventPage<V extends EventView>(
  value: unknown,
  view: V,
  eventId: number,
  viewerId: number,
): EventActionPage<V> {
  if (
    !object(value) ||
    value.view !== view ||
    value.eventId !== eventId ||
    value.viewerId !== viewerId ||
    typeof value.isAdmin !== 'boolean' ||
    (view === 'review' && !value.isAdmin) ||
    !integer(value.total) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    value.page > value.pages ||
    !integer(value.perPage, 1) ||
    value.perPage > 30 ||
    !Array.isArray(value.items) ||
    value.items.length > value.perPage
  )
    invalid();
  if (eventId === 0) {
    if (view !== 'review' || value.event !== null) invalid();
  } else {
    const event = value.event;
    if (
      !object(event) ||
      event.id !== eventId ||
      !validExtras(event) ||
      (event.concealed && event.canSubmit) ||
      !text(event.title, 1000) ||
      !text(event.startsAt, 50) ||
      !text(event.endsAt, 50) ||
      !['upcoming', 'active', 'ended', 'unknown'].includes(String(event.phase)) ||
      typeof event.canSubmit !== 'boolean' ||
      (event.canSubmit && event.phase !== 'active')
    )
      invalid();
  }
  const seen = new Set<string>();
  for (const item of value.items) {
    if (!object(item)) invalid();
    const chart = parseSummary(item.chart);
    if (view === 'charts') {
      if (typeof item.registered !== 'boolean' || seen.has(String(chart.id))) invalid();
      seen.add(String(chart.id));
    } else {
      if (
        !integer(item.eventId, 1) ||
        !integer(item.chartId, 1) ||
        chart.id !== item.chartId ||
        (eventId > 0 && item.eventId !== eventId) ||
        !object(item.event) ||
        item.event.id !== item.eventId ||
        !text(item.event.title, 1000) ||
        !object(item.user) ||
        !integer(item.user.id, 1) ||
        (view === 'mine' && item.user.id !== viewerId) ||
        !text(item.user.username, 200) ||
        !text(item.submittedAt, 50) ||
        (item.reviewStatus !== null &&
          !['pending', 'approved', 'rejected'].includes(String(item.reviewStatus))) ||
        (item.reviewScore !== null &&
          (typeof item.reviewScore !== 'number' ||
            !Number.isFinite(item.reviewScore) ||
            item.reviewScore < 0 ||
            item.reviewScore > 100)) ||
        !text(item.reviewComment, 5000) ||
        !text(item.version, 64) ||
        !/^[a-f0-9]{64}$/.test(item.version) ||
        typeof item.canReview !== 'boolean' ||
        (!chart.available &&
          (item.canReview || item.reviewScore !== null || item.reviewComment !== ''))
      )
        invalid();
      const key = `${item.eventId}:${item.chartId}`;
      if (seen.has(key)) invalid();
      seen.add(key);
    }
  }
  return value as unknown as EventActionPage<V>;
}
export function parseEventAck(
  value: unknown,
  action: 'join' | 'review',
  eventId: number,
  chartId: number,
  userId: number,
): EventAck {
  if (
    !object(value) ||
    value.action !== action ||
    value.eventId !== eventId ||
    value.chartId !== chartId ||
    value.viewerId !== userId ||
    typeof value.replayed !== 'boolean'
  )
    invalid();
  return value as unknown as EventAck;
}
