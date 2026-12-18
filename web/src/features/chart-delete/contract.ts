export interface DeletionJob {
  chartId: number;
  title: string;
  status: 'pending' | 'processing' | 'failed' | 'done';
  attempts: number;
  refundCount: 0 | 1;
  createdAt: string;
  updatedAt: string;
  errorCode: string;
  retainedCount: number;
  canRetry: boolean;
}
export interface DeletionAck {
  viewerId: number;
  action: 'delete' | 'retry';
  items: DeletionJob[];
  refundedCount: number;
  replayed: boolean;
}
export interface DeletionPage {
  viewerId: number;
  scope: 'mine' | 'all';
  items: DeletionJob[];
  total: number;
  page: number;
  pages: number;
}
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, min = 0): value is number =>
  Number.isSafeInteger(value) && Number(value) >= min;
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max && !/[\u0000-\u001f]/.test(value);
function invalid(): never {
  throw new Error('谱面删除数据格式异常，请刷新后确认。');
}
function job(value: unknown): value is DeletionJob {
  return (
    object(value) &&
    integer(value.chartId, 1) &&
    text(value.title, 512) &&
    ['pending', 'processing', 'failed', 'done'].includes(String(value.status)) &&
    integer(value.attempts) &&
    Number(value.attempts) <= 3 &&
    [0, 1].includes(Number(value.refundCount)) &&
    typeof value.refundCount === 'number' &&
    text(value.createdAt, 50) &&
    text(value.updatedAt, 50) &&
    text(value.errorCode, 80) &&
    integer(value.retainedCount) &&
    Number(value.retainedCount) <= 7 &&
    typeof value.canRetry === 'boolean' &&
    (!value.canRetry || value.status === 'failed')
  );
}
export function parseDeletionAck(
  value: unknown,
  userId: number,
  action: 'delete' | 'retry',
  chartIds: readonly number[],
): DeletionAck {
  if (
    !object(value) ||
    value.viewerId !== userId ||
    value.action !== action ||
    !Array.isArray(value.items) ||
    value.items.length !== chartIds.length ||
    !value.items.every(job) ||
    !integer(value.refundedCount) ||
    value.refundedCount > chartIds.length ||
    typeof value.replayed !== 'boolean'
  )
    invalid();
  const expected = new Set(chartIds),
    seen = new Set<number>();
  for (const item of value.items as DeletionJob[]) {
    if (!expected.has(item.chartId) || seen.has(item.chartId)) invalid();
    seen.add(item.chartId);
  }
  return value as unknown as DeletionAck;
}
export function parseDeletionPage(
  value: unknown,
  userId: number,
  scope: 'mine' | 'all',
): DeletionPage {
  if (
    !object(value) ||
    value.viewerId !== userId ||
    value.scope !== scope ||
    !Array.isArray(value.items) ||
    value.items.length > 12 ||
    !value.items.every(job) ||
    !integer(value.total) ||
    !integer(value.page, 1) ||
    !integer(value.pages, 1) ||
    value.page > value.pages ||
    new Set((value.items as DeletionJob[]).map((item) => item.chartId)).size !== value.items.length
  )
    invalid();
  return value as unknown as DeletionPage;
}
export const deletionLabels = {
  pending: '等待云端清理',
  processing: '正在清理',
  failed: '等待管理员处理',
  done: '清理完成',
} as const;
export function deletionProblem(code: string): string {
  return (
    (
      {
        STORAGE_KEYS_UNRESOLVED: '部分历史资源尚未迁移，请先核对云端迁移记录。',
        STORAGE_CONFIG_CHANGED: '存储配置已改变，请核对原有 Bucket 和目录。',
        CHART_CHANGED: '谱面记录已改变，为保护新版本资源已停止清理。',
        INVALID_DELETE_SNAPSHOT: '清理快照不一致，需要管理员核对。',
        CLEANUP_STORAGE_UNAVAILABLE: '云端暂时无法连接，请稍后重试。',
        CLEANUP_RETRIES_EXHAUSTED: '自动重试已用尽，请核对后手动重试。',
        DELETE_LEASE_LOST: '清理任务已由其他进程接管，请刷新查看。',
      } as Record<string, string>
    )[code] ?? '云端清理暂未完成，请管理员核对后重试。'
  );
}
