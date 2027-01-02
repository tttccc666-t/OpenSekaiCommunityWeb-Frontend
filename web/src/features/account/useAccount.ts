import { tr } from '../../i18n';
import { readonly, ref, shallowRef } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import {
  parseAccountSession,
  parseEmailChallenge,
  type AccountSession,
  type EmailChallenge,
  type EmailPurpose,
} from './contract';

/** Abort network work and settle the owner even if a transport fails to honour
 * AbortSignal. No timed-out or late body can update the shared identity. */
function boundedRequest<T>(
  controller: AbortController,
  milliseconds: number,
  request: () => Promise<T>,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const aborted = () => finish(() => reject(new DOMException('Request aborted', 'AbortError')));
    const timer = setTimeout(() => {
      finish(() =>
        reject(
          new RequestError(tr('请求超时，请检查网络后重新检查登录状态。'), 0, 'REQUEST_TIMEOUT'),
        ),
      );
      controller.abort();
    }, milliseconds);
    function finish(deliver: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      controller.signal.removeEventListener('abort', aborted);
      deliver();
    }
    controller.signal.addEventListener('abort', aborted, { once: true });
    if (controller.signal.aborted) {
      aborted();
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

export function createAccountStore() {
  const session = shallowRef<AccountSession | null>(null);
  const ban = shallowRef<AccountSession['ban']>();
  const pending = ref(false);
  const busy = ref(false);
  const error = ref('');
  let controller: AbortController | undefined;
  let generation = 0;
  let read: Promise<AccountSession | null> | null = null;
  function message(reason: unknown) {
    return reason instanceof RequestError ||
      (reason instanceof Error && /格式异常/.test(reason.message))
      ? reason.message
      : tr('账户服务暂时不可用，请稍后重新检查登录状态。');
  }
  async function refresh(): Promise<AccountSession | null> {
    if (busy.value) return session.value;
    if (read) return read;
    const own = ++generation;
    controller?.abort();
    controller = new AbortController();
    const requestController = controller;
    const signal = requestController.signal;
    pending.value = true;
    error.value = '';
    read = (async () => {
      try {
        const next = parseAccountSession(
          await boundedRequest(requestController, 15000, () =>
            readJson<unknown>('/web-api/session.php', signal),
          ),
        );
        if (own !== generation || signal.aborted) return null;
        if (next.user || next.ban) ban.value = next.ban;
        session.value = next;
        return next;
      } catch (reason) {
        if (
          own === generation &&
          (!signal.aborted || (reason instanceof RequestError && reason.code === 'REQUEST_TIMEOUT'))
        ) {
          // No stale identity after a failed session check.
          session.value = null;
          error.value = message(reason);
        }
        return null;
      } finally {
        if (own === generation) {
          pending.value = false;
          read = null;
        }
      }
    })();
    return read;
  }
  async function mutate(
    action: 'password-login' | 'logout' | 'email-login' | 'register' | 'password-reset',
    fields: Record<string, unknown>,
    owner?: AbortSignal,
  ): Promise<AccountSession | null> {
    if (busy.value || owner?.aborted) return null;
    const csrf = session.value?.csrf;
    if (!csrf) {
      error.value = tr('请先重新检查登录状态，再提交操作。');
      return null;
    }
    controller?.abort();
    const own = ++generation;
    controller = new AbortController();
    const requestController = controller;
    const signal = requestController.signal;
    const cancel = () => {
      requestController.abort();
      if (own === generation) session.value = null;
    };
    owner?.addEventListener('abort', cancel, { once: true });
    read = null;
    pending.value = false;
    busy.value = true;
    error.value = '';
    let renewSession = false;
    try {
      const next = parseAccountSession(
        await boundedRequest(requestController, 35000, () =>
          postJson<unknown>(`/web-api/${action}.php`, { ...fields, csrf }, action, signal),
        ),
      );
      if (own !== generation || signal.aborted) return null;
      if (
        (['password-login', 'email-login', 'register'].includes(action) && next.user === null) ||
        (['logout', 'password-reset'].includes(action) && next.user !== null) ||
        (['email-login', 'register'].includes(action) &&
          next.user?.email.toLowerCase() !== String(fields.email).trim().toLowerCase())
      )
        throw new Error(tr('账户数据格式异常，请重新检查登录状态。'));
      session.value = next;
      ban.value = undefined;
      return next;
    } catch (reason) {
      if (own === generation) {
        // A failed/aborted write may have reached the server. Never replay it;
        // require a new read and a deliberate click with a fresh challenge.
        session.value = null;
        if (
          !signal.aborted ||
          (reason instanceof RequestError && reason.code === 'REQUEST_TIMEOUT')
        )
          error.value = message(reason);
        // Authentication errors remain indistinguishable on the wire. Only a
        // verified login can leave a one-time notice on this browser session.
        renewSession =
          reason instanceof RequestError &&
          (reason.status === 419 ||
            (action === 'password-login' && reason.code === 'INVALID_CREDENTIALS') ||
            (action === 'email-login' && reason.code === 'CODE_INVALID'));
      }
      return null;
    } finally {
      owner?.removeEventListener('abort', cancel);
      if (own === generation) busy.value = false;
      if (renewSession && own === generation && !signal.aborted) {
        const failure = error.value;
        const fresh = await refresh();
        if (fresh && !fresh.ban) error.value = failure;
      }
    }
  }
  async function sendCode(
    email: string,
    purpose: EmailPurpose,
    token: string,
    owner?: AbortSignal,
  ): Promise<EmailChallenge | null> {
    if (busy.value || owner?.aborted) return null;
    const csrf = session.value?.csrf;
    if (!csrf) {
      error.value = tr('请先重新检查登录状态，再申请验证码。');
      return null;
    }
    controller?.abort();
    const own = ++generation;
    controller = new AbortController();
    const requestController = controller;
    const signal = controller.signal;
    const cancel = () => requestController.abort();
    owner?.addEventListener('abort', cancel, { once: true });
    read = null;
    pending.value = false;
    busy.value = true;
    error.value = '';
    let renewSession = false;
    try {
      const ack = parseEmailChallenge(
        // Verification retries plus the mail-token and send requests may take
        // up to ~48s. Wait for their receipt without replaying an unknown send.
        await boundedRequest(requestController, 55000, () =>
          postJson<unknown>(
            '/web-api/email-code.php',
            { email, purpose, token, csrf },
            'email-code',
            signal,
          ),
        ),
        email,
        purpose,
      );
      if (own !== generation || signal.aborted || owner?.aborted) return null;
      return ack;
    } catch (reason) {
      if (
        own === generation &&
        (!signal.aborted || (reason instanceof RequestError && reason.code === 'REQUEST_TIMEOUT'))
      ) {
        error.value = message(reason);
        renewSession = reason instanceof RequestError && reason.status === 419;
      }
      return null;
    } finally {
      owner?.removeEventListener('abort', cancel);
      if (own === generation) busy.value = false;
      if (renewSession && own === generation && !owner?.aborted) {
        const failure = error.value;
        const fresh = await refresh();
        if (fresh) error.value = failure;
      }
    }
  }
  return {
    session: readonly(session),
    ban: readonly(ban),
    dismissBan: () => {
      ban.value = undefined;
    },
    pending: readonly(pending),
    busy: readonly(busy),
    error: readonly(error),
    refresh,
    clearError: () => {
      error.value = '';
    },
    sendCode,
    login: (email: string, password: string, token: string, signal?: AbortSignal) =>
      mutate('password-login', { email, password, token }, signal),
    loginCode: (
      email: string,
      challengeId: string,
      code: string,
      token: string,
      signal?: AbortSignal,
    ) => mutate('email-login', { email, challengeId, code, token }, signal),
    register: (
      email: string,
      challengeId: string,
      code: string,
      username: string,
      password: string,
      token: string,
      signal?: AbortSignal,
    ) => mutate('register', { email, challengeId, code, username, password, token }, signal),
    resetPassword: (
      email: string,
      challengeId: string,
      code: string,
      password: string,
      token: string,
      signal?: AbortSignal,
    ) => mutate('password-reset', { email, challengeId, code, password, token }, signal),
    logout: async (signal?: AbortSignal) => {
      const result = await mutate('logout', {}, signal);
      // The server expires the authenticated cookie. Bind the next anonymous
      // csrf token to a new guest cookie before offering another login form.
      if (!result || signal?.aborted) return null;
      return refresh();
    },
  };
}
const shared = createAccountStore();
export const useAccount = () => shared;
