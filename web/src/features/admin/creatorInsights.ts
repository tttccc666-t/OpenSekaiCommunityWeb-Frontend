import {
  detailGroups,
  toolKeys,
  type DetailGroup,
  type DetailKey,
  type ToolKey,
} from '../../lib/toolUsage';

export interface Counters {
  uses: number;
  users: number;
  anonymous: number;
}
export interface OperationGroup extends Counters {
  group: DetailGroup;
  items: (Counters & { tool: DetailKey })[];
}
export interface Period extends Counters {
  repeatUsers: number;
  daily: (Counters & { day: string })[];
}
export interface Hourly {
  from: string;
  firstHour: number;
  through: number;
  daily: (number | null)[][];
  previous: (number | null)[] | null;
}
export interface Checkpoint {
  eligible: number;
  returned: number;
}
export const batchGroups = ['hold', 'ramp', 'pattern', 'arrange'] as const;
export const metrics = ['all', ...toolKeys, ...batchGroups] as const;
export const delays = [1, 7, 14] as const;
export interface CreatorInsights {
  previous: Period | null;
  hours: Hourly | null;
  groups: OperationGroup[];
  pairs: { first: ToolKey; second: ToolKey; users: number }[];
  retention: { from: string; rows: { metric: (typeof metrics)[number]; checks: Checkpoint[] }[] };
}

const obj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const amount = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0;
const hour = (v: unknown): v is number => amount(v) && v < 24;
const line = (v: unknown) =>
  Array.isArray(v) && v.length === 24 && v.every((h) => h === null || amount(h));
const date = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
function counters(v: unknown): v is Counters & Record<string, unknown> {
  return (
    obj(v) &&
    amount(v.uses) &&
    amount(v.users) &&
    amount(v.anonymous) &&
    v.users + v.anonymous <= v.uses
  );
}
const hourValid = (v: unknown, days: number) =>
  v === null ||
  (obj(v) &&
    date(v.from) &&
    hour(v.firstHour) &&
    hour(v.through) &&
    (days === 1 ? line(v.previous) : v.previous === null) &&
    Array.isArray(v.daily) &&
    v.daily.length === days &&
    v.daily.every(line));

function periodValid(v: unknown, days: number, start: string) {
  if (v === null) return true;
  if (
    !counters(v) ||
    !amount(v.repeatUsers) ||
    v.repeatUsers > v.users ||
    v.users + v.repeatUsers + v.anonymous > v.uses ||
    !Array.isArray(v.daily) ||
    v.daily.length !== days
  )
    return false;
  return (
    v.daily.every(
      (d, i) =>
        counters(d) &&
        d.users <= v.users &&
        date(d.day) &&
        Date.parse(start) - Date.parse(d.day) === (days - i) * 86400000,
    ) &&
    v.daily.reduce((s, d) => s + d.uses, 0) === v.uses &&
    v.daily.reduce((s, d) => s + d.anonymous, 0) === v.anonymous
  );
}

const groups = Object.keys(detailGroups) as DetailGroup[];
function validGroup(g: unknown, index: number) {
  const expected = groups[index];
  if (!expected || !counters(g) || g.group !== expected || !Array.isArray(g.items)) return false;
  const keys = detailGroups[expected];
  return (
    g.items.length === keys.length &&
    g.items.every((t, i) => counters(t) && t.tool === keys[i] && t.users <= g.users) &&
    g.items.reduce((s, t) => s + t.uses, 0) === g.uses &&
    g.items.reduce((s, t) => s + t.anonymous, 0) === g.anonymous
  );
}
function validPair(p: unknown, users: number) {
  return (
    obj(p) &&
    toolKeys.includes(p.first as ToolKey) &&
    toolKeys.includes(p.second as ToolKey) &&
    String(p.first) < String(p.second) &&
    amount(p.users) &&
    p.users > 0 &&
    p.users <= users
  );
}
function validRetention(v: unknown, index: number) {
  return (
    obj(v) &&
    v.metric === metrics[index] &&
    Array.isArray(v.checks) &&
    v.checks.length === delays.length &&
    v.checks.every(
      (c, i, a) =>
        obj(c) &&
        amount(c.returned) &&
        amount(c.eligible) &&
        c.returned <= c.eligible &&
        (!i || c.eligible <= a[i - 1].eligible),
    )
  );
}

export function validInsights(
  v: unknown,
  days: number,
  start: string,
  users: number,
): v is CreatorInsights {
  return (
    obj(v) &&
    periodValid(v.previous, days, start) &&
    hourValid(v.hours, days) &&
    Array.isArray(v.groups) &&
    v.groups.length === groups.length &&
    v.groups.every(validGroup) &&
    Array.isArray(v.pairs) &&
    v.pairs.length <= (toolKeys.length * (toolKeys.length - 1)) / 2 &&
    v.pairs.every((p) => validPair(p, users)) &&
    new Set(v.pairs.map((p) => p.first + ':' + p.second)).size === v.pairs.length &&
    obj(v.retention) &&
    date(v.retention.from) &&
    Array.isArray(v.retention.rows) &&
    v.retention.rows.length === metrics.length &&
    v.retention.rows.every(validRetention)
  );
}
