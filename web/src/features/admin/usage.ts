import { toolKeys, type ToolKey } from '../../lib/toolUsage';

interface Totals {
  plays: number;
  players: number;
  fc: number;
  ap: number;
}
interface Usage {
  summary: Totals;
  daily: Array<Totals & { day: string }>;
  popular: Array<{ chartId: number; title: string; plays: number; players: number }>;
  tools: Array<{ tool: ToolKey; uses: number; users: number; anonymous: number }>;
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0;
const totals = (v: unknown) =>
  object(v) &&
  count(v.plays) &&
  count(v.players) &&
  count(v.fc) &&
  count(v.ap) &&
  v.plays >= v.players &&
  v.plays >= v.fc &&
  v.fc >= v.ap;
export function parseUsage(v: unknown, days: number): Usage {
  if (
    !object(v) ||
    !totals(v.summary) ||
    !Array.isArray(v.daily) ||
    v.daily.length !== days ||
    !v.daily.every(
      (d) => totals(d) && typeof d.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.day),
    ) ||
    !Array.isArray(v.popular) ||
    v.popular.length > 10 ||
    !v.popular.every(
      (i) =>
        object(i) &&
        count(i.chartId) &&
        i.chartId > 0 &&
        typeof i.title === 'string' &&
        count(i.plays) &&
        count(i.players) &&
        i.players <= i.plays,
    ) ||
    !Array.isArray(v.tools) ||
    v.tools.length !== toolKeys.length ||
    new Set(v.tools.map((t) => t?.tool)).size !== toolKeys.length ||
    !v.tools.every(
      (i) =>
        object(i) &&
        toolKeys.includes(i.tool as ToolKey) &&
        count(i.uses) &&
        count(i.users) &&
        count(i.anonymous) &&
        i.users + i.anonymous <= i.uses,
    )
  )
    throw Error('Invalid aggregate');
  return v as unknown as Usage;
}
