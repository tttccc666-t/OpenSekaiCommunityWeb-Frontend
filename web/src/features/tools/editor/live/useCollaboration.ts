import { recordUsage } from '../../../../lib/toolUsage';
import { tr } from '../../../../i18n';
import type { AgentAttribution } from '../../../catalog/agentCredits';
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, onScopeDispose, ref, shallowRef, watch, type ShallowRef } from 'vue';
import { postJson, RequestError } from '../../../../lib/http';
import { useAccount } from '../../../account/useAccount';
import { asEditorChart, type EditorChart } from '../model';
import type { WorkspaceUser } from '../../../chart-workspace/contract';
import type { SourceVersion } from '../remote';
import { applyChange, attach, difference, rebase, shared, type Change } from './changes';
import type { ChartPoint, MemberView, Peer, PeerCursor, Presence } from './coordinates';
import { useMemberViews, type RosterPeer } from './memberViews';
import { useRoomToasts } from './toasts';
import { watchKey } from './invitation';
import { usePortraits } from './portraits';
import { useReplay } from './replay';
import { useStudio, type StudioFrame } from './studio';
import type { LocalState } from './studioJobs';

type Message = { id: string; name: string; uid: number; at: number; text: string };
type Frame =
  | StudioFrame
  | { type: 'seed' }
  | {
      type: 'welcome';
      viewer?: boolean;
      watchCode?: string;
      views?: boolean;
      studio?: boolean;
      chart: EditorChart;
      self: string;
      code: string;
      host: boolean;
      chat: Message[];
      epoch: string;
      rev: number;
    }
  | {
      type: 'members';
      members: RosterPeer[];
      credits?: WorkspaceUser[];
      avatarRoster?: string;
      attribution?: AgentAttribution;
    }
  | { type: 'watchInvite'; code: string }
  | { type: 'view'; from: string; view: MemberView | null }
  | { type: 'chat'; entry: Message }
  | { type: 'chatRejected' | 'endRejected' }
  | {
      type: 'edit';
      from: string;
      patch: Change;
      rev: number;
      agent?: { changeId: string; undo: boolean };
    }
  | { type: 'cursor'; from: string; point: ChartPoint | null }
  | { type: 'stale'; rev: number };

type Document = {
  chart: ShallowRef<EditorChart>;
  studio?: () => LocalState;
  instant?: () => boolean;
  origin: ShallowRef<SourceVersion | undefined>;
  adopt: (chart: EditorChart) => void;
  receive: (chart: EditorChart) => void;
  report: (message: string) => void;
};

const reasons: Record<number, string> = {
  4400: tr('协作消息格式异常，请刷新页面。'),
  4401: tr('连接凭证已过期，请重新加入。'),
  4403: tr('此操作仅限房主，已上传的作品请由作者创建房间。'),
  4404: tr('房间不存在或已结束，请核对房间码或联系作者。'),
  4409: tr('已有协作草稿，请选择「加入房间」。'),
  4410: tr('房主已结束协作，谱面已保留在本地。'),
  4411: tr('观看已结束，房主已离线或关闭了观看。'),
  4413: tr('数据接收超时，请重新连接。'),
  4422: tr('协作数据超限或格式不受支持，请检查谱面。'),
  4429: tr('房间数、成员或操作达到上限，请稍后再试。'),
  1009: tr('协作谱面超过大小限制。'),
};

export function useCollaboration(doc: Document) {
  const account = useAccount();
  const uid = computed(() => account.session.value?.user?.id);
  const status = ref<'idle' | 'connecting' | 'reconnecting' | 'online'>('idle');
  const online = computed(() => status.value === 'online');
  const active = computed(() => status.value !== 'idle');
  const open = ref(false),
    host = ref(false),
    code = ref(''),
    self = ref(''),
    notice = ref('');
  const pending = ref(false),
    unread = ref(0),
    revision = ref(0);
  const messages = shallowRef<Message[]>([]),
    members = shallowRef<Peer[]>([]);
  const sessionId = ref('');
  // A spectator has a separate, ephemeral canvas. Never adopt or rebase
  // it into the editor, its undo history, exports or saved drafts.
  const viewing = ref(false);
  const watchedChart = shallowRef<EditorChart>();
  const watchCode = ref<string>();
  const changingInvite = ref(false);
  let viewToken = '',
    autoFollow = false;
  const avatarRoster = shallowRef('');
  const portrait = usePortraits(members, avatarRoster);
  const notifications = useRoomToasts(portrait);
  const views = useMemberViews(
    members,
    self,
    (view) =>
      viewing.value ||
      (online.value && (socket?.bufferedAmount ?? 0) < 65536 && send({ type: 'view', view })),
  );
  const studio = useStudio(doc.studio, members, host, pending, revision, send);
  const replay = useReplay(cursor, views.receive);
  const credits = shallowRef<WorkspaceUser[]>();
  const attribution = shallowRef<AgentAttribution>();
  const enrolled = computed(() => credits.value?.some((person) => person.id === uid.value));
  // A member may be connected on both desktop and phone; offer one account per person.
  const coauthors = computed(() =>
    viewing.value
      ? []
      : (credits.value?.filter((person) => person.id !== uid.value) ??
        Array.from(
          new Map(
            members.value
              .filter((m) => m.uid !== uid.value && !m.agent && !m.viewer)
              .map((m) => [m.uid, { id: m.uid, username: m.name }]),
          ).values(),
        )),
  );
  const cursors = shallowRef<PeerCursor[]>([]);
  const expiry = new Map<string, number>();
  let epoch = '',
    retries = 0,
    generation = 0,
    applying = false;
  let socket: WebSocket | undefined, request: AbortController | undefined;
  let base: EditorChart | undefined, sent: EditorChart | undefined;
  let retryTimer = 0,
    renewTimer = 0,
    sendTimer = 0,
    cursorTimer = 0,
    connectTimer = 0;
  let nextPoint: ChartPoint | null = null;
  const warn = (message: string) => {
    notice.value = message;
    if (!open.value) doc.report(message);
  };

  function clearConnection() {
    changingInvite.value = false;
    watchCode.value = undefined;
    studio.clear();
    replay.finish();
    notifications.clear();
    views.clear();
    avatarRoster.value = '';
    generation++;
    request?.abort();
    socket?.close();
    socket = undefined;
    sent = undefined;
    for (const timer of [
      renewTimer,
      retryTimer,
      sendTimer,
      cursorTimer,
      connectTimer,
      ...expiry.values(),
    ])
      window.clearTimeout(timer);
    cursorTimer = sendTimer = 0;
    expiry.clear();
    cursors.value = [];
    members.value = [];
    nextPoint = null;
  }
  function leave(message = '') {
    clearConnection();
    viewing.value = autoFollow = false;
    watchedChart.value = undefined;
    viewToken = '';
    host.value = false;
    credits.value = undefined;
    attribution.value = undefined;
    code.value = self.value = sessionId.value = epoch = '';
    status.value = 'idle';
    messages.value = [];
    revision.value = retries = unread.value = 0;
    pending.value = false;
    base = undefined;
    notice.value = '';
    if (message) warn(message);
  }
  function send(value: unknown) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(value));
    return true;
  }
  function cursor(from: string, point: ChartPoint | null) {
    const member = members.value.find((m) => m.id === from);
    window.clearTimeout(expiry.get(from));
    expiry.delete(from);
    const other = cursors.value.filter((p) => p.id !== from);
    if (point && member && !member.viewer) {
      other.push({ ...member, point, at: performance.now() });
      if (point.touch)
        expiry.set(
          from,
          window.setTimeout(() => cursor(from, null), 1100),
        );
    }
    cursors.value = other;
  }
  const presence: Presence = {
    cursors,
    camera: (view) => {
      if (!viewing.value) views.publish(view);
    },
    point(p) {
      if (!online.value || viewing.value) return;
      nextPoint = p;
      if (!cursorTimer)
        cursorTimer = window.setTimeout(() => {
          cursorTimer = 0;
          if (online.value && (socket?.bufferedAmount ?? 0) < 65536)
            send({ type: 'cursor', point: nextPoint });
        }, 40);
    },
  };

  function flush() {
    sendTimer = 0;
    if (viewing.value || !base || !online.value || sent) return;
    const current = shared(doc.chart.value);
    const patch = difference(base, current);
    pending.value = !!patch;
    if (patch && send({ type: 'edit', rev: revision.value, patch })) sent = current;
  }
  function queue() {
    if (viewing.value || !base || applying) return;
    replay.skip();
    pending.value = true;
    if (!sent && !sendTimer && online.value) sendTimer = window.setTimeout(flush, 70);
  }
  function updateChart(next: EditorChart, adopt = false) {
    applying = true;
    try {
      if (adopt) doc.adopt(attach(doc.chart.value, next));
      else doc.receive(attach(doc.chart.value, next));
    } finally {
      applying = false;
    }
  }
  function combine(next: EditorChart) {
    if (!base) throw Error();
    if (viewing.value) {
      watchedChart.value = base = next;
      return;
    }
    const merged = rebase(base, shared(doc.chart.value), next);
    updateChart(merged);
    base = next;
  }
  function conflict() {
    leave(tr('远端与本地修改冲突，已暂停同步并保留本地谱面。请先保存工程，再重新加入。'));
    open.value = true;
  }
  watch(doc.chart, queue, { flush: 'sync' });
  watch(open, (v) => {
    if (v) {
      unread.value = 0;
      notifications.clear(true);
    }
  });
  watch([uid, doc.origin], () => leave(), { flush: 'sync' });
  onScopeDispose(() => leave());

  function followHost() {
    if (!autoFollow) return;
    const owner = members.value.find((m) => m.host && views.available(m.id));
    if (owner) {
      views.follow(owner.id);
      autoFollow = false;
    }
  }
  function receive(frame: Frame, initial: EditorChart, create: boolean) {
    switch (frame.type) {
      case 'seed':
        if (!create || base || online.value) throw Error();
        send({ type: 'seed', chart: shared(initial) });
        break;
      case 'welcome': {
        if (
          online.value ||
          (epoch && epoch !== frame.epoch) ||
          viewing.value !== (frame.viewer === true)
        )
          throw Error();
        window.clearTimeout(connectTimer);
        const next = asEditorChart(frame.chart);
        const joining = !base;
        if (viewing.value) {
          watchedChart.value = base = next;
          if (joining) open.value = false;
        } else if (base) {
          // The server may have committed an edit whose acknowledgement was lost.
          // A three-way merge treats that case as an idempotent edit.
          combine(next);
        } else {
          if (!create) {
            if (doc.chart.value !== initial) {
              leave(tr('连接期间本地谱面已变化，未覆盖你的修改。请重新加入。'));
              return;
            }
            updateChart(next, true);
          }
          base = create ? shared(initial) : next;
        }
        self.value = frame.self;
        // Old servers close the connection on unknown messages.
        if (frame.views === true) views.enable();
        studio.enabled.value = !viewing.value && frame.studio === true && !!doc.studio;
        if (joining) void recordUsage(create ? 'room-create' : 'room-join');
        sessionId.value = epoch = frame.epoch;
        status.value = 'online';
        revision.value = frame.rev;
        retries = 0;
        notice.value = '';
        code.value = viewing.value ? '' : frame.code;
        host.value = !viewing.value && frame.host;
        watchCode.value = host.value ? frame.watchCode : undefined;
        messages.value = frame.chat;
        flush();
        break;
      }
      case 'watchInvite':
        if (!host.value || (frame.code && !watchKey.test(frame.code))) throw Error();
        watchCode.value = frame.code;
        changingInvite.value = false;
        break;
      case 'studio':
        if (viewing.value) throw Error();
        studio.receive(frame);
        break;
      case 'members':
        replay.roster(frame.members);
        notifications.roster(members.value, frame.members, uid.value);
        members.value = frame.members;
        avatarRoster.value = frame.avatarRoster ?? '';
        views.roster(frame.members);
        followHost();
        credits.value = viewing.value ? undefined : frame.credits;
        attribution.value = host.value ? frame.attribution : undefined;
        for (const c of cursors.value)
          if (!members.value.some((m) => m.id === c.id)) cursor(c.id, null);
        break;
      case 'chat':
        messages.value = [...messages.value.slice(-79), frame.entry];
        if (!open.value && frame.entry.uid !== uid.value) {
          unread.value++;
          const sender = members.value.find((p) => p.uid === frame.entry.uid);
          if (sender) notifications.show(sender, 'chat', frame.entry.text);
        }
        break;
      case 'endRejected':
        warn(tr('其他成员刚刚修改了谱面，请检查最新内容后再结束协作。'));
        break;
      case 'chatRejected':
        warn(tr('消息未送达，发送过快或文字过长。'));
        break;
      case 'cursor':
        cursor(frame.from, frame.point);
        break;
      case 'view':
        views.receive(frame.from, frame.view);
        followHost();
        break;
      case 'stale':
        if (frame.rev !== revision.value || !sent) throw Error();
        // The ordered edit broadcasts have already rebased our optimistic changes.
        sent = undefined;
        queue();
        break;
      case 'edit': {
        if (!base || frame.rev !== revision.value + 1) throw Error();
        if (frame.from === self.value) {
          if (!sent) throw Error();
          base = sent;
          sent = undefined;
          if (!sendTimer) sendTimer = window.setTimeout(flush, 70);
        } else {
          const previous = base.notes;
          combine(applyChange(base, frame.patch));
          const peer = members.value.find((p) => p.id === frame.from);
          if (frame.agent && peer?.agent) {
            const next = {
              ...peer,
              agent: {
                ...peer.agent,
                changeId: frame.agent.undo ? undefined : frame.agent.changeId,
              },
            };
            members.value = members.value.map((p) => (p === peer ? next : p));
            replay.start(
              next,
              previous,
              frame.patch,
              views.spanFor(peer.id),
              pending.value || frame.agent.undo || doc.instant?.(),
            );
          } else replay.skip();
        }
        revision.value = frame.rev;
        break;
      }
      default:
        throw Error();
    }
  }

  async function ticket(signal: AbortSignal) {
    const source = viewing.value ? undefined : doc.origin.value;
    const csrf = account.session.value?.csrf;
    if (!csrf || !uid.value || (source && source.viewer !== uid.value))
      throw new RequestError(tr('请重新登录并打开自己的谱面。'), 401);
    const result = await postJson<{ ticket: string }>(
      '/web-api/chart-workspace.php',
      {
        action: 'live',
        csrf,
        chartId: source?.chartId ?? null,
        version: source?.version ?? null,
      },
      'chart-workspace',
      signal,
    );
    if (typeof result.ticket !== 'string') throw Error(tr('协作凭证不可用。'));
    return result.ticket;
  }

  function lost(reasonCode: number, error?: unknown) {
    const serverMessage = error instanceof RequestError && error.status > 0 ? error.message : '';
    // A suspended mobile tab can miss its renewal timer. Retry with fresh PHP authorization.
    const renewOnce = reasonCode === 4401 && base && !error && retries === 0;
    if (!renewOnce && (reasons[reasonCode] || serverMessage || !base || retries >= 5)) {
      const ended = viewing.value && (reasonCode === 4410 || reasonCode === 4404);
      const reason =
        serverMessage ||
        (ended ? tr('房间已结束或观看码已失效。') : reasons[reasonCode]) ||
        tr('协作服务不可用，请稍后再试。');
      // Once the host ends a local room its roster is final. Keep only
      // that shortlist for publishing this canvas; a different account,
      // document or room calls leave() and clears it.
      const finalCredits =
        reasonCode === 4410 && host.value && code.value ? credits.value : undefined;
      const names = reasonCode === 4410 && host.value ? attribution.value : undefined;
      leave(reason + (pending.value ? ' ' + tr('未同步的改动仍留在本地。') : ''));
      credits.value = finalCredits;
      attribution.value = names;
      return;
    }
    clearConnection();
    status.value = 'reconnecting';
    retryTimer = window.setTimeout(
      () => void connect(false, viewToken || code.value),
      Math.min(10000, 800 * 2 ** retries++),
    );
  }

  async function connect(create: boolean, roomCode: string, credit?: boolean) {
    clearConnection();
    const current = generation;
    const controller = new AbortController();
    request = controller;
    const initial = doc.chart.value;
    const activeAttempt = () => generation === current;
    connectTimer = window.setTimeout(() => {
      if (activeAttempt()) lost(0);
    }, 16000);
    try {
      const auth = await ticket(controller.signal);
      if (!activeAttempt()) return;
      const target = new URL('/editor-live', window.location.origin);
      target.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(target);
      socket = ws;
      async function renew() {
        if (!activeAttempt()) return;
        try {
          const value = await ticket(controller.signal);
          if (activeAttempt()) {
            send({ type: 'renew', ticket: value });
            renewTimer = window.setTimeout(renew, 24000);
          }
        } catch (e) {
          if (activeAttempt()) lost(0, e);
        }
      }
      ws.onopen = () => {
        if (!activeAttempt()) return;
        send({
          type: 'join',
          views: true,
          invites: !viewing.value,
          studio: !viewing.value && doc.studio ? true : undefined,
          create,
          code: roomCode,
          epoch,
          ticket: auth,
          credit,
        });
        renewTimer = window.setTimeout(renew, 24000);
      };
      ws.onmessage = (e) => {
        if (!activeAttempt()) return;
        try {
          receive(JSON.parse(e.data), initial, create);
        } catch {
          conflict();
        }
      };
      ws.onclose = (e) => {
        if (activeAttempt()) lost(e.code);
      };
    } catch (e) {
      if (activeAttempt()) lost(0, e);
    }
  }

  function start(create: boolean, roomCode = '', credit = true, expectedSession = '') {
    if (active.value) return;
    if (!uid.value) return warn(tr('请登录后使用实时协作。'));
    const watchOnly = !create && watchKey.test(roomCode);
    if (!watchOnly && !doc.origin.value && !create && !/^[0-9a-f]{36}$/.test(roomCode))
      return warn(tr('请粘贴完整的房间码。'));
    leave();
    status.value = 'connecting';
    if (watchOnly) {
      viewing.value = autoFollow = true;
      viewToken = roomCode.toLowerCase();
      void connect(false, viewToken);
      return;
    }
    if (!create && doc.origin.value) epoch = expectedSession;
    void connect(
      create,
      create || doc.origin.value ? '' : roomCode,
      !create && !doc.origin.value ? credit : undefined,
    );
  }
  function chat(text: string) {
    return online.value && !!text.trim() && text.length <= 500 && send({ type: 'chat', text });
  }
  function changeInvite(enabled: boolean) {
    if (!online.value || !host.value || watchCode.value === undefined || changingInvite.value)
      return;
    changingInvite.value = send({ type: 'watchInvite', enabled });
  }
  function end() {
    if (online.value && host.value && !pending.value) send({ type: 'end', rev: revision.value });
  }
  return {
    uid,
    active,
    online,
    status,
    notice,
    open,
    pending,
    messages,
    members,
    portrait,
    studio,
    replay,
    toasts: notifications.items,
    following: views.following,
    camera: views.camera,
    follow(id: string) {
      autoFollow = false;
      views.follow(id);
    },
    canFollow: views.available,
    tickFor: views.tickFor,
    coauthors,
    attribution,
    hasRoomCredits: computed(() => credits.value !== undefined),
    sessionId,
    enrolled,
    setCredit: (selected: boolean) =>
      online.value && !!code.value && send({ type: 'credit', selected }),
    presence,
    unread,
    revision,
    viewing,
    watchedChart,
    changeInvite,
    changingInvite,
    watchCode,
    host,
    code,
    self,
    start,
    leave,
    end,
    chat,
  };
}
export type Collaboration = ReturnType<typeof useCollaboration>;
