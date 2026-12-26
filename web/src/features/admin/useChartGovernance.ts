import { tr } from '../../i18n';
import { onScopeDispose, readonly, ref, shallowRef, watch } from 'vue';
import { readJson, postJson } from '../../lib/http';
import { useSocialOwner } from '../social/useSocial';
import { workspaceKey } from '../chart-workspace/contract';
import {
  parseChartGovernance,
  parseGovernanceAck,
  type ChartGovernance,
  type GovernanceAction,
} from './chartGovernance';
export function useChartGovernance() {
  const owner = useSocialOwner(),
    data = shallowRef<ChartGovernance | null>(null),
    notice = ref('');
  const keys = new Map<string, string>();
  const isAdmin = () =>
    !!(owner.account.session.value?.user?.isAdmin || owner.account.session.value?.user?.isOwner);
  function reset() {
    owner.reset();
    data.value = null;
    notice.value = '';
    keys.clear();
  }
  watch(
    () =>
      `${owner.identityKey()}:${owner.account.session.value?.user?.isAdmin ?? ''}:${owner.account.session.value?.user?.isOwner ?? ''}`,
    reset,
    { flush: 'sync' },
  );
  onScopeDispose(() => {
    data.value = null;
    keys.clear();
  });
  async function load(chartId: number) {
    const viewerId = owner.userId();
    if (
      !viewerId ||
      !isAdmin() ||
      owner.busy.value ||
      !Number.isSafeInteger(chartId) ||
      chartId < 1
    )
      return null;
    if (data.value?.chartId !== chartId) {
      owner.reset();
      data.value = null;
      notice.value = '';
    }
    const next = await owner.run(false, async (signal) =>
      parseChartGovernance(
        await readJson<unknown>(`/web-api/chart-governance.php?chart_id=${chartId}`, signal),
        viewerId,
        chartId,
      ),
    );
    if (next) data.value = next;
    return next;
  }
  async function save(
    action: GovernanceAction,
    reason: string,
    value: 'published' | 'draft' | boolean,
  ) {
    const state = data.value,
      viewerId = owner.userId(),
      csrf = owner.account.session.value?.csrf;
    if (
      !isAdmin() ||
      !state?.canManage ||
      !viewerId ||
      !csrf ||
      owner.pending.value ||
      owner.busy.value ||
      !reason.trim() ||
      Array.from(reason.trim()).length > 200
    )
      return null;
    if (
      (action === 'visibility' && !['published', 'draft'].includes(String(value))) ||
      (action === 'lock' && typeof value !== 'boolean')
    )
      return null;
    const fields = action === 'visibility' ? { visibility: value } : { locked: value },
      fingerprint = JSON.stringify([action, state.chartId, state.version, reason.trim(), fields]),
      requestId = keys.get(fingerprint) ?? workspaceKey();
    keys.set(fingerprint, requestId);
    const ack = await owner.run(true, async (signal) =>
      parseGovernanceAck(
        await postJson<unknown>(
          '/web-api/chart-governance.php',
          {
            action,
            chartId: state.chartId,
            version: state.version,
            reason: reason.trim(),
            requestId,
            csrf,
            ...fields,
          },
          'chart-governance',
          signal,
        ),
        viewerId,
        state.chartId,
        action,
      ),
    );
    if (ack) {
      keys.delete(fingerprint);
      data.value = ack.state;
      notice.value = ack.replayed
        ? tr('操作已确认，未重复更改。')
        : tr('治理设置已保存，上传者会收到站内通知。');
    }
    return ack;
  }
  return {
    data: readonly(data),
    pending: readonly(owner.pending),
    busy: readonly(owner.busy),
    error: readonly(owner.error),
    notice: readonly(notice),
    load,
    save,
    reset,
  };
}
