import { tr } from '../../i18n';
import { onScopeDispose, readonly, ref, shallowRef, watch } from 'vue';
import { readJson, postJson } from '../../lib/http';
import { useSocialOwner } from '../social/useSocial';
import {
  parseWorkspace,
  parseWorkspaceAck,
  parseWorkspaceDetail,
  parseWorkspaceGrant,
  workspaceKey,
  type WorkspaceAction,
  type WorkspaceDetail,
  type WorkspacePage,
  type WorkspaceView,
} from './contract';
export function useWorkspace<V extends WorkspaceView>(view: V) {
  const owner = useSocialOwner(),
    data = shallowRef<WorkspacePage<V> | null>(null),
    notice = ref('');
  const keys = new Map<string, string>();
  let context = '';
  function reset() {
    owner.reset();
    data.value = null;
    notice.value = '';
    keys.clear();
    context = '';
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
  async function load(q = '', page = 1, status = 'all', chartId = 0) {
    const userId = owner.userId();
    if (!userId || owner.busy.value || !Number.isSafeInteger(page) || page < 1) return null;
    const key = JSON.stringify([q, page, status, chartId]);
    if (context !== key) {
      owner.reset();
      data.value = null;
      notice.value = '';
      context = key;
    }
    const next = await owner.run(false, async (signal) =>
      parseWorkspace(
        await readJson<unknown>(
          `/web-api/chart-workspace.php?view=${view}&status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}&page=${page}&per_page=15${chartId ? `&chart_id=${chartId}` : ''}`,
          signal,
        ),
        view,
        userId,
        chartId,
      ),
    );
    if (next) data.value = next;
    return next;
  }
  async function mutate(
    action: WorkspaceAction,
    chartId: number,
    version: string,
    fields: Record<string, unknown> = {},
  ) {
    const userId = owner.userId(),
      csrf = owner.account.session.value?.csrf;
    if (!userId || !csrf || owner.pending.value || owner.busy.value) return null;
    const fingerprint = JSON.stringify([action, chartId, version, fields]),
      key = keys.get(fingerprint) ?? workspaceKey();
    keys.set(fingerprint, key);
    const ack = await owner.run(true, async (signal) =>
      parseWorkspaceAck(
        await postJson<unknown>(
          '/web-api/chart-workspace.php',
          { ...fields, action, chartId, version, requestId: key, csrf },
          'chart-workspace',
          signal,
        ),
        action,
        userId,
        chartId,
      ),
    );
    if (ack) {
      keys.delete(fingerprint);
      notice.value = tr('操作已保存。');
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
    mutate,
    reset,
  };
}
export function useWorkspaceDetail() {
  const owner = useSocialOwner(),
    data = shallowRef<WorkspaceDetail | null>(null);
  function reset() {
    owner.reset();
    data.value = null;
  }
  watch(
    () =>
      `${owner.identityKey()}:${owner.account.session.value?.user?.isAdmin ?? ''}:${owner.account.session.value?.user?.isOwner ?? ''}`,
    reset,
    { flush: 'sync' },
  );
  onScopeDispose(() => {
    data.value = null;
  });
  async function load(id: number) {
    const userId = owner.userId();
    if (!userId || owner.busy.value || !Number.isSafeInteger(id) || id < 1) return null;
    data.value = null;
    const next = await owner.run(false, async (signal) =>
      parseWorkspaceDetail(
        await readJson<unknown>(`/web-api/chart-workspace.php?view=detail&chart_id=${id}`, signal),
        userId,
        id,
      ),
    );
    if (next) data.value = next;
    return next;
  }
  async function grant(preview: boolean) {
    const current = data.value,
      csrf = owner.account.session.value?.csrf;
    if (!current || !csrf || owner.pending.value || owner.busy.value) return null;
    return owner.run(true, async (signal) =>
      parseWorkspaceGrant(
        await postJson<unknown>(
          '/web-api/workspace-resource.php',
          { action: preview ? 'preview' : 'download', chartId: current.chartId, csrf },
          'workspace-resource',
          signal,
        ),
        current.chartId,
        preview,
      ),
    );
  }
  return {
    data: readonly(data),
    pending: readonly(owner.pending),
    busy: readonly(owner.busy),
    error: readonly(owner.error),
    load,
    grant,
    reset,
  };
}
