import { tr } from '../../i18n';
import type { LocationQuery } from 'vue-router';
import { chartIdFromQuery } from '../charts/query';
import { validSnapshot, type ScoreSnapshot } from './scoreDiff';

export const sections = {
  get all() {
    return tr('全部');
  },
  get notes() {
    return tr('音符');
  },
  get timing() {
    return tr('时间轴');
  },
  get metadata() {
    return tr('谱面信息');
  },
  get resources() {
    return tr('资源');
  },
} as const;
export type Section = keyof typeof sections;
export type Group = Exclude<Section, 'all'>;
export const groupIcons: Record<Group, string> = {
  notes: 'music',
  timing: 'clock',
  metadata: 'info',
  resources: 'archive',
};
export const roles = {
  get owner() {
    return tr('谱师');
  },
  get admin() {
    return tr('管理员');
  },
  get cocreator() {
    return tr('共同作者');
  },
  baseline: '',
};
export interface Commit {
  revision: number;
  role: keyof typeof roles;
  private: boolean;
  actor: string;
  message: string;
  at: string;
}
export interface Change {
  sign: -1 | 1;
  tick: number | null;
  label: string;
  value: string;
  section: Group;
}
export interface ChartHistory {
  viewerId: number | null;
  canEdit: boolean;
  chartId: number;
  title: string;
  status: 'published' | 'draft';
  current: number;
  selected: number | null;
  entries: Commit[];
  page: number;
  pages: number;
  total: number;
  changes: {
    section: Section;
    counts: Record<Group, number>;
    added: number;
    removed: number;
    page: number;
    pages: number;
    items: Change[];
    warnings: string[];
    preview?: ScoreSnapshot | null;
  };
}

export function historyRequest(query: LocationQuery) {
  const id = chartIdFromQuery(query.id);
  const revision = chartIdFromQuery(query.revision);
  const section = query.section ?? 'all';
  const page = query.page === undefined ? 1 : chartIdFromQuery(query.page);
  const changesPage = query.changes === undefined ? 1 : chartIdFromQuery(query.changes);
  if (
    !id ||
    typeof section !== 'string' ||
    !Object.hasOwn(sections, section) ||
    !page ||
    page > 1e6 ||
    !changesPage ||
    changesPage > 1e6 ||
    (query.revision !== undefined && (!revision || query.page !== undefined))
  )
    return null;
  const params = new URLSearchParams({
    view: 'history',
    chart_id: String(id),
    section,
    changes_page: String(changesPage),
  });
  if (revision) params.set('revision', String(revision));
  else params.set('page', String(page));
  return { id, revision, section, url: '/web-api/chart-replacements.php?' + params };
}

export function beat(tick: number) {
  const rem = tick % 480;
  return (
    tr('第') + ' ' + (Math.floor(tick / 480) + 1) + ' ' + tr('拍') + (rem ? ' +' + rem + 't' : '')
  );
}

export function byline(commit: Commit) {
  if (commit.role === 'baseline') return commit.revision === 1 ? tr('首次发布') : tr('记录起点');
  return roles[commit.role] + ' · ' + commit.actor;
}

const int = (n: unknown, min = 1): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= min;
const text = (s: unknown, max: number) => typeof s === 'string' && s.length <= max;
export function parseHistory(
  raw: unknown,
  request: NonNullable<ReturnType<typeof historyRequest>>,
  viewerId: number | null,
): ChartHistory {
  const h = raw as ChartHistory;
  const c = h?.changes;
  const invalid = () => new Error(tr('版本记录格式异常，请刷新后重试。'));
  if (
    !h ||
    h.viewerId !== viewerId ||
    h.chartId !== request.id ||
    !text(h.title, 512) ||
    typeof h.canEdit !== 'boolean' ||
    (h.canEdit && !viewerId) ||
    (!h.canEdit && h.status !== 'published') ||
    !['published', 'draft'].includes(h.status) ||
    !int(h.current) ||
    (h.selected === null
      ? h.canEdit || h.total !== 0
      : !int(h.selected) || h.current < h.selected) ||
    (request.revision && h.selected !== request.revision) ||
    !int(h.page) ||
    !int(h.pages) ||
    !int(h.total, 0) ||
    h.page > h.pages ||
    !Array.isArray(h.entries) ||
    h.entries.length > 12 ||
    h.entries.length > h.total ||
    !h.entries.every(
      (e, i) =>
        e &&
        int(e.revision) &&
        e.revision <= h.current &&
        (!i || h.entries[i - 1].revision > e.revision) &&
        typeof e.role === 'string' &&
        Object.hasOwn(roles, e.role) &&
        typeof e.private === 'boolean' &&
        (!e.private || h.canEdit) &&
        text(e.actor, 256) &&
        text(e.message, 400) &&
        text(e.at, 64),
    ) ||
    (h.selected !== null && !h.entries.some((e) => e.revision === h.selected))
  )
    throw invalid();
  if (
    !c ||
    c.section !== request.section ||
    !int(c.page) ||
    !int(c.pages) ||
    c.page > c.pages ||
    !int(c.added, 0) ||
    !int(c.removed, 0) ||
    !c.counts ||
    !Object.keys(groupIcons).every((k) => int(c.counts[k as Group], 0)) ||
    !Array.isArray(c.warnings) ||
    !c.warnings.every((w) => text(w, 512)) ||
    !Array.isArray(c.items) ||
    c.items.length > 100 ||
    !c.items.every(
      (row) =>
        row &&
        (row.sign === 1 || row.sign === -1) &&
        typeof row.section === 'string' &&
        Object.hasOwn(groupIcons, row.section) &&
        (c.section === 'all' || c.section === row.section) &&
        (row.tick === null || int(row.tick, 0)) &&
        text(row.label, 80) &&
        text(row.value, 4096),
    )
  )
    throw invalid();
  if (
    c.preview != null &&
    (!['all', 'notes', 'timing'].includes(c.section) ||
      !validSnapshot(c.preview, c.counts.notes, c.counts.timing))
  )
    throw invalid();
  return h;
}
