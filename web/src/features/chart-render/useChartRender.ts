import { allowed } from '../account/staff';
import { tr } from '../../i18n';
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import { parseRenderAck, parseRenderState, type RenderJob } from './contract';
export function useChartRender() {
  const account = useAccount(),
    job = shallowRef<RenderJob | null>(null),
    busy = ref(false),
    error = ref('');
  let generation = 0,
    controller: AbortController | undefined,
    disposed = false;
  const identity = () => {
    const s = account.session.value;
    return s?.user ? `${s.user.id}:${s.csrf}:${s.user.isAdmin}:${s.user.isOwner}` : '';
  };
  function reset() {
    generation++;
    controller?.abort();
    controller = undefined;
    job.value = null;
    busy.value = false;
    error.value = '';
  }
  watch(identity, reset, { flush: 'sync' });
  onBeforeUnmount(() => {
    disposed = true;
    reset();
  });
  async function run(
    chartId: number,
    action?: 'request' | 'retry',
    requestId?: string,
  ): Promise<RenderJob | null | undefined> {
    const session = account.session.value;
    if (
      busy.value ||
      !session?.user ||
      !allowed(session.user, 'charts') ||
      !Number.isSafeInteger(chartId) ||
      chartId < 1
    )
      return;
    const own = ++generation,
      marker = identity(),
      request = new AbortController();
    controller = request;
    busy.value = true;
    error.value = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancelled = new Promise<never>((_, reject) => {
      request.signal.addEventListener(
        'abort',
        () => reject(new DOMException('Aborted', 'AbortError')),
        { once: true },
      );
      timer = setTimeout(() => request.abort(), 20000);
    });
    try {
      const payload = await Promise.race([
        action
          ? postJson(
              '/web-api/chart-render.php',
              { action, chartId, requestId, csrf: session.csrf },
              'chart-render',
              request.signal,
            )
          : readJson(`/web-api/chart-render.php?chart_id=${chartId}`, request.signal),
        cancelled,
      ]);
      if (disposed || generation !== own || marker !== identity() || request.signal.aborted) return;
      const result = action
        ? parseRenderAck(payload, session.user.id, chartId, action)
        : parseRenderState(payload, session.user.id, chartId);
      job.value = result;
      return result;
    } catch (reason) {
      if (!disposed && own === generation && marker === identity()) {
        error.value = request.signal.aborted
          ? tr('请求中断，后台任务可能已提交。请刷新状态确认，不要反复提交。')
          : reason instanceof RequestError ||
              (reason instanceof Error && /格式异常/.test(reason.message))
            ? reason.message
            : tr('确认图服务暂不可用，请稍后刷新状态。');
        if (reason instanceof RequestError && [401, 403, 419].includes(reason.status))
          void account.refresh();
      }
      return;
    } finally {
      clearTimeout(timer);
      if (own === generation && !disposed) {
        busy.value = false;
        controller = undefined;
      }
    }
  }
  return {
    job,
    busy,
    error,
    reset,
    load: (id: number) => run(id),
    submit: (id: number, action: 'request' | 'retry', requestId: string) =>
      run(id, action, requestId),
  };
}
