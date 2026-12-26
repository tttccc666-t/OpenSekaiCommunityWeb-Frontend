import { tr } from '../../i18n';
import { RequestError } from '../../lib/http';
import { CHUNK_BYTES } from './contract';
export async function chunkHash(blob: Blob): Promise<string> {
  if (blob.size < 1 || blob.size > CHUNK_BYTES) throw new RequestError(tr('分片大小无效。'), 0);
  if (!globalThis.crypto?.subtle)
    throw new RequestError(
      tr('当前浏览器无法安全校验分片，请使用新版浏览器并通过 HTTPS 访问。'),
      0,
    );
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('');
}
export interface ChunkRequest {
  id: string;
  index: number;
  csrf: string;
  sha256: string;
  blob: Blob;
  signal: AbortSignal;
  progress: (bytes: number) => void;
}
/** One bounded chunk, never the whole archive. Progress comes from actual XHR
 * upload bytes, not an invented timer. Abort settles even before load/error. */
export function sendChunk(input: ChunkRequest): Promise<unknown> {
  if (
    !/^[a-f0-9]{24}$/.test(input.id) ||
    !Number.isInteger(input.index) ||
    input.index < 0 ||
    input.index >= 200 ||
    !/^[a-f0-9]{64}$/.test(input.csrf) ||
    !/^[a-f0-9]{64}$/.test(input.sha256) ||
    input.blob.size < 1 ||
    input.blob.size > CHUNK_BYTES
  )
    return Promise.reject(new RequestError(tr('分片请求无效，请重新检查任务。'), 0));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const timer = setTimeout(() => {
      finish(() =>
        reject(new RequestError(tr('分片传输超时，请检查任务后继续。'), 0, 'REQUEST_TIMEOUT')),
      );
      xhr.abort();
    }, 45_000);
    function finish(deliver: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      input.signal.removeEventListener('abort', abort);
      xhr.upload.onprogress = null;
      deliver();
    }
    function abort() {
      finish(() => reject(new DOMException('Upload aborted', 'AbortError')));
      xhr.abort();
    }
    if (input.signal.aborted) {
      abort();
      return;
    }
    xhr.open('POST', `/web-api/upload-chunk.php?id=${input.id}&index=${input.index}`);
    xhr.withCredentials = true;
    xhr.timeout = 45_000;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-OJSK-Action', 'upload-chunk');
    xhr.setRequestHeader('X-CSRF-Token', input.csrf);
    xhr.setRequestHeader('X-Chunk-SHA256', input.sha256);
    xhr.upload.onprogress = (event) => {
      if (!settled && !input.signal.aborted)
        input.progress(Math.max(0, Math.min(input.blob.size, event.loaded)));
    };
    xhr.onerror = () =>
      finish(() => reject(new RequestError(tr('网络连接中断，请检查任务后继续传输。'), 0)));
    xhr.ontimeout = () =>
      finish(() =>
        reject(new RequestError(tr('分片传输超时，请检查任务后继续。'), 0, 'REQUEST_TIMEOUT')),
      );
    xhr.onabort = () => finish(() => reject(new DOMException('Upload aborted', 'AbortError')));
    xhr.onload = () =>
      finish(() => {
        if (
          !xhr.getResponseHeader('Content-Type')?.toLowerCase().includes('application/json') ||
          xhr.responseText.length > 16_384
        ) {
          reject(
            new RequestError(
              xhr.status === 413
                ? tr('服务器拒绝了分片大小，请联系管理员检查上传限制。')
                : xhr.status === 429
                  ? tr('上传操作过于频繁，请稍后继续。')
                  : tr('服务器未返回有效分片结果，请重新检查任务。'),
              xhr.status,
            ),
          );
          return;
        }
        try {
          const payload = JSON.parse(xhr.responseText);
          if (xhr.status < 200 || xhr.status >= 300 || payload?.ok !== true || !payload.data)
            reject(
              new RequestError(
                typeof payload?.error?.message === 'string'
                  ? payload.error.message
                  : tr('分片未被确认，请重新检查任务。'),
                xhr.status,
                typeof payload?.error?.code === 'string' ? payload.error.code : undefined,
              ),
            );
          else resolve(payload.data);
        } catch {
          reject(new RequestError(tr('分片结果不完整，请重新检查任务。'), xhr.status));
        }
      });
    input.signal.addEventListener('abort', abort, { once: true });
    try {
      xhr.send(input.blob);
    } catch {
      finish(() => reject(new RequestError(tr('无法发送分片，请检查网络后重试。'), 0)));
    }
  });
}
