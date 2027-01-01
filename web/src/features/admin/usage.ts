import { validInsights, type CreatorInsights } from './creatorInsights';
import { toolKeys, type ToolKey } from '../../lib/toolUsage';

interface Totals {
  plays: number;
  players: number;
  fc: number;
  ap: number;
}
interface Activity {
  uses: number;
  users: number;
}
const zones = ['quality', 'beginner', 'abstract'] as const;
interface Section {
  zone: (typeof zones)[number];
  plays: number;
  players: number;
  clears: number;
  ready: number;
  pending: number;
  failed: number;
  off: number;
}
interface ToolDay extends Activity {
  anonymous: number;
}
interface RepeatCounts {
  repeatUsers?: number;
  returningUsers?: number;
}
export interface ToolUsage extends ToolDay, RepeatCounts {
  tool: ToolKey;
  daily?: ToolDay[];
}
export interface Usage {
  creator?: CreatorInsights;
  summary: Totals &
    Activity &
    RepeatCounts & {
      anonymous?: number;
      multiToolUsers?: number;
      charts: number;
      clears: number;
      standardClears: number;
      linked: number;
      linkedInRange: number;
    };
  community: { signups: number; uploads: number; creators: number; comments: number };
  zones: Section[];
  daily: Array<Totals & Activity & { day: string }>;
  popular: Array<{ chartId: number; title: string; plays: number; players: number }>;
  tools: ToolUsage[];
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0;
const totals = (v: unknown): v is Totals & Activity & Record<string, unknown> =>
  object(v) &&
  count(v.uses) &&
  count(v.users) &&
  v.users <= v.uses &&
  count(v.plays) &&
  count(v.players) &&
  count(v.fc) &&
  count(v.ap) &&
  v.plays >= v.players &&
  v.plays >= v.fc &&
  v.fc >= v.ap;
const toolDay = (v: unknown): v is ToolDay =>
  object(v) &&
  count(v.uses) &&
  count(v.users) &&
  count(v.anonymous) &&
  v.users + v.anonymous <= v.uses;
function validPeople(row: ToolDay & RepeatCounts) {
  return (
    count(row.repeatUsers) &&
    row.repeatUsers <= row.users &&
    row.users + row.repeatUsers <= row.uses - row.anonymous &&
    count(row.returningUsers) &&
    row.returningUsers <= row.repeatUsers
  );
}
// During rollout retain the old totals, but never manufacture historic per-tool
// trends from a period total. A partial or inconsistent new series is invalid.
function validBreakdown({ summary, tools, daily }: Usage) {
  if (summary.repeatUsers === undefined && tools.every((t) => t.daily === undefined)) return true;
  if (
    !count(summary.anonymous) ||
    !validPeople({ ...summary, anonymous: summary.anonymous }) ||
    !count(summary.multiToolUsers) ||
    summary.multiToolUsers > (summary.repeatUsers ?? 0) ||
    tools.reduce((n, t) => n + t.anonymous, 0) !== summary.anonymous
  )
    return false;
  if (
    !tools.every(
      (t) =>
        validPeople(t) &&
        Array.isArray(t.daily) &&
        t.daily.length === daily.length &&
        t.daily.every((d) => toolDay(d) && d.users <= t.users) &&
        t.daily.reduce((n, d) => n + d.uses, 0) === t.uses &&
        t.daily.reduce((n, d) => n + d.anonymous, 0) === t.anonymous,
    )
  )
    return false;
  return daily.every((d, i) => tools.reduce((n, t) => n + t.daily![i]!.uses, 0) === d.uses);
}
export function parseUsage(v: unknown, days: number): Usage {
  if (
    !object(v) ||
    !totals(v.summary) ||
    !count(v.summary.charts) ||
    v.summary.charts > v.summary.plays ||
    !count(v.summary.clears) ||
    v.summary.clears > v.summary.plays ||
    v.summary.clears < v.summary.fc ||
    !count(v.summary.standardClears) ||
    v.summary.standardClears > v.summary.clears ||
    !count(v.summary.linked) ||
    !count(v.summary.linkedInRange) ||
    v.summary.linkedInRange > v.summary.linked ||
    !object(v.community) ||
    !count(v.community.signups) ||
    !count(v.community.comments) ||
    !count(v.community.creators) ||
    !count(v.community.uploads) ||
    v.community.creators > v.community.uploads ||
    !Array.isArray(v.zones) ||
    v.zones.length !== zones.length ||
    !v.zones.every(
      (z, i) =>
        object(z) &&
        z.zone === zones[i] &&
        count(z.plays) &&
        count(z.players) &&
        count(z.clears) &&
        z.clears <= z.plays &&
        z.players <= z.plays &&
        count(z.ready) &&
        count(z.pending) &&
        count(z.failed) &&
        count(z.off),
    ) ||
    v.zones.reduce((sum, z) => sum + z.plays, 0) !== v.summary.plays ||
    v.zones.reduce((sum, z) => sum + z.clears, 0) !== v.summary.clears ||
    !Array.isArray(v.daily) ||
    v.daily.length !== days ||
    !v.daily.every(
      (d) => totals(d) && typeof d.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.day),
    ) ||
    v.daily.reduce((sum, d) => sum + d.plays, 0) !== v.summary.plays ||
    v.daily.reduce((sum, d) => sum + d.uses, 0) !== v.summary.uses ||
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
    ) ||
    v.tools.reduce((sum, t) => sum + t.uses, 0) !== v.summary.uses ||
    !validBreakdown(v as unknown as Usage) ||
    (v.creator !== undefined && !validInsights(v.creator, days, v.daily[0]?.day, v.summary.users))
  )
    throw Error('Invalid aggregate');
  return v as unknown as Usage;
}
