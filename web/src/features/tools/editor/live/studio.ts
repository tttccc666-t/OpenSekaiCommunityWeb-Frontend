// SPDX-License-Identifier: AGPL-3.0-only
import { ref, shallowRef, watch, type Ref } from 'vue';
import { tr } from '../../../../i18n';
import type { AgentScope, AgentIdentity, Peer } from './coordinates';
import { studioJobs, type StudioRequest, type LocalState } from './studioJobs';

type Challenge = { action: 'confirm'; challenge: string; name: string; agent: AgentIdentity };
const errors = {
  profile: '无法更新 AI 身份，请检查名称和头像。',
  expired: '配对码已使用或过期，请让 AI 重新申请。',
  full: '房间或 AI 名额已满，请稍后重试。',
  conflict: '谱面已变化，操作未执行。请先核对最新内容。',
  limit: '请求过于频繁，请稍后再试。',
};
export type StudioFrame = { type: 'studio' } & (
  | StudioRequest
  | Challenge
  | { action: 'paired' | 'profile'; id: string }
  | { action: 'error'; reason: keyof typeof errors }
);
const rights: Partial<Record<StudioRequest['job'], AgentScope>> = {
  analyze_audio: 'audio',
  analyze_live_timing: 'audio',
  predict_rating: 'rating',
  analyze_fingering: 'rating',
  prepare_publish: 'publish',
  request_publish: 'publish',
};

export function useStudio(
  state: (() => LocalState) | undefined,
  members: Ref<Peer[]>,
  host: Ref<boolean>,
  pending: Ref<boolean>,
  revision: Ref<number>,
  send: (data: unknown) => boolean,
) {
  const enabled = ref(false),
    code = ref(''),
    offer = shallowRef<Challenge>(),
    notice = ref(''),
    waiting = ref(false);
  const jobs = studioJobs();
  const active = new Map<string, AbortController>();
  function cancel(id: string) {
    active.get(id)?.abort();
    active.delete(id);
  }
  function clear() {
    enabled.value = false;
    code.value = notice.value = '';
    waiting.value = false;
    offer.value = undefined;
    for (const id of active.keys()) cancel(id);
    jobs.clear();
  }
  watch(
    members,
    (list) => {
      for (const id of active.keys()) if (!list.some((m) => m.id === id && m.agent)) cancel(id);
    },
    { flush: 'sync' },
  );
  function post(action: string, args: Record<string, unknown> = {}) {
    return (
      enabled.value && host.value && send({ type: 'studio', action, rev: revision.value, ...args })
    );
  }
  function lookup(input: string) {
    if (waiting.value) return;
    code.value = input.trim().replaceAll('-', '').toUpperCase();
    notice.value = '';
    offer.value = undefined;
    if (/^[0-9A-F]{10}$/.test(code.value)) waiting.value = post('lookup', { code: code.value });
    else notice.value = tr('请填写 AI 提供的 10 位配对码。');
  }
  function grant(scopes: AgentScope[]) {
    if (!offer.value || waiting.value || pending.value) return;
    waiting.value = post('grant', { code: code.value, challenge: offer.value.challenge, scopes });
  }
  function revoke(id: string) {
    cancel(id);
    post('revoke', { id });
  }
  function undo(peer: Peer) {
    if (!pending.value && peer.agent?.changeId)
      post('undo', { id: peer.id, changeId: peer.agent.changeId });
  }
  function profile(
    id: string,
    identity: { profile: string; label: string | null; avatar?: string | null },
  ) {
    if (!waiting.value) waiting.value = post('profile', { id, identity });
  }

  async function run(frame: StudioRequest) {
    const { from, requestId, rev, job } = frame;
    const actor = members.value.find((m) => m.id === from)?.agent;
    const right = rights[job];
    const reply = (args: Record<string, unknown>) => post('reply', { requestId, ...args });
    if (
      !state ||
      !actor ||
      (right && !actor.permissions.includes(right)) ||
      rev !== revision.value ||
      pending.value ||
      active.has(from)
    )
      return reply({
        error: 'Editor not ready or permission missing. Inspect the room and retry.',
      });
    const request = new AbortController();
    active.set(from, request);
    const local = state();
    const timer = window.setTimeout(() => request.abort(), 42000);
    const stop = watch(
      [revision, pending, () => state().chart, () => state().audio],
      () => request.abort(),
      { flush: 'sync' },
    );
    try {
      const data = await jobs.run(frame, local, request.signal);
      request.signal.throwIfAborted();
      if (active.get(from) === request) reply({ data });
    } catch {
      // Never forward exception text (file names, URLs or framework errors).
      if (active.get(from) === request)
        reply({
          error: request.signal.aborted
            ? 'Timed out or editor changed. Check the latest version.'
            : job === 'request_publish'
              ? 'The host declined or the editor is busy. Do not retry automatically.'
              : right === 'audio'
                ? 'Check local audio and beat settings.'
                : 'Check the selected notes, login and rating service in the editor.',
        });
    } finally {
      stop();
      window.clearTimeout(timer);
      if (active.get(from) === request) active.delete(from);
    }
  }
  function receive(frame: StudioFrame) {
    if (!host.value || !enabled.value) return;
    if (frame.action === 'request') {
      void run(frame);
      return;
    }
    waiting.value = false;
    offer.value = frame.action === 'confirm' ? frame : undefined;
    notice.value =
      frame.action === 'error'
        ? tr(errors[frame.reason])
        : frame.action === 'paired'
          ? tr('已连接，点击成员旁的「跟随」观看制谱。')
          : frame.action === 'profile'
            ? tr('AI 署名已更新。')
            : '';
    if (frame.action === 'paired') code.value = '';
  }
  return {
    enabled,
    code,
    offer,
    notice,
    waiting,
    lookup,
    grant,
    undo,
    revoke,
    profile,
    receive,
    clear,
  };
}
