import { tr } from '../../i18n';
export const chartReportReasons = [
  '谱面文件损坏',
  '信息不实',
  '侵权内容',
  '不当内容',
  '此谱面应提交到抽象区',
  '其他',
] as const;
export const translationReportReasons = ['翻译不准确', '翻译不完整', '不当内容', '其他'] as const;
export type ChartToolAction =
  | 'edit-description'
  | 'report-chart'
  | 'contribute-translation'
  | 'report-translation';
export interface ChartToolState {
  chartId: number;
  description: string;
  originalTitle: string;
  translatedTitle: string;
  tags: string[];
  version: string;
  viewer: {
    userId: number | null;
    canEdit: boolean;
    chartReported: boolean;
    translationReported: boolean;
    translationPending: boolean;
  };
}
export interface ChartToolAck {
  action: ChartToolAction;
  chartId: number;
  operationId: number;
  replayed: boolean;
  state: ChartToolState;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const id = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const text = (value: unknown, maximum: number): value is string =>
  typeof value === 'string' && value.length <= maximum;
function invalid(): never {
  throw new Error(tr('谱面操作数据格式异常，请重新加载。'));
}
export function parseChartTools(
  value: unknown,
  chartId: number,
  userId: number | null,
): ChartToolState {
  if (
    !object(value) ||
    value.chartId !== chartId ||
    !text(value.description, 20000) ||
    !text(value.originalTitle, 2000) ||
    !text(value.translatedTitle, 2000) ||
    !Array.isArray(value.tags) ||
    value.tags.length > 30 ||
    !value.tags.every((tag) => text(tag, 128)) ||
    typeof value.version !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.version) ||
    !object(value.viewer) ||
    value.viewer.userId !== userId ||
    typeof value.viewer.canEdit !== 'boolean' ||
    typeof value.viewer.chartReported !== 'boolean' ||
    typeof value.viewer.translationReported !== 'boolean' ||
    typeof value.viewer.translationPending !== 'boolean'
  )
    invalid();
  if (
    userId === null &&
    (value.viewer.canEdit ||
      value.viewer.chartReported ||
      value.viewer.translationReported ||
      value.viewer.translationPending)
  )
    invalid();
  return value as unknown as ChartToolState;
}
export function parseChartToolAck(
  value: unknown,
  action: ChartToolAction,
  chartId: number,
  userId: number,
): ChartToolAck {
  if (
    !object(value) ||
    value.action !== action ||
    value.chartId !== chartId ||
    !id(value.operationId) ||
    typeof value.replayed !== 'boolean'
  )
    invalid();
  return {
    action,
    chartId,
    operationId: value.operationId,
    replayed: value.replayed,
    state: parseChartTools(value.state, chartId, userId),
  };
}
export function chartToolRequestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
}
