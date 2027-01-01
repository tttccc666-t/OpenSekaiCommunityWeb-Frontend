import { tr } from '../../i18n';
import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import {
  canReadTab,
  banStates,
  type BanState,
  adminQuery,
  parseAdminPage,
  type AdminPage,
  type AdminTab,
} from './contract';
export function useAdmin() {
  const account = useAccount(),
    result = shallowRef<AdminPage | null>(null);
  const pending = ref(false),
    busy = ref(false),
    error = ref(''),
    notice = ref('');
  let controller: AbortController | undefined,
    generation = 0;
  const identity = () => account.session.value?.user?.id;
  const clear = () => {
    generation++;
    controller?.abort();
    result.value = null;
    pending.value = false;
    error.value = '';
    notice.value = '';
  };
  watch(identity, clear);
  onScopeDispose(clear);
  async function load(tab: AdminTab, q = '', page = 1, zone = 'all') {
    if (busy.value) return;
    controller?.abort();
    controller = new AbortController();
    const own = ++generation,
      actor = identity(),
      signal = controller.signal;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      if (controller?.signal === signal) controller.abort();
    }, 20000);
    pending.value = true;
    error.value = '';
    // Never keep one tab's private records under another tab's heading.
    if (result.value?.tab !== tab) result.value = null;
    try {
      if (!actor || !canReadTab(account.session.value?.user, tab)) {
        result.value = null;
        return;
      }
      const data = parseAdminPage(
        await readJson(`/web-api/admin.php?${adminQuery(tab, q, page, zone)}`, signal),
        tab,
        actor,
      );
      if (own === generation && !signal.aborted && identity() === actor) result.value = data;
    } catch (e) {
      if (own !== generation || (signal.aborted && !timedOut)) return;
      result.value = null;
      error.value = timedOut
        ? tr('加载超时，请重试。')
        : e instanceof Error
          ? e.message
          : tr('暂时无法读取管理数据。');
      if (e instanceof RequestError && [401, 403, 419].includes(e.status)) void account.refresh();
    } finally {
      clearTimeout(timer);
      if (own === generation) pending.value = false;
    }
  }
  async function mutate(action: string, fields: Record<string, unknown>): Promise<boolean> {
    const actor = identity(),
      csrf = account.session.value?.csrf;
    if (!actor || !csrf || busy.value || pending.value) return false;
    busy.value = true;
    error.value = '';
    notice.value = '';
    const own = generation,
      mutation = new AbortController();
    const timer = setTimeout(() => mutation.abort(), 25000);
    try {
      const ack = await postJson<{
        action: string;
        id: number;
        actorId: number;
        replayed: boolean;
        banState?: BanState;
      }>('/web-api/admin.php', { ...fields, action, csrf }, 'admin', mutation.signal);
      if (own !== generation || actor !== identity() || mutation.signal.aborted) return false;
      if (
        ack.action !== action ||
        ack.actorId !== actor ||
        (action === 'user-ban' &&
          (ack.id !== fields.userId ||
            (fields.banned === true && !banStates.some((s) => s === ack.banState)))) ||
        (action === 'user-access' && ack.id !== fields.userId) ||
        (action === 'ban-review' && ack.id !== fields.caseId) ||
        (action === 'chart-review' && ack.id !== fields.chartId) ||
        !Number.isSafeInteger(ack.id) ||
        typeof ack.replayed !== 'boolean'
      )
        throw new Error(tr('操作回执异常，请刷新确认结果，勿重复提交。'));
      notice.value =
        action === 'user-ban' && ack.banState === 'pending'
          ? tr('申请已提交，站长批准前账号仍可正常使用。')
          : action === 'ban-review'
            ? fields.decision === 'approve'
              ? tr('已批准，封禁从现在开始生效。')
              : tr('已驳回申请，账号状态未改变。')
            : action === 'user-access'
              ? tr('管理员权限已保存。')
              : action === 'chart-review'
                ? ack.replayed
                  ? tr('举报已被处理，本次未重复执行。')
                  : tr('举报已处理，相关通知已发送。')
                : action === 'listing-review' && fields.edits
                  ? ack.replayed
                    ? tr('这份申请已被处理，请查看最新状态。')
                    : tr('修改提议已发送，等待投稿人确认后上架。')
                  : tr('操作已保存。');
      return true;
    } catch (e) {
      if (own === generation && actor === identity()) {
        error.value = mutation.signal.aborted
          ? tr('请求超时，请刷新确认结果，勿重复提交。')
          : e instanceof Error
            ? e.message
            : tr('操作未完成，请重试。');
        if (e instanceof RequestError && [401, 403, 419].includes(e.status)) void account.refresh();
      }
      return false;
    } finally {
      clearTimeout(timer);
      busy.value = false;
    }
  }
  return { result, pending, busy, error, notice, load, mutate };
}
