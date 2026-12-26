import { tr } from '../../i18n';
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import {
  parseEditableProfile,
  profileFileProblem,
  type EditableProfile,
  type ProfileMedia,
} from './contract';

function bounded<T>(
  controller: AbortController,
  milliseconds: number,
  work: () => Promise<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const abort = () => finish(() => reject(new DOMException('Request aborted', 'AbortError')));
    const timer = setTimeout(() => {
      finish(() =>
        reject(
          new RequestError(tr('请求超时，请重新加载资料确认保存结果。'), 0, 'REQUEST_TIMEOUT'),
        ),
      );
      controller.abort();
    }, milliseconds);
    function finish(callback: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      controller.signal.removeEventListener('abort', abort);
      callback();
    }
    controller.signal.addEventListener('abort', abort, { once: true });
    if (controller.signal.aborted) {
      abort();
      return;
    }
    try {
      void work().then(
        (result) => finish(() => resolve(result)),
        (error) => finish(() => reject(error)),
      );
    } catch (error) {
      finish(() => reject(error));
    }
  });
}

/** The upload progress is bytes sent to this server. After 100% the UI clearly
 * changes to cloud verification instead of pretending publication is complete. */
export function profileImageRequest(
  kind: ProfileMedia,
  file: File,
  csrf: string,
  version: string,
  sha256: string,
  signal: AbortSignal,
  progress: (value: number) => void,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const stop = () => {
      finish(() => reject(new DOMException('Request aborted', 'AbortError')));
      xhr.abort();
    };
    function finish(work: () => void) {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', stop);
      work();
    }
    if (signal.aborted) {
      stop();
      return;
    }
    signal.addEventListener('abort', stop, { once: true });
    xhr.open('POST', `/web-api/profile.php?media=${kind}`);
    xhr.timeout = 120000;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-OJSK-Action', 'profile-media');
    xhr.setRequestHeader('X-CSRF-Token', csrf);
    xhr.setRequestHeader('X-Profile-Version', version);
    xhr.setRequestHeader('X-File-SHA256', sha256);
    xhr.upload.onprogress = (event) => {
      if (!settled && !signal.aborted && event.lengthComputable)
        progress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onerror = () =>
      finish(() =>
        reject(new RequestError(tr('网络连接中断，图片可能已保存。请先重新加载资料确认。'), 0)),
      );
    xhr.ontimeout = () =>
      finish(() =>
        reject(
          new RequestError(
            tr('图片保存超时，请先重新加载资料确认，不要连续重复上传。'),
            0,
            'REQUEST_TIMEOUT',
          ),
        ),
      );
    xhr.onabort = () => finish(() => reject(new DOMException('Request aborted', 'AbortError')));
    xhr.onload = () =>
      finish(() => {
        if (!xhr.getResponseHeader('Content-Type')?.toLowerCase().includes('application/json')) {
          reject(
            new RequestError(
              xhr.status === 413
                ? tr('图片超过服务器接收限制，请尝试缩小后上传。')
                : tr('服务器暂未返回有效结果，请重新加载资料确认。'),
              xhr.status,
            ),
          );
          return;
        }
        try {
          const body = JSON.parse(xhr.responseText);
          if (xhr.status < 200 || xhr.status >= 300 || body?.ok !== true || !body.data) {
            reject(
              new RequestError(
                typeof body?.error?.message === 'string'
                  ? body.error.message
                  : tr('图片保存未完成，请重试。'),
                xhr.status,
                typeof body?.error?.code === 'string' ? body.error.code : undefined,
              ),
            );
            return;
          }
          resolve(body.data);
        } catch {
          reject(new RequestError(tr('响应数据不完整，请先重新加载资料确认。'), xhr.status));
        }
      });
    try {
      xhr.send(file);
    } catch {
      finish(() => reject(new RequestError(tr('图片暂时无法上传，请重试。'), 0)));
    }
  });
}

export function useProfile() {
  const account = useAccount();
  const data = shallowRef<EditableProfile | null>(null),
    pending = ref(false),
    busy = ref(false),
    error = ref(''),
    stage = ref(''),
    progress = ref(0);
  let controller: AbortController | undefined,
    generation = 0,
    disposed = false;
  const identity = () => {
    const session = account.session.value;
    return session?.user ? `${session.user.id}:${session.csrf}` : '';
  };
  function reset() {
    generation++;
    controller?.abort();
    data.value = null;
    pending.value = false;
    busy.value = false;
    error.value = '';
    stage.value = '';
    progress.value = 0;
  }
  watch(identity, reset, { flush: 'sync' });
  const current = (own: number, marker: string, signal: AbortSignal) =>
    !disposed && own === generation && marker === identity() && !signal.aborted;
  async function failure(reason: unknown, own: number, marker: string, signal: AbortSignal) {
    if (disposed || own !== generation || marker !== identity()) return;
    error.value = signal.aborted
      ? tr('请求已中断，请先重新加载资料确认保存结果。')
      : reason instanceof RequestError ||
          (reason instanceof Error && /格式异常/.test(reason.message))
        ? reason.message
        : tr('个人资料暂时不可用，请稍后重试。');
    if (reason instanceof RequestError && [401, 403, 419].includes(reason.status))
      await account.refresh();
  }
  async function load() {
    if (busy.value) return;
    const userId = account.session.value?.user?.id;
    if (!userId) {
      reset();
      return;
    }
    controller?.abort();
    controller = new AbortController();
    const request = controller,
      own = ++generation,
      marker = identity();
    pending.value = true;
    error.value = '';
    try {
      const result = parseEditableProfile(
        await bounded(request, 15000, () => readJson('/web-api/profile.php', request.signal)),
        userId,
      );
      if (current(own, marker, request.signal)) data.value = result;
    } catch (reason) {
      await failure(reason, own, marker, request.signal);
    } finally {
      if (!disposed && own === generation) pending.value = false;
    }
  }
  async function save(username: string, bio: string) {
    const session = account.session.value,
      profile = data.value;
    if (!session?.user || !profile || busy.value || pending.value) return false;
    controller?.abort();
    controller = new AbortController();
    const request = controller,
      own = ++generation,
      marker = identity();
    busy.value = true;
    error.value = '';
    stage.value = '正在保存资料';
    try {
      const result = parseEditableProfile(
        await bounded(request, 20000, () =>
          postJson(
            '/web-api/profile.php',
            { action: 'save', username, bio, version: profile.version, csrf: session.csrf },
            'profile',
            request.signal,
          ),
        ),
        session.user.id,
      );
      if (!current(own, marker, request.signal)) return false;
      data.value = result;
      await account.refresh();
      return current(own, marker, request.signal);
    } catch (reason) {
      await failure(reason, own, marker, request.signal);
      return false;
    } finally {
      if (!disposed && own === generation) {
        busy.value = false;
        stage.value = '';
      }
    }
  }
  async function upload(kind: ProfileMedia, file: File) {
    const session = account.session.value,
      profile = data.value;
    if (!session?.user || !profile || busy.value || pending.value) return false;
    const problem = profileFileProblem(file, kind);
    if (problem) {
      error.value = problem;
      return false;
    }
    controller?.abort();
    controller = new AbortController();
    const request = controller,
      own = ++generation,
      marker = identity();
    busy.value = true;
    error.value = '';
    stage.value = tr('正在校验图片');
    progress.value = 0;
    try {
      const hash = await bounded(request, 20000, async () =>
        Array.from(
          new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())),
          (value) => value.toString(16).padStart(2, '0'),
        ).join(''),
      );
      if (!current(own, marker, request.signal)) return false;
      stage.value = tr('正在上传图片');
      const result = parseEditableProfile(
        await bounded(request, 125000, () =>
          profileImageRequest(
            kind,
            file,
            session.csrf,
            profile.version,
            hash,
            request.signal,
            (value) => {
              if (current(own, marker, request.signal)) {
                progress.value = value;
                if (value === 100) stage.value = '正在验证并保存到云端';
              }
            },
          ),
        ),
        session.user.id,
      );
      if (!current(own, marker, request.signal)) return false;
      data.value = result;
      progress.value = 100;
      await account.refresh();
      return current(own, marker, request.signal);
    } catch (reason) {
      await failure(reason, own, marker, request.signal);
      return false;
    } finally {
      if (!disposed && own === generation) {
        busy.value = false;
        stage.value = '';
      }
    }
  }
  onBeforeUnmount(() => {
    disposed = true;
    reset();
  });
  return { data, pending, busy, error, stage, progress, load, save, upload, reset };
}
