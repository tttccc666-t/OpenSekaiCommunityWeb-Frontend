import { computed, onScopeDispose, ref, watch } from 'vue';
import { tr } from '../../i18n';
import { postJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';

export function useAssistant() {
  const { session } = useAccount();
  const owner = computed(() => session.value?.user?.id);
  const busy = ref(false);
  const error = ref('');
  let current: AbortController | undefined;
  function reset() {
    current?.abort();
    current = undefined;
    busy.value = false;
    error.value = '';
  }
  watch([owner, () => session.value?.csrf], reset, { flush: 'sync' });
  onScopeDispose(reset);
  async function run<T>(
    build: () => Promise<Record<string, unknown>>,
    parse: (data: unknown) => T,
  ) {
    const csrf = session.value?.csrf;
    if (busy.value || !owner.value || !csrf) return;
    const task = new AbortController();
    current = task;
    busy.value = true;
    error.value = '';
    const timer = setTimeout(() => task.abort(), 32000);
    try {
      const params = await build();
      if (current !== task || task.signal.aborted) return;
      const requestId = hex(crypto.getRandomValues(new Uint8Array(16)));
      const response = await postJson<unknown>(
        '/web-api/interactions.php',
        { ...params, requestId, csrf },
        'interactions',
        task.signal,
      );
      if (current === task && !task.signal.aborted) return parse(response);
    } catch (e) {
      if (current === task)
        error.value = e instanceof RequestError ? e.message : tr('智能服务暂不可用，请稍后再试');
    } finally {
      clearTimeout(timer);
      if (current === task) {
        if (task.signal.aborted) error.value = tr('智能服务暂不可用，请稍后再试');
        busy.value = false;
        current = undefined;
      }
    }
  }
  return { owner, busy, error, reset, run };
}
function hex(value: Uint8Array) {
  return Array.from(value, (b) => b.toString(16).padStart(2, '0')).join('');
}
export async function textVersion(text: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}
