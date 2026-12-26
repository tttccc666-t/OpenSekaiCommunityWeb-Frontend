import { tr } from '../../i18n';
export type RenderStatus = 'pending' | 'processing' | 'failed' | 'done';
export interface RenderJob {
  chartId: number;
  status: RenderStatus;
  stage: string;
  attempts: number;
  errorCode: string;
  updatedAt: string;
  canRetry: boolean;
  imageVersion: number;
}
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
export function parseRenderJob(v: unknown, chartId: number): RenderJob {
  if (
    !object(v) ||
    v.chartId !== chartId ||
    !['pending', 'processing', 'failed', 'done'].includes(String(v.status)) ||
    typeof v.stage !== 'string' ||
    v.stage.length > 300 ||
    typeof v.errorCode !== 'string' ||
    !/^[A-Z0-9_]{0,80}$/.test(v.errorCode) ||
    typeof v.updatedAt !== 'string' ||
    v.updatedAt.length > 40 ||
    typeof v.canRetry !== 'boolean' ||
    !Number.isSafeInteger(v.attempts) ||
    Number(v.attempts) < 0 ||
    Number(v.attempts) > 3 ||
    !Number.isSafeInteger(v.imageVersion) ||
    Number(v.imageVersion) < 1
  )
    throw new Error(tr('确认图任务格式异常，请刷新确认状态。'));
  return Object.freeze({
    chartId,
    status: v.status,
    stage: v.stage,
    attempts: v.attempts,
    errorCode: v.errorCode,
    updatedAt: v.updatedAt,
    canRetry: v.canRetry,
    imageVersion: v.imageVersion,
  }) as RenderJob;
}
export function parseRenderState(v: unknown, userId: number, chartId: number): RenderJob | null {
  if (!object(v) || v.viewerId !== userId || v.chartId !== chartId || !Object.hasOwn(v, 'job'))
    throw new Error(tr('确认图状态格式异常，请刷新后再试。'));
  return v.job === null ? null : parseRenderJob(v.job, chartId);
}
export function parseRenderAck(
  v: unknown,
  userId: number,
  chartId: number,
  action: string,
): RenderJob {
  if (!object(v) || v.viewerId !== userId || v.action !== action || typeof v.replayed !== 'boolean')
    throw new Error(tr('确认图回执格式异常，请刷新状态，勿重复提交。'));
  return parseRenderJob(v.job, chartId);
}
export const renderLabels: Record<RenderStatus, string> = {
  get pending() {
    return tr('等待重绘');
  },
  get processing() {
    return tr('正在生成确认图');
  },
  get failed() {
    return tr('重绘未完成');
  },
  get done() {
    return tr('确认图已更新');
  },
};
export function renderProblem(job: RenderJob): string {
  if (job.errorCode === 'CHART_CHANGED') return tr('谱面内容或状态已变更，请刷新页面后重新提交。');
  if (job.errorCode === 'STORAGE_KEYS_UNRESOLVED')
    return tr('历史谱面文件的云端映射需要管理员核对。');
  return tr('暂时未能完成重绘，原确认图已保留。请稍后查看状态或手动重试。');
}
