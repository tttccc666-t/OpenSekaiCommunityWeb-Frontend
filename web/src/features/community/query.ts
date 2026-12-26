import { locale, tr } from '../../i18n';
import type { LocationQuery } from 'vue-router';
import { eventMode } from './eventProfile';
import type { CommunityResource, EventPhase, ListFilter } from './types';

type QueryValue = LocationQuery[string] | undefined;
const first = (value: QueryValue): string =>
  typeof value === 'string'
    ? value
    : Array.isArray(value) && typeof value[0] === 'string'
      ? value[0]
      : '';
export function pageNumber(value: QueryValue): number {
  const text = first(value);
  const result = /^\d+$/.test(text) ? Number(text) : 1;
  return Number.isSafeInteger(result) && result > 0 ? result : 1;
}
export function detailId(value: QueryValue): number | null {
  const text = first(value);
  const id = /^\d+$/.test(text) ? Number(text) : 0;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
export function parseListFilter(query: LocationQuery): ListFilter {
  const state = first(query.state);
  const mode = first(query.mode);
  return {
    ...(eventMode(mode) ? { mode } : {}),
    q: Array.from(first(query.q).trim()).slice(0, 100).join(''),
    sort: first(query.sort) === 'old' ? 'old' : 'new',
    state: ['upcoming', 'active', 'ended'].includes(state) ? (state as EventPhase) : 'all',
  };
}
export function listQuery(
  resource: CommunityResource,
  filter: ListFilter,
  page = 1,
): Record<string, string> {
  const query: Record<string, string> = { page: String(page), per_page: '12' };
  const q = Array.from(filter.q.trim()).slice(0, 100).join('');
  if (q) query.q = q;
  if (resource === 'announcements' || resource === 'events') query.sort = filter.sort;
  if (resource === 'events') query.state = filter.state;
  if (resource === 'events' && filter.mode) query.mode = filter.mode;
  return query;
}
export const phaseLabel: Record<EventPhase, string> = {
  get upcoming() {
    return tr('即将开始');
  },
  get active() {
    return tr('进行中');
  },
  get ended() {
    return tr('已结束');
  },
  get unknown() {
    return tr('时间待定');
  },
};
export function dateText(value: string, includeTime = false): string {
  // Legacy timestamps are Shanghai wall time. Never reinterpret them in a visitor's time zone.
  const normalized = value.replace(' ', 'T');
  const parts =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.exec(
      normalized,
    );
  if (!parts) return tr('时间未提供');
  const [year, month, day, hour, minute, second] = parts.slice(1).map((part) => Number(part ?? 0));
  if (
    !year ||
    !month ||
    month > 12 ||
    !day ||
    day > new Date(Date.UTC(year!, month!, 0)).getUTCDate() ||
    hour! > 23 ||
    minute! > 59 ||
    second! > 59
  )
    return tr('时间未提供');
  const timestamp = Date.parse(
    /^\d{4}-\d{2}-\d{2}$/.test(normalized)
      ? `${normalized}T00:00:00+08:00`
      : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(normalized)
        ? `${normalized}+08:00`
        : normalized,
  );
  if (!Number.isFinite(timestamp)) return tr('时间未提供');
  return new Intl.DateTimeFormat(locale.value, {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
  }).format(timestamp);
}
