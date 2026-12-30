import { tr } from '../../i18n';
import { onScopeDispose, ref, shallowRef } from 'vue';
import { readJson, RequestError } from '../../lib/http';
import { parseCommunityResource } from './contract';
import type { CommunityResource, ResourceMap } from './types';

// Event navigation and timed reveals are read-only. Bound the wait even when
// the transport stalls mid-response, without retrying writes or HTTP errors.
async function readEvent(url: string, signal: AbortSignal, retry = true): Promise<unknown> {
  const request = new AbortController();
  const cancel = () => request.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 6000);
  const deadline = new Promise<never>((_, reject) => {
    request.signal.onabort = () =>
      reject(new RequestError('加载超时，请重试。', 0, 'EVENT_TIMEOUT'));
  });
  try {
    return await Promise.race([readJson<unknown>(url, request.signal), deadline]);
  } catch (reason) {
    if (!retry || signal.aborted || !(reason instanceof RequestError) || reason.status !== 0)
      throw reason;
  } finally {
    clearTimeout(timer);
    request.signal.onabort = null;
    signal.removeEventListener('abort', cancel);
  }
  return readEvent(url, signal, false);
}

export function useCommunity<K extends CommunityResource>(resource: K) {
  const result = shallowRef<ResourceMap[K] | null>(null);
  const pending = ref(false);
  const error = ref('');
  let controller: AbortController | undefined;
  let generation = 0;
  let disposed = false;
  let identity: string | undefined;
  function reset() {
    generation++;
    controller?.abort();
    result.value = null;
    pending.value = false;
    error.value = '';
    identity = undefined;
  }
  async function load(query: Record<string, string>) {
    if (disposed) return;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    const current = ++generation;
    const nextIdentity = query.id ?? '';
    if (nextIdentity !== identity) result.value = null;
    identity = nextIdentity;
    pending.value = true;
    error.value = '';
    try {
      const url = `/web-api/community.php?${new URLSearchParams({ ...query, resource })}`;
      const data =
        resource === 'event' || resource === 'events'
          ? await readEvent(url, signal)
          : await readJson<unknown>(url, signal);
      const parsed = parseCommunityResource(resource, data);
      if (current === generation) result.value = parsed;
    } catch (reason) {
      if (current === generation && !signal.aborted)
        error.value =
          reason instanceof RequestError ||
          (reason instanceof Error && /格式异常/.test(reason.message))
            ? reason.message
            : tr('暂时无法加载社区内容，请稍后重试。');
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
