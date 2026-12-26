import { tr } from '../../i18n';
export interface DownloadGrant {
  chartId: number;
  url: string;
  expiresAt: number;
}
export interface PreviewGrant extends DownloadGrant {
  offsetMs: number;
}

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const number = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value);

function base(value: unknown, id: number): value is Record<string, unknown> & DownloadGrant {
  return (
    object(value) &&
    value.chartId === id &&
    number(value.chartId) &&
    value.chartId > 0 &&
    typeof value.url === 'string' &&
    value.url.length <= 7600 &&
    !/[\\\u0000-\u0020]/.test(value.url) &&
    number(value.expiresAt) &&
    value.expiresAt > 0
  );
}

function destination(value: string): URL | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      !/^https:\/\/[^/]+:[0-9]+(?:\/|$)/i.test(value)
      ? url
      : null;
  } catch {
    return null;
  }
}

/** Signatures are ephemeral capability URLs. Only the exact reviewed private
 * bucket and the current chart's ZIP grant may become a download navigation. */
export function parseDownloadGrant(value: unknown, id: number): DownloadGrant {
  const invalid = () => new Error(tr('下载链接格式异常，请稍后重试。'));
  if (!base(value, id)) throw invalid();
  const url = destination(value.url);
  if (
    !url ||
    url.hostname !== 'tzi998.oss-cn-shanghai.aliyuncs.com' ||
    !url.pathname.startsWith('/ojskcommunity/') ||
    !/\.zip$/i.test(url.pathname) ||
    [...url.searchParams.keys()].sort().join(',') !== 'Expires,OSSAccessKeyId,Signature' ||
    !/^[1-9][0-9]*$/.test(url.searchParams.get('Expires') ?? '') ||
    Number(url.searchParams.get('Expires')) !== value.expiresAt ||
    !url.searchParams.get('Signature') ||
    !url.searchParams.get('OSSAccessKeyId')
  )
    throw invalid();
  return { chartId: value.chartId, url: value.url, expiresAt: value.expiresAt };
}

/** Only a server-issued WebSekai URL may become the new tab's destination. */
export function parsePreviewGrant(value: unknown, id: number): PreviewGrant {
  const invalid = () => new Error(tr('预览链接格式异常，请稍后重试。'));
  if (
    !base(value, id) ||
    !number(value.offsetMs) ||
    Math.abs(value.offsetMs) > Number.MAX_SAFE_INTEGER
  )
    throw invalid();
  const url = destination(value.url);
  if (
    !url ||
    url.hostname !== 'chartview.unipjsk.com' ||
    url.pathname !== '/preview' ||
    url.searchParams.get('mode') !== 'preview' ||
    !/^[A-Za-z0-9_-]+$/.test(url.searchParams.get('cfg') ?? '') ||
    [...url.searchParams.keys()].sort().join(',') !== 'cfg,mode'
  )
    throw invalid();
  return {
    chartId: value.chartId,
    url: value.url,
    expiresAt: value.expiresAt,
    offsetMs: value.offsetMs,
  };
}

/** Expiry is a UX hint, not authorization: the private bucket verifies its
 * signature server-side. Keep it separate from parsing to tolerate clock skew. */
export function grantExpired(grant: DownloadGrant, now = Date.now()): boolean {
  return grant.expiresAt * 1000 <= now;
}
