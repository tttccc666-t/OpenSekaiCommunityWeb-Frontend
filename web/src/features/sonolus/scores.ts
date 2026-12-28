import { readJson } from '../../lib/http';

const grades = ['allPerfect', 'fullCombo', 'pass', 'fail'] as const;
export type Grade = (typeof grades)[number];
export const gradeText = {
  allPerfect: 'AP',
  fullCombo: 'FC',
  pass: 'CLEAR',
  fail: 'FAIL',
} as const;
export interface Score {
  zone?: 'quality' | 'beginner' | 'abstract';
  id: number;
  chartId: number;
  revision: number;
  title: string;
  difficulty: string;
  level: string;
  available: boolean;
  hasReplay?: boolean;
  ranked?: boolean;
  shareKey?: string | null;
  grade: Grade;
  standard: boolean;
  playedAt: number;
  submittedAt: number;
  achievement: number;
  points: number | null;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  combo: number;
  arcadeScore: number;
  accuracyScore: number;
  total: number;
}
export interface ScoreBook {
  viewerId: number;
  visible: boolean;
  rating: number | null;
  b30: number | null;
  b50: number | null;
  count: number;
  best: Score[];
  recent: Score[];
  page: number;
  pages: number;
  total: number;
}
const record = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
const count = (x: unknown) => Number.isSafeInteger(x) && Number(x) >= 0;
export function validPlayerRating(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < 1000;
}
function score(x: unknown): x is Score {
  return (
    record(x) &&
    [
      'id',
      'chartId',
      'revision',
      'playedAt',
      'submittedAt',
      'perfect',
      'great',
      'good',
      'miss',
      'total',
      'combo',
      'arcadeScore',
      'accuracyScore',
    ].every((k) => count(x[k])) &&
    Number(x.chartId) > 0 &&
    Number(x.total) > 0 &&
    Number(x.combo) <= Number(x.total) &&
    Number(x.perfect) + Number(x.great) + Number(x.good) + Number(x.miss) <= Number(x.total) &&
    ['title', 'difficulty', 'level'].every((k) => typeof x[k] === 'string') &&
    typeof x.available === 'boolean' &&
    (x.hasReplay === undefined || typeof x.hasReplay === 'boolean') &&
    (x.ranked === undefined || typeof x.ranked === 'boolean') &&
    (x.shareKey == null ||
      (x.hasReplay === true &&
        typeof x.shareKey === 'string' &&
        /^[a-f0-9]{48}$/.test(x.shareKey))) &&
    typeof x.standard === 'boolean' &&
    (x.zone === undefined ||
      x.zone === 'quality' ||
      ((x.zone === 'beginner' || x.zone === 'abstract') &&
        x.points === null &&
        !x.hasReplay &&
        !x.ranked &&
        !x.shareKey)) &&
    grades.includes(x.grade as Grade) &&
    validPlayerRating(x.achievement) &&
    x.achievement <= 100 &&
    (x.points === null || validPlayerRating(x.points))
  );
}
export function parseScores(x: unknown, userId: number): ScoreBook {
  if (
    !record(x) ||
    x.viewerId !== userId ||
    typeof x.visible !== 'boolean' ||
    !['rating', 'b30', 'b50'].every((k) => x[k] === null || validPlayerRating(x[k])) ||
    x.rating !== x.b30 ||
    !['count', 'page', 'pages', 'total'].every((k) => count(x[k])) ||
    Number(x.page) < 1 ||
    Number(x.page) > Number(x.pages) ||
    !Array.isArray(x.best) ||
    x.best.length !== Math.min(50, Number(x.count)) ||
    !x.best.every(
      (s) => score(s) && s.available && s.standard && s.points !== null && s.grade !== 'fail',
    ) ||
    new Set(x.best.map((s: Score) => s.chartId)).size !== x.best.length ||
    Number(x.count) > Number(x.total) ||
    (x.count === 0) !== (x.rating === null) ||
    (x.count === 0) !== (x.b50 === null) ||
    Number(x.pages) !== Math.max(1, Math.ceil(Number(x.total) / 10)) ||
    !Array.isArray(x.recent) ||
    x.recent.length > 10 ||
    !x.recent.every(score)
  )
    throw Error('Invalid score response');
  return x as unknown as ScoreBook;
}
export async function readScores(userId: number, page: number, signal: AbortSignal) {
  return parseScores(
    await readJson('/web-api/social.php?view=sonolus-scores&page=' + page, signal),
    userId,
  );
}
