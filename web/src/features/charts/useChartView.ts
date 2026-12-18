import { watch, type ShallowRef } from 'vue';
import { postJson } from '../../lib/http';
import type { ChartDetailData } from './types';

async function countOnce(id: number) {
  const key = 'ojsk.chart-view.' + id;
  try {
    if (sessionStorage.getItem(key)) return;
    // Reserve before the POST, including a rapid back/forward or refresh.
    sessionStorage.setItem(key, '1');
  } catch {
    // The page still works in browsers that disable storage.
  }
  try {
    const { chartId, views } = await postJson<{ chartId: number; views: number }>(
      '/web-api/chart.php',
      { id },
      'chart-view',
    );
    if (chartId === id && Number.isSafeInteger(views) && views > 0) return views;
  } catch {
    // Never retry automatically: the server may already have committed.
  }
  try {
    sessionStorage.removeItem(key);
  } catch {
    // No session storage.
  }
}

/** Only count a rendered detail page, never a read for prefetch or preview. */
export function useChartView(result: ShallowRef<ChartDetailData | null>) {
  watch(
    () => result.value?.chart.id,
    (id, _, onCleanup) => {
      if (!id) return;
      let active = true;
      onCleanup(() => {
        active = false;
        document.removeEventListener('visibilitychange', whenVisible);
      });
      const whenVisible = async () => {
        if (document.visibilityState !== 'visible' || result.value?.chart.id !== id) return;
        document.removeEventListener('visibilitychange', whenVisible);
        const views = await countOnce(id);
        const current = result.value;
        if (
          !active ||
          !current ||
          current.chart.id !== id ||
          !views ||
          views <= current.detail.views
        )
          return;
        result.value = { ...current, detail: { ...current.detail, views } };
      };
      if (document.visibilityState === 'visible') void whenVisible();
      else document.addEventListener('visibilitychange', whenVisible);
    },
    { flush: 'post' },
  );
}
