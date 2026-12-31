import { filterQuery, parseFilter } from './query';

// Refuse a malformed response as a whole. Never pass arbitrary keys through
// to the router (including page, per_page or random).
export function parseSmartFilter(raw: unknown) {
  const filters = (raw as { filters?: unknown })?.filters;
  const invalid = () => {
    throw new Error('Invalid smart search response');
  };
  if (!filters || typeof filters !== 'object' || Array.isArray(filters)) return invalid();
  const pairs = Object.entries(filters);
  if (!pairs.length || pairs.some(([, v]) => typeof v !== 'string')) return invalid();
  const parsed = parseFilter(filters as Record<string, string>);
  const clean = filterQuery(parsed);
  if (
    parsed.level_min > parsed.level_max ||
    pairs.some(
      ([k, v]) =>
        k === 'page' ||
        (k === 'sort' && v === 'new' ? false : !Object.hasOwn(clean, k) || clean[k] !== v),
    )
  )
    return invalid();
  return parsed;
}
