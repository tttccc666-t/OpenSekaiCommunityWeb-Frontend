import { tr } from '../../i18n';
export const MAX_UPLOAD_BYTES = 209_715_200;
export const CHUNK_BYTES = 1_048_576;
export const uploadStatuses = [
  'uploading',
  'pending',
  'processing',
  'cancel_requested',
  'done',
  'failed',
  'cancelled',
] as const;
export type UploadStatus = (typeof uploadStatuses)[number];
export interface UploadJob {
  eventId?: number;
  eventSealed?: boolean;
  id: string;
  fileName: string;
  status: UploadStatus;
  stage: string;
  progress: number;
  bytesReceived: number;
  bytesTotal: number;
  chunkBytes: typeof CHUNK_BYTES;
  totalChunks: number;
  received: number[];
  createdAt: string;
  updatedAt: string;
  chartId: number | null;
  committedRevision?: number;
  error: string | null;
  canCancel: boolean;
  canRetry: boolean;
  canDismiss: boolean;
}
export interface UploadQuota {
  used: number;
  limit: 5;
  reserved: number;
  remaining: number;
  date: string;
}
export interface UploadSnapshot {
  items: UploadJob[];
  quota: UploadQuota;
  queueCount: number;
  limits: { maxBytes: typeof MAX_UPLOAD_BYTES; chunkBytes: typeof CHUNK_BYTES; maxActive: 2 };
  csrf: string;
  turnstile: { siteKey: string; action: 'upload' };
}
export type EventSelection = {
  eventId: number;
  eventVersion?: string;
  sealed: boolean;
  ready: boolean;
};
export interface UploadFields {
  eventId?: number;
  eventVersion?: string;
  coauthorIds?: number[];
  aiReceipt?: string;
  showAI?: boolean;
  description: string;
  originalTitle: string;
  translatedTitle: string;
  zone: 'beginner' | 'abstract';
  previewStartSec: number | null;
}
const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const exact = (v: Record<string, unknown>, keys: string[]) =>
  Object.keys(v).length === keys.length && keys.every((k) => k in v);
const int = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max;
const text = (v: unknown, max: number): v is string =>
  typeof v === 'string' &&
  v.length <= max &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
const date = (v: unknown) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v);
const invalid = () => new Error(tr('上传任务数据格式异常，请重新检查任务状态。'));
export function parseJob(value: unknown): UploadJob {
  if (
    !object(value) ||
    !exact(value, [
      'id',
      'fileName',
      'status',
      'stage',
      'progress',
      'bytesReceived',
      'bytesTotal',
      'chunkBytes',
      'totalChunks',
      'received',
      'createdAt',
      'updatedAt',
      'chartId',
      ...('eventId' in value ? ['eventId', 'eventSealed'] : []),
      ...('committedRevision' in value ? ['committedRevision'] : []),
      'error',
      'canCancel',
      'canRetry',
      'canDismiss',
    ]) ||
    ('eventId' in value &&
      (!int(value.eventId, 1) ||
        typeof value.eventSealed !== 'boolean' ||
        'committedRevision' in value)) ||
    typeof value.id !== 'string' ||
    !/^[a-f0-9]{24}$/.test(value.id) ||
    !text(value.fileName, 1024) ||
    !value.fileName ||
    !text(value.stage, 200) ||
    !uploadStatuses.includes(value.status as UploadStatus) ||
    typeof value.progress !== 'number' ||
    !Number.isFinite(value.progress) ||
    value.progress < 0 ||
    value.progress > 100 ||
    !int(value.bytesTotal, 1, MAX_UPLOAD_BYTES) ||
    !int(value.bytesReceived, 0, value.bytesTotal) ||
    value.chunkBytes !== CHUNK_BYTES ||
    !int(value.totalChunks, 1, 200) ||
    value.totalChunks !== Math.ceil(value.bytesTotal / CHUNK_BYTES) ||
    !Array.isArray(value.received) ||
    value.received.length > value.totalChunks ||
    !value.received.every((v) => int(v, 0, Number(value.totalChunks) - 1)) ||
    new Set(value.received).size !== value.received.length ||
    !date(value.createdAt) ||
    !date(value.updatedAt) ||
    !(value.chartId === null || int(value.chartId, 1)) ||
    ('committedRevision' in value &&
      (!int(value.committedRevision, 2) || value.status !== 'done' || !value.chartId)) ||
    !(value.error === null || text(value.error, 4000)) ||
    ['canCancel', 'canRetry', 'canDismiss'].some((k) => typeof value[k] !== 'boolean')
  )
    throw invalid();
  if (
    value.status === 'uploading' &&
    value.received.reduce(
      (sum, index) => sum + Math.min(CHUNK_BYTES, Number(value.bytesTotal) - index * CHUNK_BYTES),
      0,
    ) !== value.bytesReceived
  )
    throw invalid();
  return value as unknown as UploadJob;
}
export function parseQuota(value: unknown): UploadQuota {
  if (
    !object(value) ||
    !exact(value, ['used', 'limit', 'reserved', 'remaining', 'date']) ||
    !int(value.used) ||
    value.limit !== 5 ||
    !int(value.reserved) ||
    !int(value.remaining, 0, 5) ||
    typeof value.date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.date)
  )
    throw invalid();
  return value as unknown as UploadQuota;
}
export function parseSnapshot(value: unknown): UploadSnapshot {
  if (
    !object(value) ||
    !exact(value, ['items', 'quota', 'queueCount', 'limits', 'csrf', 'turnstile']) ||
    !Array.isArray(value.items) ||
    value.items.length > 100 ||
    !int(value.queueCount) ||
    !object(value.limits) ||
    !exact(value.limits, ['maxBytes', 'chunkBytes', 'maxActive']) ||
    value.limits.maxBytes !== MAX_UPLOAD_BYTES ||
    value.limits.chunkBytes !== CHUNK_BYTES ||
    value.limits.maxActive !== 2 ||
    typeof value.csrf !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.csrf) ||
    !object(value.turnstile) ||
    !exact(value.turnstile, ['siteKey', 'action']) ||
    typeof value.turnstile.siteKey !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(value.turnstile.siteKey) ||
    value.turnstile.action !== 'upload'
  )
    throw invalid();
  const items = value.items.map(parseJob);
  if (new Set(items.map((i) => i.id)).size !== items.length) throw invalid();
  return { ...value, items, quota: parseQuota(value.quota) } as UploadSnapshot;
}
export function parseMutation(value: unknown, action: 'init' | 'job') {
  const name = action === 'init' ? 'upload' : 'job';
  if (!object(value) || !exact(value, [name, 'quota', 'queueCount']) || !int(value.queueCount))
    throw invalid();
  return {
    job: parseJob(value[name]),
    quota: parseQuota(value.quota),
    queueCount: value.queueCount,
  };
}
export function parseChunk(value: unknown, index: number, sha256: string, total: number) {
  if (
    !object(value) ||
    !exact(value, ['index', 'sha256', 'bytesReceived', 'bytesTotal']) ||
    value.index !== index ||
    value.sha256 !== sha256 ||
    value.bytesTotal !== total ||
    !int(value.bytesReceived, 0, total)
  )
    throw invalid();
  return { index, sha256, bytesReceived: value.bytesReceived, bytesTotal: total };
}
export function fileProblem(file: Pick<File, 'name' | 'size'>): string {
  if (!/\.zip$/i.test(file.name) || /[\\/\u0000-\u001f]/.test(file.name))
    return tr('请选择 .zip 格式的谱面包。');
  if (Array.from(file.name).length > 200)
    return tr('文件名不能超过 200 个字符，请缩短后重新选择。');
  if (!int(file.size, 1, MAX_UPLOAD_BYTES)) return tr('谱面包不能为空，且不能超过 200 MiB。');
  return '';
}
