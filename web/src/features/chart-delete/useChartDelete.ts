import { tr } from '../../i18n';
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import {
  parseDeletionAck,
  parseDeletionPage,
  type DeletionAck,
  type DeletionPage,
} from './contract';
function bounded<T>(controller: AbortController, work: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const abort = () => finish(() => reject(new DOMException('Aborted', 'AbortError')));
    const timer = setTimeout(() => {
      finish(() =>
        reject(new RequestError(tr('请求超时，请刷新确认谱面删除状态。'), 0, 'REQUEST_TIMEOUT')),
      );
      controller.abort();
    }, 20000);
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
    void work().then(
      (value) => finish(() => resolve(value)),
      (error) => finish(() => reject(error)),
    );
  });
}
export function useChartDelete() {
  const account = useAccount(),
    data = shallowRef<DeletionPage | null>(null),
    pending = ref(false),
    busy = ref(false),
    error = ref('');
  let controller: AbortController | undefined,
    generation = 0,
    disposed = false;
  const identity = () => {
    const value = account.session.value;
    return value?.user
      ? `${value.user.id}:${value.csrf}:${value.user.isAdmin}:${value.user.isOwner}`
      : '';
  };
  function reset() {
    generation++;
    controller?.abort();
    data.value = null;
    pending.value = false;
    busy.value = false;
    error.value = '';
  }
  watch(identity, reset, { flush: 'sync' });
  async function run<T>(
    write: boolean,
    work: (signal: AbortSignal, userId: number, csrf: string) => Promise<T>,
  ): Promise<T | null> {
    const session = account.session.value;
    if (!session?.user || busy.value || (write && pending.value)) return null;
    controller?.abort();
    controller = new AbortController();
    const request = controller,
      own = ++generation,
      marker = identity();
    (write ? busy : pending).value = true;
    error.value = '';
    try {
      const result = await bounded(request, () =>
        work(request.signal, session.user!.id, session.csrf),
      );
      return !disposed && own === generation && identity() === marker && !request.signal.aborted
        ? result
        : null;
    } catch (reason) {
      if (!disposed && own === generation && identity() === marker) {
        error.value = request.signal.aborted
          ? tr('请求已中断，谱面可能已移除。请先刷新确认，不要重复操作。')
          : reason instanceof RequestError ||
              (reason instanceof Error && /格式异常/.test(reason.message))
            ? reason.message
            : tr('删除服务暂不可用，请稍后刷新确认。');
        if (reason instanceof RequestError && [401, 403, 419].includes(reason.status))
          await account.refresh();
      }
      return null;
    } finally {
      if (!disposed && own === generation) (write ? busy : pending).value = false;
    }
  }
  async function remove(
    chartIds: readonly number[],
    requestId: string,
  ): Promise<DeletionAck | null> {
    return run(true, async (signal, userId, csrf) =>
      parseDeletionAck(
        await postJson(
          '/web-api/chart-delete.php',
          { action: 'delete', chartIds: [...chartIds], requestId, csrf },
          'chart-delete',
          signal,
        ),
        userId,
        'delete',
        chartIds,
      ),
    );
  }
  async function retry(chartId: number): Promise<DeletionAck | null> {
    return run(true, async (signal, userId, csrf) =>
      parseDeletionAck(
        await postJson(
          '/web-api/chart-delete.php',
          { action: 'retry', chartId, csrf },
          'chart-delete',
          signal,
        ),
        userId,
        'retry',
        [chartId],
      ),
    );
  }
  async function load(scope: 'mine' | 'all', status: string, page: number) {
    const marker = identity();
    const expectedGeneration = generation + 1;
    const result = await run(false, async (signal, userId) =>
      parseDeletionPage(
        await readJson(
          `/web-api/chart-delete.php?${new URLSearchParams({ scope, status, page: String(page) })}`,
          signal,
        ),
        userId,
        scope,
      ),
    );
    if (result && !disposed && identity() === marker && generation === expectedGeneration)
      data.value = result;
  }
  onBeforeUnmount(() => {
    disposed = true;
    reset();
  });
  return { data, pending, busy, error, remove, retry, load, reset };
}
