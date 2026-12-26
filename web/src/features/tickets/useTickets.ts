import { tr } from '../../i18n';
import { ref, shallowRef, onBeforeUnmount, watch } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import { parseTicketAck, parseTickets, type TicketAck, type TicketPage } from './contract';

function bounded<T>(
  controller: AbortController,
  milliseconds: number,
  request: () => Promise<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const abort = () => finish(() => reject(new DOMException('Request aborted', 'AbortError')));
    const timer = setTimeout(() => {
      finish(() =>
        reject(new RequestError(tr('请求超时，请刷新确认操作结果。'), 0, 'REQUEST_TIMEOUT')),
      );
      controller.abort();
    }, milliseconds);
    function finish(work: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      controller.signal.removeEventListener('abort', abort);
      work();
    }
    controller.signal.addEventListener('abort', abort, { once: true });
    if (controller.signal.aborted) {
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

export function useTickets() {
  const account = useAccount();
  const data = shallowRef<TicketPage | null>(null),
    pending = ref(false),
    busy = ref(false),
    error = ref('');
  let generation = 0,
    controller: AbortController | undefined,
    disposed = false;
  const identity = () => {
    const value = account.session.value;
    return value?.user
      ? `${value.user.id}:${value.csrf}:${value.user.isAdmin}:${value.user.isOwner}`
      : '';
  };
  const message = (reason: unknown) =>
    reason instanceof RequestError || (reason instanceof Error && /格式异常/.test(reason.message))
      ? reason.message
      : tr('工单服务暂时不可用，请稍后重试。');
  function reset() {
    generation++;
    controller?.abort();
    data.value = null;
    pending.value = false;
    busy.value = false;
    error.value = '';
  }
  // A same-user relogin or role change is a new owner too. Clear sensitive
  // ticket contents synchronously, even if a transport ignores AbortSignal.
  watch(identity, reset, { flush: 'sync' });
  async function load(query: URLSearchParams, id: number, scope: 'mine' | 'all') {
    if (busy.value) return;
    const userId = account.session.value?.user?.id,
      ownerIdentity = identity();
    if (!userId) {
      reset();
      return;
    }
    controller?.abort();
    controller = new AbortController();
    const requestController = controller,
      own = ++generation,
      signal = requestController.signal;
    pending.value = true;
    error.value = '';
    data.value = null;
    try {
      const value = parseTickets(
        await bounded(requestController, 15000, () =>
          readJson(`/web-api/tickets.php?${query}`, signal),
        ),
        userId,
        id,
        scope,
      );
      if (!disposed && generation === own && !signal.aborted && identity() === ownerIdentity)
        data.value = value;
    } catch (reason) {
      if (!disposed && generation === own && identity() === ownerIdentity) {
        error.value = signal.aborted ? tr('加载超时，请重新加载。') : message(reason);
        if (reason instanceof RequestError && [401, 403, 419].includes(reason.status))
          await account.refresh();
      }
    } finally {
      if (!disposed && generation === own) pending.value = false;
    }
  }
  async function mutate(
    action: TicketAck['action'],
    payload: Record<string, unknown>,
  ): Promise<TicketAck | null> {
    if (busy.value || pending.value) return null;
    const session = account.session.value;
    const ownerIdentity = identity();
    if (!session?.user) {
      error.value = tr('请先登录。');
      return null;
    }
    controller?.abort();
    controller = new AbortController();
    const requestController = controller,
      own = ++generation,
      signal = requestController.signal,
      userId = session.user.id;
    busy.value = true;
    error.value = '';
    try {
      const result = parseTicketAck(
        await bounded(requestController, 40000, () =>
          postJson(
            '/web-api/tickets.php',
            { action, ...payload, csrf: session.csrf },
            'tickets',
            signal,
          ),
        ),
        userId,
        action,
      );
      if (!disposed && generation === own && !signal.aborted && identity() === ownerIdentity)
        return result;
    } catch (reason) {
      if (!disposed && generation === own && identity() === ownerIdentity) {
        error.value = signal.aborted
          ? tr('请求超时，工单可能已保存。请先刷新列表确认，不要重复发起新工单。')
          : message(reason);
        if (reason instanceof RequestError && [401, 403, 419].includes(reason.status))
          await account.refresh();
      }
    } finally {
      if (!disposed && generation === own) busy.value = false;
    }
    return null;
  }
  onBeforeUnmount(() => {
    disposed = true;
    reset();
  });
  return { data, pending, busy, error, load, mutate, reset };
}
