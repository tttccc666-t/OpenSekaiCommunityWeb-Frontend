import { readJson, requestJson } from '../../../lib/http';
import { validOrigin } from '../contract';
import type { Score } from '../scores';

export type Summary = Pick<
  Score,
  'grade' | 'combo' | 'arcadeScore' | 'accuracyScore' | 'total' | 'standard'
>;
export type Attachment = Summary & { shareKey: string | null };
export type MyEntry = Attachment & { id: number; playedAt: number };
export interface Board {
  viewerId: number | null;
  items: (Summary & { rank: number; name: string; userId: number })[];
  mine: MyEntry[];
  page: number;
  pages: number;
  total: number;
}
export interface Descriptor {
  owner: boolean;
  id: number | null;
  shareKey: string | null;
  chartId: number;
  title: string;
  difficulty: string;
  level: string;
  origin: string;
  revision: number;
  score: Summary & Pick<Score, 'perfect' | 'great' | 'good' | 'miss'>;
  levelData: string;
  replayData: string;
  options: string;
}

const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
const number = (x: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): x is number =>
  Number.isSafeInteger(x) && Number(x) >= min && Number(x) <= max;
export const validKey = (x: unknown): x is string =>
  typeof x === 'string' && /^[a-f0-9]{48}$/.test(x);
export const replayPath = (name: string) => '/preview?replay=' + encodeURIComponent(name);
export const sharedPath = (key: string) => replayPath('share') + '#' + key;

function isSummary(v: unknown): v is Summary {
  return (
    object(v) &&
    typeof v.standard === 'boolean' &&
    typeof v.grade === 'string' &&
    ['allPerfect', 'fullCombo', 'pass', 'fail'].includes(v.grade) &&
    number(v.combo) &&
    number(v.total, 1, 100000) &&
    v.combo <= v.total &&
    number(v.arcadeScore, 0, 1000000) &&
    number(v.accuracyScore, 0, 1000000)
  );
}
function hasLink(v: unknown): v is Attachment {
  return object(v) && (v.shareKey === null || validKey(v.shareKey)) && isSummary(v);
}
// A public card contains only the score summary and an explicitly shared
// replay key. Owner-only fields such as the result ID never belong here.
export function isAttachment(v: unknown): v is Attachment {
  return hasLink(v) && Object.keys(v).length === 7;
}
export function parseBoard(v: unknown): Board {
  if (
    !object(v) ||
    !number(v.total) ||
    !(v.viewerId === null || number(v.viewerId, 1)) ||
    !number(v.pages, 1) ||
    v.pages !== Math.max(1, Math.ceil(v.total / 20)) ||
    !number(v.page, 1, v.pages) ||
    !Array.isArray(v.items) ||
    v.items.length !== Math.min(20, v.total - 20 * (v.page - 1)) ||
    !Array.isArray(v.mine) ||
    (v.viewerId === null && v.mine.length > 0) ||
    v.mine.length > 50 ||
    !v.items.every(
      (p) =>
        object(p) &&
        Object.keys(p).length === 9 &&
        number(p.rank, 1) &&
        number(p.userId, 1) &&
        typeof p.name === 'string' &&
        p.standard === true &&
        p.grade !== 'fail' &&
        isSummary(p),
    ) ||
    !v.mine.every(
      (p) =>
        object(p) &&
        Object.keys(p).length === 9 &&
        number(p.id, 1) &&
        number(p.playedAt, 1, 8640000000000000) &&
        hasLink(p),
    )
  )
    throw Error('Invalid leaderboard');
  return v as unknown as Board;
}
export async function readBoard(chart: number, page: number, signal: AbortSignal) {
  return parseBoard(
    await readJson(
      '/web-api/social.php?view=sonolus-board&chart_id=' + chart + '&page=' + page,
      signal,
    ),
  );
}
export function replayQuery(name: unknown) {
  if (typeof name === 'string') {
    if (/^own-[1-9][0-9]{0,15}$/.test(name) && number(Number(name.slice(4)), 1))
      return 'id=' + name.slice(4);
    if (name.startsWith('share-') && validKey(name.slice(6))) return 'key=' + name.slice(6);
  }
  throw Error('Invalid replay link');
}
export async function readReplay(name: unknown, signal: AbortSignal) {
  const query = replayQuery(name);
  const shared = query.startsWith('key=');
  const v = await requestJson<unknown>(
    '/web-api/social.php?view=sonolus-replay&' + (shared ? 'shared=1' : query),
    {
      signal,
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: shared ? { 'X-OJSK-Replay': query.slice(4) } : {},
    },
  );
  if (
    !object(v) ||
    !validOrigin(v.origin) ||
    typeof v.owner !== 'boolean' ||
    (v.owner ? !number(v.id, 1) : v.id !== null) ||
    !(v.shareKey === null || validKey(v.shareKey)) ||
    !(query.startsWith('id=')
      ? v.owner && query === 'id=' + v.id
      : query === 'key=' + v.shareKey) ||
    !number(v.chartId, 1) ||
    !number(v.revision) ||
    !isSummary(v.score) ||
    !object(v.score) ||
    !['title', 'difficulty', 'level', 'levelData', 'replayData', 'options'].every(
      (k) => typeof v[k] === 'string',
    )
  )
    throw Error('Invalid replay response');
  const score = v.score as Summary & Record<string, unknown>;
  if (!['perfect', 'great', 'good', 'miss'].every((k) => number(score[k], 0, score.total)))
    throw Error('Invalid replay summary');
  return v as unknown as Descriptor;
}
