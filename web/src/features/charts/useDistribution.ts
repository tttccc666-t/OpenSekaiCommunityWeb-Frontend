import { tr } from '../../i18n';
import { onScopeDispose, ref, shallowRef } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import {
  parseDownloadGrant,
  parsePreviewGrant,
  type DownloadGrant,
  type PreviewGrant,
} from './distribution';

function ownedRequest<T>(request: (id: number, signal: AbortSignal) => Promise<T>) {
  const result = shallowRef<T | null>(null);
  const pending = ref(false);
  const error = ref('');
  let controller: AbortController | undefined;
  let generation = 0;
  let disposed = false;
  function reset() {
    generation++;
    controller?.abort();
    result.value = null;
    pending.value = false;
    error.value = '';
  }
  async function load(id: number): Promise<T | null> {
    if (disposed || !Number.isSafeInteger(id) || id < 1) return null;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    const current = ++generation;
    result.value = null;
    pending.value = true;
    error.value = '';
    try {
      const value = await request(id, signal);
      if (current !== generation || disposed) return null;
      result.value = value;
      return value;
    } catch (reason) {
      if (current === generation && !signal.aborted)
        error.value =
          reason instanceof RequestError ||
          (reason instanceof Error && /格式异常/.test(reason.message))
            ? reason.message
            : tr('请求暂时未完成，请稍后重试。');
      return null;
    } finally {
      if (current === generation) pending.value = false;
    }
  }
  onScopeDispose(() => {
    disposed = true;
    reset();
  });
  return { result, pending, error, load, reset };
}

export function useChartPreview() {
  return ownedRequest<PreviewGrant>(async (id, signal) =>
    parsePreviewGrant(await readJson<unknown>(`/web-api/chart-preview.php?id=${id}`, signal), id),
  );
}

export function useChartDownload(onReady?: (grant: DownloadGrant) => void) {
  const state = ownedRequest<DownloadGrant>(async (id, signal) =>
    parseDownloadGrant(
      await postJson<unknown>('/web-api/chart-download.php', { id }, 'chart-download', signal),
      id,
    ),
  );
  return {
    ...state,
    async prepare(id: number) {
      if (state.pending.value) return null;
      const grant = await state.load(id);
      // Disposal/new navigation may occur between response validation and its
      // navigation side effect. The callback is a code-only test seam.
      if (!grant || state.result.value !== grant) return null;
      try {
        onReady?.(grant);
      } catch {
        state.error.value = tr('未能启动下载，请检查浏览器设置后再试。');
        return null;
      }
      return grant;
    },
  };
}
