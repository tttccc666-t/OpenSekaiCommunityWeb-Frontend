import { tr } from '../../i18n';
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import {
  parseEmailChangeAck,
  parseEmailChangeState,
  type EmailChangeAction,
  type EmailChangeAck,
  type EmailChangeState,
} from './contract';

/** No automatic retry: an unknown send may have delivered, and an unknown
 * complete may already have changed the email and revoked this session. */
export function useEmailChange() {
  const account = useAccount();
  const data = shallowRef<EmailChangeState | null>(null),
    busy = ref(false),
    error = ref(''),
    uncertain = ref(false);
  let controller: AbortController | undefined,
    generation = 0;
  const marker = () => {
    const session = account.session.value;
    return session?.user ? `${session.user.id}:${session.csrf}` : '';
  };
  function reset() {
    generation++;
    controller?.abort();
    controller = undefined;
    data.value = null;
    busy.value = false;
    error.value = '';
    uncertain.value = false;
  }
  watch(marker, reset, { flush: 'sync' });
  onBeforeUnmount(reset);
  async function run<T>(
    work: (signal: AbortSignal) => Promise<T>,
    completing = false,
  ): Promise<T | null> {
    if (busy.value) return null;
    const own = ++generation,
      identity = marker();
    if (!identity) {
      error.value = tr('请先登录并重新检查账户状态。');
      return null;
    }
    controller?.abort();
    controller = new AbortController();
    const active = controller;
    busy.value = true;
    error.value = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const abort = new Promise<never>((_, reject) => {
      active.signal.addEventListener(
        'abort',
        () => reject(new DOMException('Aborted', 'AbortError')),
        { once: true },
      );
      timer = setTimeout(() => {
        reject(
          new RequestError(
            tr('请求超时，请先重新检查账户；不要连续重复发码或提交。'),
            0,
            'REQUEST_TIMEOUT',
          ),
        );
        active.abort();
      }, 55000);
    });
    try {
      const result = await Promise.race([work(active.signal), abort]);
      if (own !== generation || identity !== marker() || active.signal.aborted) return null;
      return result;
    } catch (reason) {
      if (
        own === generation &&
        identity === marker() &&
        (!active.signal.aborted ||
          (reason instanceof RequestError && reason.code === 'REQUEST_TIMEOUT'))
      ) {
        if (
          completing &&
          (!(reason instanceof RequestError) || reason.status === 0 || reason.status >= 500)
        ) {
          uncertain.value = true;
          error.value = tr('邮箱可能已更换，请先重新检查账户状态，不要重复提交。');
        } else
          error.value =
            reason instanceof Error ? reason.message : tr('邮箱验证服务暂不可用，请稍后重试。');
      }
      return null;
    } finally {
      clearTimeout(timer);
      if (own === generation) busy.value = false;
    }
  }
  async function load() {
    const uid = account.session.value?.user?.id;
    const identity = marker();
    if (!uid) return null;
    const value = await run((signal) =>
      readJson<unknown>('/web-api/account-email.php', signal).then((raw) =>
        parseEmailChangeState(raw, uid),
      ),
    );
    if (value && identity === marker()) data.value = value;
    return value;
  }
  async function submit(
    action: EmailChangeAction,
    fields: Record<string, string>,
    token: string,
    expectedEmail = '',
  ): Promise<EmailChangeAck | null> {
    const session = account.session.value,
      uid = session?.user?.id,
      csrf = session?.csrf;
    if (!uid || !csrf || !token) {
      error.value = tr('请先检查登录状态并完成人机验证。');
      return null;
    }
    if (action === 'complete' && uncertain.value) {
      error.value = tr('邮箱可能已更换，请先重新检查账户状态，不要重复提交。');
      return null;
    }
    return run(async (signal) => {
      const raw = await postJson<unknown>(
        '/web-api/account-email.php',
        { action, ...fields, token, csrf },
        'account-email',
        signal,
      );
      return parseEmailChangeAck(raw, action, uid, { ...fields, expectedEmail });
    }, action === 'complete');
  }
  return { data, busy, error, uncertain, load, submit, reset };
}
