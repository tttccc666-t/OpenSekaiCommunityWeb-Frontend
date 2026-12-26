import { tr } from '../../i18n';
import { onScopeDispose, readonly, ref, shallowRef, watch } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import {
  parseFollow,
  parseFollowing,
  parseFollowAck,
  parseInbox,
  parseReadAck,
  type FollowState,
  type FollowingPage,
  type InboxPage,
} from './contract';

/** One mounted view owns its request. User changes clear private data
 * synchronously; there is no browser-storage cache or automatic POST replay. */
export function useSocialOwner() {
  const account = useAccount();
  const pending = ref(false),
    busy = ref(false),
    error = ref(''),
    notice = ref('');
  let generation = 0,
    disposed = false;
  let controller: AbortController | undefined;
  const userId = () => account.session.value?.user?.id ?? null;
  const identityKey = () => `${userId() ?? ''}:${account.session.value?.csrf ?? ''}`;
  const reset = () => {
    generation++;
    controller?.abort();
    pending.value = false;
    busy.value = false;
    error.value = '';
    notice.value = '';
  };
  async function run<T>(
    write: boolean,
    task: (signal: AbortSignal, owner: number | null) => Promise<T>,
  ) {
    if (disposed || busy.value) return null;
    controller?.abort();
    const own = ++generation,
      owner = userId(),
      request = new AbortController();
    controller = request;
    pending.value = !write;
    busy.value = write;
    error.value = '';
    notice.value = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      request.abort();
    }, 20000);
    try {
      const result = await new Promise<T>((resolve, reject) => {
        let settled = false;
        const finish = (deliver: () => void) => {
          if (settled) return;
          settled = true;
          request.signal.removeEventListener('abort', abort);
          deliver();
        };
        const abort = () => finish(() => reject(new DOMException('Aborted', 'AbortError')));
        request.signal.addEventListener('abort', abort, { once: true });
        if (request.signal.aborted) {
          abort();
          return;
        }
        void task(request.signal, owner).then(
          (value) => finish(() => resolve(value)),
          (reason) => finish(() => reject(reason)),
        );
      });
      if (disposed || own !== generation || request.signal.aborted || owner !== userId())
        return null;
      return result;
    } catch (reason) {
      if (!disposed && own === generation && (!request.signal.aborted || timedOut)) {
        error.value = timedOut
          ? tr('请求超时，请刷新状态确认结果后再操作。')
          : reason instanceof RequestError ||
              (reason instanceof Error && /格式异常/.test(reason.message))
            ? reason.message
            : tr('消息服务暂时不可用，请稍后重试。');
        if (reason instanceof RequestError && [401, 419].includes(reason.status)) {
          void account.refresh();
        }
      }
      return null;
    } finally {
      clearTimeout(timer);
      if (own === generation) {
        pending.value = false;
        busy.value = false;
      }
    }
  }
  onScopeDispose(() => {
    disposed = true;
    reset();
  });
  return { account, pending, busy, error, notice, userId, identityKey, reset, run };
}

export function useInbox() {
  const owner = useSocialOwner();
  const result = shallowRef<InboxPage | null>(null);
  watch(
    owner.identityKey,
    () => {
      owner.reset();
      result.value = null;
    },
    { flush: 'sync' },
  );
  async function load(page = 1, filter: 'all' | 'unread' = 'all') {
    if (!owner.userId() || !Number.isSafeInteger(page) || page < 1) return null;
    const next = await owner.run(false, async (signal, id) =>
      parseInbox(
        await readJson<unknown>(
          `/web-api/social.php?view=inbox&page=${page}&per_page=15&filter=${filter}`,
          signal,
        ),
        id!,
      ),
    );
    if (next) result.value = next;
    return next;
  }
  async function read(id?: number) {
    const user = owner.userId(),
      csrf = owner.account.session.value?.csrf,
      snapshot = result.value;
    if (!user || !csrf || !snapshot || snapshot.viewerId !== user || owner.pending.value)
      return false;
    const action = id === undefined ? 'read-all' : 'read';
    if (id === undefined && snapshot.throughId < 1) return false;
    const ack = await owner.run(true, async (signal) =>
      parseReadAck(
        await postJson<unknown>(
          '/web-api/social.php',
          { action, ...(id === undefined ? { throughId: snapshot.throughId } : { id }), csrf },
          'social',
          signal,
        ),
        action,
        user,
      ),
    );
    if (!ack) return false;
    result.value = {
      ...snapshot,
      unreadCount: ack.unreadCount,
      items: snapshot.items.map((item) =>
        id === undefined || item.id === id ? { ...item, isRead: true } : item,
      ),
    };
    owner.notice.value = tr('已标记为已读。');
    if (snapshot.filter === 'unread') {
      const refreshed = await load(snapshot.page, snapshot.filter);
      owner.notice.value = refreshed
        ? tr('已标记为已读。')
        : tr('已标记为已读；列表暂未刷新，可稍后重新加载。');
    }
    return true;
  }
  return {
    result: readonly(result),
    pending: readonly(owner.pending),
    busy: readonly(owner.busy),
    error: readonly(owner.error),
    notice: readonly(owner.notice),
    load,
    read,
  };
}

export function useFollowing() {
  const owner = useSocialOwner();
  const result = shallowRef<FollowState | null>(null);
  let currentArtist = 0;
  watch(
    owner.identityKey,
    () => {
      owner.reset();
      result.value = null;
    },
    { flush: 'sync' },
  );
  async function load(artistId: number) {
    if (!Number.isSafeInteger(artistId) || artistId < 1) return null;
    if (currentArtist !== artistId) {
      owner.reset();
      currentArtist = artistId;
    }
    result.value = null;
    const next = await owner.run(false, async (signal, userId) =>
      parseFollow(
        await readJson<unknown>(`/web-api/social.php?view=artist&artist_id=${artistId}`, signal),
        artistId,
        userId,
      ),
    );
    if (next) result.value = next;
    return next;
  }
  async function set(artistId: number, following: boolean) {
    const user = owner.userId(),
      csrf = owner.account.session.value?.csrf;
    if (
      !user ||
      !csrf ||
      !result.value?.canFollow ||
      result.value.artistId !== artistId ||
      owner.pending.value
    )
      return null;
    const next = await owner.run(true, async (signal) =>
      parseFollowAck(
        await postJson<unknown>(
          '/web-api/social.php',
          { action: 'follow', artistId, following, csrf },
          'social',
          signal,
        ),
        artistId,
        user,
      ),
    );
    if (next) {
      result.value = next;
      owner.notice.value = next.following ? tr('已关注这位谱师。') : tr('已取消关注。');
    }
    return next;
  }
  return {
    result: readonly(result),
    pending: readonly(owner.pending),
    busy: readonly(owner.busy),
    error: readonly(owner.error),
    notice: readonly(owner.notice),
    load,
    set,
  };
}
export function useFollowingList() {
  const owner = useSocialOwner();
  const result = shallowRef<FollowingPage | null>(null);
  watch(
    owner.identityKey,
    () => {
      owner.reset();
      result.value = null;
    },
    { flush: 'sync' },
  );
  async function load(page = 1, q = '') {
    if (!owner.userId() || !Number.isSafeInteger(page) || page < 1) return null;
    const next = await owner.run(false, async (signal, userId) =>
      parseFollowing(
        await readJson<unknown>(
          `/web-api/social.php?view=following&page=${page}&per_page=12&q=${encodeURIComponent(q)}`,
          signal,
        ),
        userId!,
      ),
    );
    if (next) result.value = next;
    return next;
  }
  return {
    result: readonly(result),
    pending: readonly(owner.pending),
    error: readonly(owner.error),
    load,
  };
}
