import { tr } from '../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { postJson, RequestError } from '../../../lib/http';
import { parseWorkspaceGrant } from '../../chart-workspace/contract';
import type { DownloadGrant } from '../../charts/distribution';

import type { ListingFields } from '../../listings/edits';
export type SourceVersion = {
  viewer: number;
  chartId: number;
  version: string;
  fields?: ListingFields;
};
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

// Same-origin read for private buckets with no site CORS rule. Its fixed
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
  if (
    response.status !== 200 ||
    response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/zip'
  ) {
    await response.body?.cancel();
    const messages: Record<number, string> = {
      401: tr('登录状态已失效，请重新登录。'),
      403: tr('当前账号没有编辑此谱面的权限。'),
      404: tr('作品或原谱面包不可用，请重新选择。'),
      409: tr('作品版本已更新，请重新选择。'),
      419: tr('登录状态已变更，请刷新后重试。'),
      429: tr('读取过于频繁，请稍后重试。'),
    };
    throw new RequestError(
      messages[response.status] ?? tr('无法读取原谱面包，请稍后重试。'),
      response.status,
    );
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
    throw Error(tr('无法直接读取谱面包。'));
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
      if (size > cap) throw Error(tr('谱面包不能超过 200 MB。'));
      parts.push(value);
      progress(size, total);
    }
  } catch (e) {
    await reader.cancel().catch(() => {});
    throw e;
  } finally {
    reader.releaseLock();
  }
  if (!size || (total && size !== total)) throw Error(tr('谱面包未完整读取。'));
  return new File(parts, '作品-' + chartId + '.zip', { type: 'application/zip' });
}
