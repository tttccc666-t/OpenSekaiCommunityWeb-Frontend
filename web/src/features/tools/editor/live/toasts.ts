import { tr } from '../../../../i18n';
// SPDX-License-Identifier: AGPL-3.0-only
import { shallowRef } from 'vue';
import type { Peer } from './coordinates';

export type RoomToast = {
  key: number;
  peer: Peer;
  kind: 'join' | 'leave' | 'chat';
  text: string;
  avatar?: string | null;
};

export function useRoomToasts(portrait: (peer: Peer) => string | null | undefined) {
  const items = shallowRef<RoomToast[]>([]);
  const timers = new Map<number, number>();
  let sequence = 0;
  function remove(key: number) {
    window.clearTimeout(timers.get(key));
    timers.delete(key);
    items.value = items.value.filter((item) => item.key !== key);
  }
  function show(peer: Peer, kind: RoomToast['kind'], text: string) {
    // A burst should never cover the timeline or queue stale messages.
    if (items.value.length >= 2) remove(items.value[0].key);
    const key = ++sequence;
    items.value = [...items.value, { key, peer, kind, text, avatar: portrait(peer) }];
    timers.set(
      key,
      window.setTimeout(() => remove(key), kind === 'chat' ? 4400 : 2700),
    );
  }
  function roster(before: Peer[], after: Peer[], self?: number) {
    // First snapshot (including reconnects) is not a burst of joins.
    if (!before.length) return;
    const byAccount = (list: Peer[]) => new Map(list.map((p) => [p.uid, p]));
    const old = byAccount(before),
      current = byAccount(after);
    for (const [id, p] of old)
      if (id !== self && !current.has(id)) show(p, 'leave', tr('离开了房间'));
    for (const [id, p] of current)
      if (id !== self && !old.has(id))
        show(p, 'join', p.agent ? tr('加入了协作，点头像可跟随制谱') : tr('加入了房间'));
  }
  function clear(onlyChat = false) {
    for (const t of items.value) if (!onlyChat || t.kind === 'chat') remove(t.key);
  }
  return { items, show, roster, clear };
}
