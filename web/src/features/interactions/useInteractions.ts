import { tr } from '../../i18n';
import { onScopeDispose, readonly, ref, shallowRef } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import {
  parseInteractionAck,
  parseInteractionPage,
  type InteractionAction,
  type InteractionAck,
  type InteractionPage,
} from './contract';

/** Each instance belongs to one chart panel. No cached identity, optimistic
 * comment insertion, automatic POST retry or navigation side effect. */
export function useInteractions() {
  const account = useAccount();
  const result = shallowRef<InteractionPage | null>(null);
  const pending = ref(false),
    busy = ref(false),
    error = ref(''),
    notice = ref(''),
    reauthNeeded = ref(false);
  let chartId = 0,
    generation = 0,
    disposed = false;
  let controller: AbortController | undefined;
  const currentUser = () => account.session.value?.user?.id ?? null;
  function message(reason: unknown) {
    return reason instanceof RequestError ||
      (reason instanceof Error && /格式异常/.test(reason.message))
      ? reason.message
      : tr('互动服务暂时不可用，请稍后重新加载。');
  }
  function reset() {
    generation++;
    controller?.abort();
    chartId = 0;
    result.value = null;
    pending.value = false;
    busy.value = false;
    error.value = '';
    notice.value = '';
    reauthNeeded.value = false;
  }
  async function bounded<T>(signal: AbortSignal, request: () => Promise<T>): Promise<T> {
    // Aborting a request is not evidence that the server cancelled its write.
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      const finish = (deliver: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        deliver();
      };
      const abort = () => finish(() => reject(new DOMException('Aborted', 'AbortError')));
      const timer = setTimeout(() => {
        finish(() =>
          reject(
            new RequestError(
              tr('请求超时，请先刷新状态确认结果，勿重复提交。'),
              0,
              'REQUEST_TIMEOUT',
            ),
          ),
        );
        if (controller?.signal === signal) controller.abort();
      }, 20000);
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) {
        abort();
        return;
      }
      try {
        void request().then(
          (value) => finish(() => resolve(value)),
          (reason) => finish(() => reject(reason)),
        );
      } catch (reason) {
        finish(() => reject(reason));
      }
    });
  }
  async function fetchPage(
    id: number,
    page: number,
    signal: AbortSignal,
    own: number,
    owner: number | null,
  ) {
    const data = parseInteractionPage(
      await bounded(signal, () =>
        readJson<unknown>(
          `/web-api/interactions.php?chart_id=${id}&page=${page}&per_page=15&player_rating=1&score_card=1`,
          signal,
        ),
      ),
      id,
    );
    if (disposed || own !== generation || signal.aborted || currentUser() !== owner) return null;
    if (data.viewer.userId !== owner) {
      if (data.viewer.userId !== null)
        throw new Error(tr('互动数据格式异常，请重新检查登录状态。'));
      reauthNeeded.value = owner !== null;
    }
    result.value = data;
    return data;
  }
  async function load(id: number, page = 1): Promise<InteractionPage | null> {
    if (
      disposed ||
      busy.value ||
      !Number.isSafeInteger(id) ||
      id < 1 ||
      !Number.isSafeInteger(page) ||
      page < 1
    )
      return null;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal,
      own = ++generation,
      owner = currentUser();
    if (chartId !== id) result.value = null;
    chartId = id;
    pending.value = true;
    error.value = '';
    notice.value = '';
    reauthNeeded.value = false;
    try {
      return await fetchPage(id, page, signal, own, owner);
    } catch (reason) {
      if (
        !disposed &&
        own === generation &&
        (!signal.aborted || (reason instanceof RequestError && reason.code === 'REQUEST_TIMEOUT'))
      )
        error.value = message(reason);
      return null;
    } finally {
      if (own === generation) pending.value = false;
    }
  }
  async function mutate(
    action: InteractionAction,
    fields: Record<string, unknown>,
    page?: number,
  ): Promise<InteractionAck | null> {
    if (disposed || busy.value || pending.value || chartId < 1) return null;
    const session = account.session.value,
      userId = session?.user?.id;
    if (!session?.csrf || !userId || result.value?.viewer.userId !== userId || reauthNeeded.value) {
      error.value = tr('请重新检查登录状态后再操作。');
      reauthNeeded.value = true;
      return null;
    }
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal,
      own = ++generation,
      id = chartId;
    busy.value = true;
    error.value = '';
    notice.value = '';
    let ack: InteractionAck | null = null;
    try {
      ack = parseInteractionAck(
        await bounded(signal, () =>
          postJson<unknown>(
            '/web-api/interactions.php',
            { ...fields, action, chartId: id, csrf: session.csrf },
            'interactions',
            signal,
          ),
        ),
        id,
        action,
        userId,
      );
      if (disposed || own !== generation || signal.aborted || currentUser() !== userId) return null;
      if (result.value) result.value = { ...result.value, stats: ack.stats, viewer: ack.viewer };
      notice.value =
        action === 'report-comment'
          ? tr('举报已提交，管理员审核后会决定是否移除。')
          : action === 'delete-comment'
            ? tr('评论已删除；为保留对话，已有回复仍可查看。')
            : action === 'comment'
              ? ack.replayed
                ? tr('这条评论此前已发布，已恢复服务器结果。')
                : tr('评论已发布。')
              : tr('反馈已更新。');
      try {
        await fetchPage(id, page ?? result.value?.page ?? 1, signal, own, userId);
      } catch (reason) {
        if (
          !disposed &&
          own === generation &&
          (!signal.aborted || (reason instanceof RequestError && reason.code === 'REQUEST_TIMEOUT'))
        )
          error.value = tr('操作已完成，但列表暂未刷新。{0}', message(reason));
      }
      return disposed || own !== generation || currentUser() !== userId ? null : ack;
    } catch (reason) {
      if (
        !disposed &&
        own === generation &&
        (!signal.aborted || (reason instanceof RequestError && reason.code === 'REQUEST_TIMEOUT'))
      ) {
        error.value = message(reason);
        if (reason instanceof RequestError && [401, 419].includes(reason.status))
          reauthNeeded.value = true;
      }
      return null;
    } finally {
      if (own === generation) busy.value = false;
    }
  }
  onScopeDispose(() => {
    disposed = true;
    reset();
  });
  return {
    result: readonly(result),
    pending: readonly(pending),
    busy: readonly(busy),
    error: readonly(error),
    notice: readonly(notice),
    reauthNeeded: readonly(reauthNeeded),
    load,
    reset,
    mutate,
  };
}
