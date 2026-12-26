import { tr } from '../../i18n';
import { readonly, shallowRef, watch } from 'vue';
import { readJson, postJson } from '../../lib/http';
import { useSocialOwner } from '../social/useSocial';
import {
  parseChartTools,
  parseChartToolAck,
  type ChartToolState,
  type ChartToolAction,
} from './contract';
export function useChartTools() {
  const owner = useSocialOwner(),
    result = shallowRef<ChartToolState | null>(null);
  let currentChart = 0;
  function reset() {
    owner.reset();
    result.value = null;
    currentChart = 0;
  }
  watch(owner.identityKey, reset, { flush: 'sync' });
  async function load(chartId: number) {
    if (!Number.isSafeInteger(chartId) || chartId < 1) return null;
    if (chartId !== currentChart) {
      reset();
      currentChart = chartId;
    }
    const next = await owner.run(false, async (signal, userId) =>
      parseChartTools(
        await readJson<unknown>(`/web-api/chart-actions.php?chart_id=${chartId}`, signal),
        chartId,
        userId,
      ),
    );
    if (next) result.value = next;
    return next;
  }
  async function mutate(
    action: ChartToolAction,
    fields: Record<string, unknown>,
    requestId: string,
  ) {
    const user = owner.userId(),
      csrf = owner.account.session.value?.csrf,
      snapshot = result.value,
      id = currentChart;
    if (
      !user ||
      !csrf ||
      !snapshot ||
      snapshot.chartId !== id ||
      snapshot.viewer.userId !== user ||
      owner.pending.value
    )
      return null;
    const ack = await owner.run(true, async (signal) =>
      parseChartToolAck(
        await postJson<unknown>(
          '/web-api/chart-actions.php',
          { ...fields, action, chartId: id, requestId, csrf },
          'chart-actions',
          signal,
        ),
        action,
        id,
        user,
      ),
    );
    if (ack) {
      result.value = ack.state;
      owner.notice.value =
        action === 'edit-description'
          ? tr('简介和标签已保存。')
          : action === 'contribute-translation'
            ? ack.replayed
              ? tr('你已有一份待审核的译名建议。')
              : tr('译名建议已提交，采纳结果会通过站内消息通知。')
            : ack.replayed
              ? tr('你已举报过此内容，原举报记录保持不变。')
              : tr('举报已提交，管理员审核后会通过站内消息告知结果。');
    }
    return ack;
  }
  return {
    result: readonly(result),
    pending: readonly(owner.pending),
    busy: readonly(owner.busy),
    error: readonly(owner.error),
    notice: readonly(owner.notice),
    load,
    mutate,
    reset,
  };
}
