import type { LocationQuery } from 'vue-router';
import { filterQuery, parseFilter } from './query';

const catalogKeys = [
  'q',
  'sort',
  'zone',
  'difficulty_mode',
  'trait',
  'exclude_trait',
  'level_type',
  'level_plus',
  'difficulty',
  'level_min',
  'level_max',
  'page',
] as const;

export function hasExplicitCatalogQuery(query: LocationQuery): boolean {
  return catalogKeys.some((key) => Object.prototype.hasOwnProperty.call(query, key));
}

/** Search terms and pagination are intentionally never part of remembered filters. */
export function rememberedCatalogQuery(query: LocationQuery): Record<string, string> {
  const remembered = filterQuery({ ...parseFilter(query), q: '' });
  delete remembered.page;
  return remembered;
}

export function initialCatalogQuery(
  query: LocationQuery,
  remember: boolean,
  saved: LocationQuery | null,
): LocationQuery {
  if (!remember || hasExplicitCatalogQuery(query) || !saved) return query;
  const remembered = rememberedCatalogQuery(saved);
  return Object.keys(remembered).length ? { ...query, ...remembered } : query;
}

export function mergeCatalogQuery(
  query: LocationQuery,
  next: Record<string, string>,
): LocationQuery {
  const merged = { ...query };
  if (merged.lost === '67') delete merged.lost;
  for (const key of catalogKeys) delete merged[key];
  return { ...merged, ...next };
}
