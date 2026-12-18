import type { LocationQuery } from 'vue-router';
import { pageFromQuery } from '../catalog/query';
import type { ArtistChartsFilter, ArtistsFilter } from './types';

export { pageFromQuery };
const scalar = (query: LocationQuery, key: string) =>
  typeof query[key] === 'string' ? (query[key] as string) : '';

export function parseArtistsFilter(query: LocationQuery): ArtistsFilter {
  const sort = scalar(query, 'sort');
  return {
    q: scalar(query, 'q').trim().slice(0, 100),
    sort: sort === 'new' || sort === 'name' ? sort : 'charts',
    yellow_only: scalar(query, 'yellow_only') === '1',
  };
}

export function artistsQuery(filter: ArtistsFilter, page = 1): Record<string, string> {
  const query: Record<string, string> = { page: String(page) };
  if (filter.q.trim()) query.q = filter.q.trim().slice(0, 100);
  if (filter.sort !== 'charts') query.sort = filter.sort;
  if (filter.yellow_only) query.yellow_only = '1';
  return query;
}

export function artistIdFromQuery(value: LocationQuery[string]): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d{0,15}$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export function parseArtistChartsFilter(query: LocationQuery): ArtistChartsFilter {
  const sort = scalar(query, 'sort');
  return {
    q: scalar(query, 'q').trim().slice(0, 100),
    sort: sort === 'hot' || sort === 'rating' ? sort : 'new',
  };
}

export function artistChartsQuery(
  id: number,
  filter: ArtistChartsFilter,
  page = 1,
): Record<string, string> {
  const query: Record<string, string> = { id: String(id), page: String(page) };
  if (filter.q.trim()) query.q = filter.q.trim().slice(0, 100);
  if (filter.sort !== 'new') query.sort = filter.sort;
  return query;
}

export function paginationItems(page: number, pages: number): number[] {
  return [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((value) => value > 0 && value <= pages)
    .sort((a, b) => a - b);
}

export function isPageTarget(target: number, pages: number): boolean {
  return Number.isSafeInteger(target) && target >= 1 && target <= pages;
}

export function memberDays(createdAt: string, now = Date.now()): number | null {
  // The API preserves legacy timestamp semantics; do not silently append UTC.
  const timestamp = Date.parse(createdAt.replace(' ', 'T'));
  if (!Number.isFinite(timestamp) || timestamp > now) return null;
  return Math.max(1, Math.floor((now - timestamp) / 86_400_000));
}
