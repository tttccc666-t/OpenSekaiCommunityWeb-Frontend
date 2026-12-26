import { tr } from '../../i18n';
import { isSonolusLevel } from '../sonolus/contract';
import { isChart } from '../catalog/contract';
import type { ChartDetailData } from './types';

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const integer = (value: unknown, minimum = 0) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum;
const string = (value: unknown) => typeof value === 'string';
const safeUrl = (value: unknown) =>
  typeof value === 'string' &&
  value !== '' &&
  !/[\\\u0000-\u0020]/.test(value) &&
  (/^\/(?!\/)/.test(value) || /^https?:\/\//i.test(value));

function mediaUrl(value: unknown, id: number, kind: string): boolean {
  if (value === null) return true;
  if (!safeUrl(value) || typeof value !== 'string' || !value.startsWith('/')) return false;
  const parsed = new URL(value, 'https://community.invalid');
  return (
    parsed.origin === 'https://community.invalid' &&
    parsed.pathname === '/web-api/chart-media.php' &&
    parsed.searchParams.get('id') === String(id) &&
    parsed.searchParams.get('kind') === kind
  );
}

export function parseChartDetail(value: unknown): ChartDetailData {
  const invalid = () => new Error(tr('谱面详情格式异常，请稍后重试。'));
  if (!object(value) || !isChart(value.chart) || !object(value.detail)) throw invalid();
  const detail = value.detail;
  if (
    (detail.sonolus !== undefined && !isSonolusLevel(detail.sonolus)) ||
    !object(detail.credits) ||
    !object(detail.links) ||
    !['originalTitle', 'description', 'collaborationLabel', 'publishedAt', 'previewMode'].every(
      (key) => string(detail[key]),
    ) ||
    !['charter', 'composer', 'lyricist', 'arranger', 'singer'].every((key) =>
      string((detail.credits as Record<string, unknown>)[key]),
    ) ||
    !['interactionsUrl', 'commentsUrl', 'downloadUrl', 'previewUrl'].every((key) =>
      safeUrl((detail.links as Record<string, unknown>)[key]),
    ) ||
    !(detail.updatedAt === null || string(detail.updatedAt)) ||
    !integer(detail.revision, 1) ||
    (detail.publicCommit !== undefined &&
      (!integer(detail.publicCommit, 2) ||
        Number(detail.publicCommit) > Number(detail.revision))) ||
    !['views', 'downloads', 'dislikes', 'commentsCount'].every((key) => integer(detail[key])) ||
    typeof detail.fillerSec !== 'number' ||
    !Number.isFinite(detail.fillerSec) ||
    detail.fillerSec < 0 ||
    typeof detail.imagePending !== 'boolean' ||
    !(
      detail.audioMimeType === null ||
      ['audio/ogg', 'audio/mpeg', 'audio/wav', 'audio/mp4'].includes(String(detail.audioMimeType))
    ) ||
    !mediaUrl(detail.audioUrl, value.chart.id, 'audio') ||
    !mediaUrl(detail.imageUrl, value.chart.id, 'image') ||
    !mediaUrl(detail.videoUrl, value.chart.id, 'video')
  )
    throw invalid();
  return value as unknown as ChartDetailData;
}
