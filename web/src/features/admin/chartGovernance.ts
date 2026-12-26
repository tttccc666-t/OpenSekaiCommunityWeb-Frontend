import { tr } from '../../i18n';
export interface ChartGovernance {
  viewerId: number;
  chartId: number;
  title: string;
  status: 'published' | 'draft';
  zone: string;
  statusLocked: boolean;
  lockReason: string;
  lockedBy: number | null;
  lockedAt: string | null;
  revision: number;
  canManage: boolean;
  protectionReason: string | null;
  canPublish: boolean;
  version: string;
}
export type GovernanceAction = 'visibility' | 'lock';
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const integer = (v: unknown, min = 0): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min;
const text = (v: unknown, max = 500): v is string => typeof v === 'string' && v.length <= max;
function invalid(): never {
  throw new Error(tr('谱面治理数据格式异常，请重新加载。'));
}
export function parseChartGovernance(
  value: unknown,
  viewerId: number,
  chartId: number,
): ChartGovernance {
  if (
    !object(value) ||
    value.viewerId !== viewerId ||
    value.chartId !== chartId ||
    !text(value.title) ||
    !['published', 'draft'].includes(String(value.status)) ||
    !text(value.zone, 30) ||
    typeof value.statusLocked !== 'boolean' ||
    !text(value.lockReason, 400) ||
    !(value.lockedBy === null || integer(value.lockedBy, 1)) ||
    !(value.lockedAt === null || text(value.lockedAt, 100)) ||
    !integer(value.revision, 1) ||
    typeof value.canManage !== 'boolean' ||
    !(value.protectionReason === null || text(value.protectionReason, 400)) ||
    typeof value.canPublish !== 'boolean' ||
    (value.canPublish && !value.canManage) ||
    typeof value.version !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.version)
  )
    invalid();
  return value as unknown as ChartGovernance;
}
export function parseGovernanceAck(
  value: unknown,
  viewerId: number,
  chartId: number,
  action: GovernanceAction,
) {
  if (
    !object(value) ||
    value.viewerId !== viewerId ||
    value.chartId !== chartId ||
    value.action !== action ||
    typeof value.replayed !== 'boolean'
  )
    invalid();
  return {
    viewerId,
    chartId,
    action,
    replayed: value.replayed,
    state: parseChartGovernance(value.state, viewerId, chartId),
  };
}
