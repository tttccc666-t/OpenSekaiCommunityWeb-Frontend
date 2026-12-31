import { difficulties, MAX_CHART_LEVEL, type Difficulty } from './types';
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

interface Recommendation {
  id: number;
  coverUrl: string;
  title: string;
  playLevel: number;
  difficulty: Difficulty;
  isPlus: boolean;
  reason?: string;
}

function validPick(p: Recommendation) {
  return (
    p &&
    Number.isSafeInteger(p.id) &&
    p.id > 0 &&
    typeof p.coverUrl === 'string' &&
    p.coverUrl.startsWith('/web-api/cover.php?id=' + p.id + '&v=') &&
    /^\/web-api\/cover\.php\?id=\d+&v=\d+$/.test(p.coverUrl) &&
    typeof p.title === 'string' &&
    Array.from(p.title).length <= 120 &&
    difficulties.includes(p.difficulty) &&
    Number.isInteger(p.playLevel) &&
    p.playLevel >= 0 &&
    p.playLevel <= MAX_CHART_LEVEL &&
    typeof p.isPlus === 'boolean' &&
    (p.reason === undefined || (typeof p.reason === 'string' && Array.from(p.reason).length <= 100))
  );
}

export function parseSmartResult(raw: unknown) {
  const filters = parseSmartFilter(raw);
  const { answer, recommendations } = raw as {
    answer?: string;
    recommendations?: Recommendation[];
  };
  // Old responses with filters only remain usable during deployment.
  if (answer === undefined && recommendations === undefined) return { filters };
  if (
    typeof answer !== 'string' ||
    Array.from(answer).length > 140 ||
    !Array.isArray(recommendations) ||
    recommendations.length > 3 ||
    !recommendations.every(validPick) ||
    new Set(recommendations.map((p) => p.id)).size !== recommendations.length
  )
    throw new Error('Invalid recommendations');
  return { filters, answer, recommendations };
}
