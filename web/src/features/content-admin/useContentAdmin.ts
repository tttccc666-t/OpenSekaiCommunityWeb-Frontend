import { allowed } from '../account/staff';
import { tr } from '../../i18n';
import { onScopeDispose, ref, shallowRef, watch } from 'vue';
import { postJson, readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import { contentQuery, parseContentPage, type ContentPage, type ContentResource } from './contract';
export function useContentAdmin() {
  const account = useAccount(),
    result = shallowRef<ContentPage | null>(null);
  const pending = ref(false),
    busy = ref(false),
    error = ref(''),
    notice = ref(''),
    uncertain = ref(false);
  let controller: AbortController | undefined,
    mutationController: AbortController | undefined,
    generation = 0;
  const identity = () => account.session.value?.user?.id;
  const csrfToken = () => account.session.value?.csrf;
  function clear() {
    generation++;
    controller?.abort();
    controller = undefined;
    mutationController?.abort();
    mutationController = undefined;
    result.value = null;
    pending.value = false;
    busy.value = false;
    error.value = '';
    notice.value = '';
    uncertain.value = false;
  }
  // Identity includes the session binding, not just the user ID. A same-user
  // re-login/CSRF rotation must invalidate work synchronously, even when logout
  // and login both happen before Vue's next rendering tick.
  watch([identity, csrfToken], clear, { flush: 'sync' });
  onScopeDispose(clear);
  async function load(resource: ContentResource, q = '', page = 1, visibility = 'all') {
    if (busy.value) return;
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal,
      own = ++generation,
      actor = identity(),
      binding = csrfToken();
    pending.value = true;
    error.value = '';
    uncertain.value = false;
    // Never show the previous resource's private list under a new tab.
    result.value = null;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      if (controller?.signal === signal) controller.abort();
    }, 20000);
    try {
      if (
        !actor ||
        !allowed(account.session.value?.user, resource === 'events' ? 'events' : 'announcements')
      )
        return;
      const data = parseContentPage(
        await readJson(
          `/web-api/content-admin.php?${contentQuery(resource, q, page, visibility)}`,
          signal,
        ),
        resource,
        actor,
      );
      if (generation === own && identity() === actor && csrfToken() === binding && !signal.aborted)
        result.value = data;
    } catch (reason) {
      if (
        generation !== own ||
        identity() !== actor ||
        csrfToken() !== binding ||
        (signal.aborted && !timedOut)
      )
        return;
      error.value = timedOut
        ? tr('加载超时，请重试。')
        : reason instanceof Error
          ? reason.message
          : tr('暂时无法读取内容。');
      if (reason instanceof RequestError && [401, 403, 419].includes(reason.status))
        void account.refresh();
    } finally {
      clearTimeout(timer);
      if (generation === own) pending.value = false;
    }
  }
  async function mutate(
    resource: ContentResource,
    action: 'save' | 'delete',
    fields: Record<string, unknown>,
  ) {
    const actor = identity(),
      csrf = account.session.value?.csrf;
    if (
      !actor ||
      !allowed(account.session.value?.user, resource === 'events' ? 'events' : 'announcements') ||
      !csrf ||
      busy.value ||
      pending.value
    )
      return false;
    const body = { ...fields, resource, action, csrf };
    // The rules and results can each fit their character limits yet together
    // exceed the 64 KiB JSON limit set by Nginx and the PHP endpoint.
    if (new TextEncoder().encode(JSON.stringify(body)).byteLength > 65536) {
      error.value = tr('提交内容合计超过 64 KiB，请缩短正文、规则或结果后再保存。');
      return false;
    }
    busy.value = true;
    error.value = '';
    notice.value = '';
    uncertain.value = false;
    const own = ++generation,
      mutation = new AbortController(),
      timer = setTimeout(() => mutation.abort(), 25000);
    mutationController = mutation;
    const ownsMutation = () =>
      own === generation &&
      actor === identity() &&
      csrf === csrfToken() &&
      mutationController === mutation;
    try {
      const ack = await postJson<{
        resource: string;
        action: string;
        id: number;
        actorId: number;
        replayed: boolean;
      }>('/web-api/content-admin.php', body, 'content-admin', mutation.signal);
      if (!ownsMutation() || mutation.signal.aborted) return false;
      if (
        ack.resource !== resource ||
        ack.action !== action ||
        ack.actorId !== actor ||
        !Number.isSafeInteger(ack.id) ||
        ack.id < 1 ||
        typeof ack.replayed !== 'boolean'
      )
        throw new Error(tr('操作回执异常，请刷新确认结果，勿重复创建。'));
      notice.value = action === 'delete' ? tr('内容已删除。') : tr('内容已保存。');
      return true;
    } catch (reason) {
      if (ownsMutation()) {
        uncertain.value =
          mutation.signal.aborted || (reason instanceof RequestError && reason.status === 0);
        error.value = uncertain.value
          ? tr('连接中断，结果尚未确认。可以重试原提交，或刷新列表确认；请勿修改后重复创建。')
          : reason instanceof Error
            ? reason.message
            : tr('保存未完成，请重试。');
        if (reason instanceof RequestError && [401, 403, 419].includes(reason.status))
          void account.refresh();
      }
      return false;
    } finally {
      clearTimeout(timer);
      // A cancelled old request may settle after the next session started its
      // own write. It must not unlock or otherwise change that new operation.
      if (mutationController === mutation) {
        mutationController = undefined;
        busy.value = false;
      }
    }
  }
  return { result, pending, busy, error, notice, uncertain, load, mutate };
}
