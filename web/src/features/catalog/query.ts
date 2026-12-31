import type { LocationQuery } from 'vue-router';
import { ratingTraits } from '../rating/traits';
import { defaultFilter, difficulties, MAX_CHART_LEVEL, type CatalogFilter } from './types';
export function parseFilter(query: LocationQuery): CatalogFilter {
  const scalar = (key: string) => (typeof query[key] === 'string' ? (query[key] as string) : '');
  const level = (key: string, fallback: number) =>
    /^\d{1,10}$/.test(scalar(key)) && Number(scalar(key)) <= MAX_CHART_LEVEL
      ? Math.max(1, Number(scalar(key)))
      : fallback;
  return {
    q: scalar('q').slice(0, 100),
    sort: ['new', 'hot', 'level_asc', 'level_desc', 'rating'].includes(scalar('sort'))
      ? (scalar('sort') as CatalogFilter['sort'])
      : 'new',
    zone: ['quality', 'beginner', 'abstract'].includes(scalar('zone'))
      ? (scalar('zone') as CatalogFilter['zone'])
      : 'all',
    trait: ratingTraits.includes(scalar('trait')) ? scalar('trait') : '',
    exclude_trait:
      ratingTraits.includes(scalar('exclude_trait')) && scalar('trait') !== scalar('exclude_trait')
        ? scalar('exclude_trait')
        : '',
    level_type:
      ['level', 'estimate'].includes(scalar('difficulty_mode')) &&
      difficulties.includes(scalar('level_type') as CatalogFilter['difficulty'])
        ? (scalar('level_type') as CatalogFilter['difficulty'])
        : '',
    level_plus: scalar('difficulty_mode') === 'level' && scalar('level_plus') === '1',
    difficulty_mode: ['type', 'level', 'estimate'].includes(scalar('difficulty_mode'))
      ? (scalar('difficulty_mode') as CatalogFilter['difficulty_mode'])
      : 'none',
    difficulty: difficulties.includes(scalar('difficulty') as CatalogFilter['difficulty'])
      ? (scalar('difficulty') as CatalogFilter['difficulty'])
      : 'expert',
    level_min: level('level_min', 1),
    level_max: level('level_max', 40),
  };
}
export function pageFromQuery(value: LocationQuery[string]): number {
  return typeof value === 'string' && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
}
export function filterQuery(filter: CatalogFilter, page = 1): Record<string, string> {
  const query: Record<string, string> = { page: String(page) };
  for (const key of ['q', 'sort', 'zone', 'difficulty_mode'] as const)
    if (filter[key] !== defaultFilter[key]) query[key] = filter[key];
  if (filter.difficulty_mode === 'type') query.difficulty = filter.difficulty;
  if (filter.trait) query.trait = filter.trait;
  if (filter.exclude_trait && filter.exclude_trait !== filter.trait)
    query.exclude_trait = filter.exclude_trait;
  if (filter.difficulty_mode === 'level' || filter.difficulty_mode === 'estimate') {
    if (filter.level_type) query.level_type = filter.level_type;
    if (filter.level_plus && filter.difficulty_mode === 'level') query.level_plus = '1';
    query.level_min = String(filter.level_min);
    query.level_max = String(filter.level_max);
  }
  return query;
}
