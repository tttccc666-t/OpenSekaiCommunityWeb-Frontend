import { allowed } from '../account/staff';
import { tr } from '../../i18n';
import { onScopeDispose, readonly, ref, shallowRef, watch } from 'vue';
import { readJson, postJson } from '../../lib/http';
import { useSocialOwner } from '../social/useSocial';
import {
  parseEventPage,
  parseEventAck,
  type EventActionPage,
  type EventView,
  type ReviewFilter,
  type ReviewStatus,
} from './contract';
export function useEventActions<V extends EventView>(view: V) {
  const owner = useSocialOwner(),
    data = shallowRef<EventActionPage<V> | null>(null),
    notice = ref('');
  let context = '';
  function reset() {
    owner.reset();
    data.value = null;
    notice.value = '';
    context = '';
  }
  watch(owner.identityKey, reset, { flush: 'sync' });
  onScopeDispose(() => {
    data.value = null;
    notice.value = '';
    context = '';
  });
  async function load(eventId: number, q = '', page = 1, status: ReviewFilter = 'all') {
    const user = owner.account.session.value?.user;
    if (view === 'review' && !allowed(user, 'events')) return null;
    if (
      !owner.userId() ||
      !Number.isSafeInteger(eventId) ||
      eventId < (view === 'review' ? 0 : 1) ||
      !Number.isSafeInteger(page) ||
      page < 1
    )
      return null;
    const key = JSON.stringify([eventId, q, page, status]);
    if (context !== key) {
      owner.reset();
      data.value = null;
      notice.value = '';
      context = key;
    }
    const next = await owner.run(false, async (signal, userId) =>
      parseEventPage(
        await readJson<unknown>(
          `/web-api/event-actions.php?view=${view}&event_id=${eventId}&page=${page}&per_page=15&q=${encodeURIComponent(q)}${view === 'charts' ? '' : `&status=${status}`}`,
          signal,
        ),
        view,
        eventId,
        userId!,
      ),
    );
    if (next) data.value = next;
    return next;
  }
  async function mutate(
    action: 'join' | 'review',
    eventId: number,
    chartId: number,
    fields: Record<string, unknown>,
    requestId: string,
  ) {
    if ((action === 'review' && view !== 'review') || (action === 'join' && view !== 'charts'))
      return null;
    const user = owner.account.session.value?.user;
    if (action === 'review' && !allowed(user, 'events')) return null;
    const userId = owner.userId(),
      csrf = owner.account.session.value?.csrf;
    if (!userId || !csrf || owner.pending.value) return null;
    const ack = await owner.run(true, async (signal) =>
      parseEventAck(
        await postJson<unknown>(
          '/web-api/event-actions.php',
          { ...fields, action, eventId, chartId, requestId, csrf },
          'event-actions',
          signal,
        ),
        action,
        eventId,
        chartId,
        userId,
      ),
    );
    if (ack)
      notice.value =
        action === 'join'
          ? ack.replayed
            ? tr('这首谱面已经报名，无需重复提交。')
            : tr('报名成功！可在下方查看自己的参赛记录。')
          : tr('评审已保存，参赛者将收到站内消息。');
    return ack;
  }
  return {
    data: readonly(data),
    pending: readonly(owner.pending),
    busy: readonly(owner.busy),
    error: readonly(owner.error),
    notice: readonly(notice),
    load,
    reset,
    join: (eventId: number, chartId: number, key: string) =>
      mutate(
        'join',
        eventId,
        chartId,
        data.value?.event?.submissionVersion
          ? { eventVersion: data.value.event.submissionVersion }
          : {},
        key,
      ),
    review: (
      eventId: number,
      chartId: number,
      status: ReviewStatus,
      score: number | null,
      comment: string,
      version: string,
      key: string,
    ) => mutate('review', eventId, chartId, { status, score, comment, version }, key),
  };
}
