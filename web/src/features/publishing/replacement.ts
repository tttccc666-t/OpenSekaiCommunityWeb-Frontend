import { tr } from '../../i18n';
import { readJson } from '../../lib/http';
import { hasValidCredits, type AgentCredit } from '../catalog/agentCredits';
import { parseSnapshot } from './contract';
import { isListingFields, type ListingFields } from '../listings/edits';
export type Target = {
  aiCredits?: AgentCredit[];
  showAI?: boolean;
  fields?: ListingFields;
  id: number;
  title: string;
  status: 'published' | 'draft';
  revision: number;
  permission: 'admin' | 'owner' | 'cocreator';
  ownerName?: string;
  editingForOther?: boolean;
  version: string;
  description: string;
  originalTitle: string;
  translatedTitle: string;
  previewStartSec: number | null;
};

export async function readReplacement(
  expected: number | null | undefined,
  viewerId: number | undefined,
  signal?: AbortSignal,
) {
  if (!viewerId) throw new Error(tr('请先登录。'));
  if (!expected) throw new Error(tr('上传任务数据格式异常：谱面编号无效。'));
  const packet = await readJson<unknown>(
    `/web-api/chart-replacements.php?chart_id=${expected}`,
    signal,
  );
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (
    !packet ||
    typeof packet !== 'object' ||
    !('chart' in packet) ||
    !('snapshot' in packet) ||
    !('viewerId' in packet) ||
    packet.viewerId !== viewerId
  )
    throw new Error(tr('上传任务数据格式异常。'));
  const value = packet.chart as Partial<Target>;
  if (
    !value ||
    value.id !== expected ||
    !hasValidCredits(value) ||
    typeof value.title !== 'string' ||
    (value.ownerName !== undefined && typeof value.ownerName !== 'string') ||
    (value.editingForOther !== undefined && typeof value.editingForOther !== 'boolean') ||
    value.title.length > 256 ||
    !Number.isSafeInteger(value.revision) ||
    !['admin', 'owner', 'cocreator'].includes(value.permission ?? '') ||
    !['draft', 'published'].includes(value.status ?? '') ||
    typeof value.version !== 'string' ||
    (value.fields !== undefined && !isListingFields(value.fields)) ||
    !/^[a-f0-9]{64}$/.test(value.version) ||
    !['description', 'originalTitle', 'translatedTitle'].every(
      (key) => typeof value[key as keyof Target] === 'string',
    ) ||
    !(
      value.previewStartSec === null ||
      (typeof value.previewStartSec === 'number' &&
        Number.isFinite(value.previewStartSec) &&
        value.previewStartSec >= 0 &&
        value.previewStartSec <= 86400)
    )
  )
    throw new Error(tr('上传任务数据格式异常。'));
  const snapshot = parseSnapshot(packet.snapshot);

  return { target: value as Target, snapshot };
}
