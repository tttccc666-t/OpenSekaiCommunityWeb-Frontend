<script setup lang="ts">
import { tr } from '../../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import Icon from '../EditorIcon.vue';
import PeerAvatar from './PeerAvatar.vue';
import { computed } from 'vue';
import type { Collaboration } from './useCollaboration';
const props = defineProps<{ live: Collaboration; compact?: boolean }>();
const { active, online, unread, open, pending, members, self, following } = props.live;
const portraits = computed(() => {
  const peers = [...members.value];
  const rank = (id: string) => (id === following.value?.id ? -1 : id === self.value ? 1 : 0);
  return peers.sort((a, b) => rank(a.id) - rank(b.id)).slice(0, props.compact ? 2 : 3);
});
</script>

<template>
  <button
    class="collab-toggle"
    :class="{ 'sk-white': compact && !active, 'sk-mint': compact && active }"
    :aria-expanded="open"
    :aria-label="tr('实时协作')"
    :title="
      active
        ? online
          ? tr('在线协作 ·') + ' ' + members.length + ' ' + tr('人')
          : tr('协作连接中')
        : tr('实时协作与聊天')
    "
    @click="open = !open"
  >
    <span v-if="online && portraits.length" class="faces" :class="{ compact }">
      <PeerAvatar v-for="peer in portraits" :key="peer.id" :peer :src="live.portrait(peer)" />
    </span>
    <Icon v-else name="collaborate" />
    <span v-if="!compact" class="caption">{{
      online ? members.length + ' ' + tr('人') : tr('协作')
    }}</span>
    <b v-if="unread" :aria-label="unread + ' ' + tr('条未读消息')">{{
      unread > 99 ? '99+' : unread
    }}</b>
    <i
      v-else-if="active"
      :class="{ ready: online && !pending }"
      :aria-label="online && !pending ? tr('已同步') : tr('同步中')"
    ></i>
  </button>
</template>

<style scoped>
.pulse-editor .collab-toggle {
  position: relative;
  flex: none;
  overflow: visible;
}
.pulse-editor.sekai-mode .sk-ui :is(.sk-head, .sk-quick) .collab-toggle {
  width: var(--button);
  padding: 0;
  overflow: visible;
}
.faces {
  display: inline-flex;
  align-items: center;
  --portrait: 23px;
}
.faces.compact {
  --portrait: clamp(19px, calc(var(--button) * 0.56), 28px);
}
.faces .peer-avatar + .peer-avatar {
  margin-left: calc(var(--portrait) * -0.37);
}
.collab-toggle :is(i, b) {
  position: absolute;
  border-radius: 12px;
  top: 2px;
  right: 1px;
}
.collab-toggle i {
  height: 9px;
  width: 9px;
  background: #ffb855;
  border: 1.5px solid #252540;
}
.collab-toggle i.ready {
  background: #4ff8cf;
}
.collab-toggle b {
  top: -2px;
  right: -4px;
  color: white;
  background: #d52e61;
  padding: 1px 4px;
  font: 700 10px/13px system-ui;
}
@media (max-width: 760px) {
  .collab-toggle .caption {
    display: none;
  }
}
</style>
