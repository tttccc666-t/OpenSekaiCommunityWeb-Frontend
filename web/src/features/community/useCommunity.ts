import { tr } from '../../i18n';
import { onScopeDispose, ref, shallowRef } from 'vue';
import { readJson, RequestError } from '../../lib/http';
import { parseCommunityResource } from './contract';
import type { CommunityResource, ResourceMap } from './types';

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
      const data = await readJson<unknown>(
        `/web-api/community.php?${new URLSearchParams({ ...query, resource })}`,
        signal,
      );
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
