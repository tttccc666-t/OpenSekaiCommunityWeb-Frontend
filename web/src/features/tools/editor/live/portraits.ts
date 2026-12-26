// SPDX-License-Identifier: AGPL-3.0-only
import { computed, shallowRef, watch, type ShallowRef } from 'vue';
import { postJson } from '../../../../lib/http';
import { isAvatarUrl } from '../../../account/contract';
import { useAccount } from '../../../account/useAccount';
import type { Peer } from './coordinates';

type Pictures = { viewerId: number; items: { id: number; avatarUrl: string | null }[] };

export function usePortraits(members: ShallowRef<Peer[]>, roster: ShallowRef<string>) {
  const account = useAccount();
  const user = computed(() => account.session.value?.user);
  const avatars = shallowRef(new Map<number, string | null>());

  watch([members, roster, () => user.value?.id], ([list, proof, viewer], _, cleanup) => {
    const ids = new Set(list.filter((p) => !p.agent).map((p) => p.uid));
    const known = new Map([...avatars.value].filter(([id]) => ids.has(id)));
    avatars.value = known;
    if (!proof || !viewer || ![...ids].some((id) => id !== viewer && !known.has(id))) return;

    // Batch a join burst. Missing artwork must never block editing or chat.
    const request = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await postJson<Pictures>(
          '/web-api/chart-workspace.php',
          { action: 'live-avatars', csrf: account.session.value?.csrf, roster: proof },
          'chart-workspace',
          request.signal,
        );
        if (request.signal.aborted || response.viewerId !== viewer) return;
        const next = new Map(known);
        for (const { id, avatarUrl } of response.items)
          if (ids.has(id) && isAvatarUrl(avatarUrl)) next.set(id, avatarUrl);
        avatars.value = next;
      } catch {
        // Use a local monogram on failure, including older PHP deployments.
      }
    }, 90);
    cleanup(() => {
      window.clearTimeout(timer);
      request.abort();
    });
  });

  return (peer: Peer) =>
    peer.uid === user.value?.id ? user.value.avatarUrl : avatars.value.get(peer.uid);
}
