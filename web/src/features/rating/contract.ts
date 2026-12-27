import { recordUsage } from '../../lib/toolUsage';
import { tr } from '../../i18n';
import { difficulties, type Difficulty } from '../catalog/types';
import { readJson, requestJson } from '../../lib/http';

export interface RatingSummary {
  model: string;
  difficulty: Difficulty;
  level: number | null;
  estimate: number;
  grade: number;
  combo: number;
  multi: boolean;
  required: boolean;
  tags: readonly string[];
  fc: string | null;
  ap: number | null;
}

export type FingerPoint = [
  ms: number,
  left: number,
  right: number,
  finger: number,
  aim: number,
  kind: string,
  risk: number,
  tick: number,
];
export interface Analysis {
  summary: RatingSummary;
  axes: [name: string, value: number, max: number][];
  start: number;
  end: number;
  curve: number[];
  windows: { time: number; value: number; tags: string[] }[];
  traits: [string, number][];
  points: FingerPoint[];
  fingers: string[];
  plans: { name: string; switches: number; risks: number; regrabs: number; recommended: boolean }[];
}
const obj = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const count = (value: unknown): value is number =>
  finite(value) && Number.isSafeInteger(value) && value >= 0;
const label = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 48;
const tags = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= 12 && value.every(label);

export function isSummary(v: unknown): v is RatingSummary {
  return (
    obj(v) &&
    label(v.model) &&
    difficulties.some((d) => d === v.difficulty) &&
    (v.level === null || finite(v.level)) &&
    finite(v.estimate) &&
    finite(v.grade) &&
    count(v.combo) &&
    v.combo > 0 &&
    v.combo <= 12000 &&
    typeof v.multi === 'boolean' &&
    typeof v.required === 'boolean' &&
    tags(v.tags) &&
    (v.fc === null || label(v.fc)) &&
    (v.ap === null || finite(v.ap))
  );
}

export function parseAnalysis(value: unknown): Analysis {
  const v = value as Analysis;
  if (
    !obj(value) ||
    !isSummary(v.summary) ||
    !finite(v.start) ||
    !finite(v.end) ||
    v.end <= v.start ||
    v.end > 1200 ||
    !Array.isArray(v.curve) ||
    !v.curve.length ||
    v.curve.length > 5000 ||
    !v.curve.every(finite) ||
    !Array.isArray(v.axes) ||
    v.axes.length > 6 ||
    !v.axes.every(
      (item) =>
        Array.isArray(item) && label(item[0]) && finite(item[1]) && finite(item[2]) && item[2] > 0,
    ) ||
    !Array.isArray(v.traits) ||
    v.traits.length > 80 ||
    !v.traits.every((item) => Array.isArray(item) && label(item[0]) && finite(item[1])) ||
    !Array.isArray(v.windows) ||
    v.windows.length > 6 ||
    !v.windows.every((w) => obj(w) && finite(w.time) && finite(w.value) && tags(w.tags)) ||
    !Array.isArray(v.plans) ||
    v.plans.length > 3 ||
    !v.plans.every(
      (p) =>
        obj(p) &&
        label(p.name) &&
        count(p.risks) &&
        count(p.switches) &&
        count(p.regrabs) &&
        typeof p.recommended === 'boolean',
    ) ||
    !tags(v.fingers) ||
    !Array.isArray(v.points) ||
    v.points.length !== v.summary.combo ||
    !v.points.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 8 &&
        count(p[0]) &&
        finite(p[1]) &&
        finite(p[2]) &&
        p[1] >= 0 &&
        p[1] < p[2] &&
        p[2] <= 12 &&
        count(p[3]) &&
        p[3] < v.fingers.length &&
        finite(p[4]) &&
        label(p[5]) &&
        count(p[6]) &&
        count(p[7]),
    )
  )
    throw new Error(tr('难度分析格式异常，请重新分析。'));
  return v;
}

export const gradeLabel = (grade: number) =>
  Number.isInteger(grade) ? String(grade) : Math.floor(grade) + '+';
export const gapLabel = (summary: RatingSummary, level: number) => {
  const delta = summary.estimate - level;
  return Math.abs(delta) < 0.05
    ? tr('与标注接近')
    : tr(delta > 0 ? '高于标注 {0}' : '低于标注 {0}', Math.abs(delta).toFixed(1));
};
export const ratingTime = (s: number) => {
  const tenths = Math.max(0, Math.floor(s * 10 + 1e-6));
  return (
    Math.floor(tenths / 600) +
    ':' +
    String(Math.floor(tenths / 10) % 60).padStart(2, '0') +
    '.' +
    (tenths % 10)
  );
};
export type PublishedAnalysis =
  | { state: 'disabled' | 'unsupported' | 'pending' }
  | { state: 'ready'; analysis: Analysis };
export async function getAnalysis(
  chartId: number,
  revision: number | undefined,
  signal: AbortSignal,
): Promise<PublishedAnalysis> {
  const r = await readJson<unknown>('/web-api/chart-score.php?view=rating&id=' + chartId, signal);
  if (
    !obj(r) ||
    r.chartId !== chartId ||
    !count(r.revision) ||
    (revision !== undefined && r.revision !== revision)
  )
    throw new Error(tr('谱面版本已变化，请刷新页面。'));
  if (r.state === 'ready') return { state: 'ready', analysis: parseAnalysis(r.analysis) };
  if (r.state === 'disabled' || r.state === 'pending' || r.state === 'unsupported')
    return { state: r.state };
  throw new Error(tr('难度分析格式异常，请稍后重试。'));
}

export async function analyzeDraft(
  score: unknown,
  difficulty: Difficulty,
  level: { playLevel: number; isPlus: boolean } | null,
  csrf: string,
  signal: AbortSignal,
) {
  if (
    !obj(score) ||
    !Array.isArray(score.NoteList) ||
    !score.NoteList.length ||
    !Array.isArray(score.MusicScoreEventDataList)
  )
    throw new Error(tr('请先导入或编写有效的谱面。'));
  const params = new URLSearchParams({ view: 'rating', difficulty });
  if (level) {
    params.set('level', String(level.playLevel));
    params.set('plus', level.isPlus ? '1' : '0');
  }
  const body = JSON.stringify({
    MusicScoreEventDataList: score.MusicScoreEventDataList,
    NoteList: score.NoteList,
  });
  if (new Blob([body]).size > 8 * 1024 * 1024 - 256)
    throw new Error(tr('这张谱面的数据超过 8 MB，暂不支持分析。'));
  const response = await requestJson<unknown>('/web-api/chart-score.php?' + params.toString(), {
    method: 'POST',
    signal,
    body,
    headers: { 'Content-Type': 'application/json', 'X-OJSK-Action': 'rating', 'X-OJSK-CSRF': csrf },
  });
  if (!obj(response) || response.state !== 'ready')
    throw new Error(tr('未收到分析结果，请稍后重试。'));
  const data = parseAnalysis(response.analysis);
  if (data.summary.difficulty !== difficulty) throw new Error(tr('分析难度不匹配，请重新分析。'));
  if (!signal.aborted) void recordUsage('analysis');
  return data;
}
