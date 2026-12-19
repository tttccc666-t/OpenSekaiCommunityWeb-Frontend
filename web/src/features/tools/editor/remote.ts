// SPDX-License-Identifier: AGPL-3.0-only
import { postJson } from '../../../lib/http';
import { parseWorkspaceGrant } from '../../chart-workspace/contract';
import type { DownloadGrant } from '../../charts/distribution';

export type SourceVersion = { viewer: number; chartId: number; version: string };
export async function requestArchive(chartId: number, csrf: string, signal: AbortSignal) {
  const raw = await postJson<unknown>(
    '/web-api/workspace-resource.php',
    { action: 'download', chartId, csrf },
    'workspace-resource',
    signal,
  );
  signal.throwIfAborted();
  return parseWorkspaceGrant(raw, chartId, false);
}

// Never send site cookies to OSS, persist the signature or include it in error text.
export async function fetchArchive(
  grant: DownloadGrant,
  signal: AbortSignal,
  progress: (size: number, total: number) => void,
) {
  const { url, chartId } = parseWorkspaceGrant(grant, grant.chartId, false);
  const response = await fetch(url, {
    signal,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  });
  return archiveFile(response, chartId, signal, progress);
}

// Same-origin fallback for private buckets with no site CORS rule. Its fixed
// endpoint derives the object from current account rights and a frozen version.
export async function readBoundArchive(
  target: { id: number; version: string },
  csrf: string,
  signal: AbortSignal,
  progress: (size: number, total: number) => void,
) {
  const response = await fetch('/web-api/chart-replacements.php', {
    method: 'POST',
    credentials: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    signal,
    headers: {
      Accept: 'application/zip',
      'Content-Type': 'application/json',
      'X-OJSK-Action': 'chart-replacements',
    },
    body: JSON.stringify({
      action: 'archive',
      replaceChartId: target.id,
      replaceVersion: target.version,
      csrf,
    }),
  });
  if (response.headers.get('Content-Type')?.split(';')[0] !== 'application/zip') {
    await response.body?.cancel();
    throw Error('无法读取原谱面包，请重新检查版本与权限。');
  }
  return archiveFile(response, target.id, signal, progress);
}
async function archiveFile(
  response: Response,
  chartId: number,
  signal: AbortSignal,
  progress: (size: number, total: number) => void,
) {
  const cap = 200 * 1024 ** 2;
  const total = Number(response.headers.get('Content-Length')) || 0;
  if (response.status !== 200 || !response.body || total > cap) {
    await response.body?.cancel();
    throw Error('无法直接读取谱面包。');
  }
  const reader = response.body.getReader();
  let size = 0;
  const parts: BlobPart[] = [];
  try {
    for (;;) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > cap) throw Error('谱面包不能超过 200 MB。');
      parts.push(value);
      progress(size, total);
    }
  } catch (e) {
    await reader.cancel().catch(() => {});
    throw e;
  } finally {
    reader.releaseLock();
  }
  if (!size || (total && size !== total)) throw Error('谱面包未完整读取。');
  return new File(parts, '作品-' + chartId + '.zip', { type: 'application/zip' });
}
