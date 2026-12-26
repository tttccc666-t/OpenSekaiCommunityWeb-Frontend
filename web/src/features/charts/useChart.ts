import { tr } from '../../i18n';
import { onScopeDispose, ref, shallowRef } from 'vue';
import { readJson, RequestError } from '../../lib/http';
import { parseChartDetail } from './contract';
import type { ChartDetailData } from './types';

export function useChart() {
  const result = shallowRef<ChartDetailData | null>(null);
  const pending = ref(false);
  const error = ref('');
  const status = ref<number | null>(null);
  let controller: AbortController | undefined;
  let generation = 0;
  let disposed = false;

  function reset() {
    generation++;
    controller?.abort();
    result.value = null;
    pending.value = false;
    error.value = '';
    status.value = null;
  }
  async function load(id: number) {
    if (disposed) return;
    reset();
    controller = new AbortController();
    const signal = controller.signal;
    const current = generation;
    pending.value = true;
    try {
      const data = parseChartDetail(await readJson<unknown>(`/web-api/chart.php?id=${id}`, signal));
      if (data.chart.id !== id) throw new Error(tr('谱面详情格式异常，请稍后重试。'));
      if (current === generation) result.value = data;
    } catch (reason) {
      if (current === generation && !signal.aborted) {
        status.value = reason instanceof RequestError ? reason.status : null;
        error.value =
          reason instanceof RequestError ||
          (reason instanceof Error && /格式异常/.test(reason.message))
            ? reason.message
            : tr('暂时无法加载谱面，请稍后重试。');
      }
    } finally {
      if (current === generation) pending.value = false;
    }
  }
  onScopeDispose(() => {
    disposed = true;
    reset();
  });
  return { result, pending, error, status, load, reset };
}
