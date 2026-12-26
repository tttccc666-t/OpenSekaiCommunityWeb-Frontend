<script setup lang="ts">
import { tr } from '../../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import type { Collaboration } from './useCollaboration';
import PeerAvatar from './PeerAvatar.vue';

const { live } = defineProps<{ live: Collaboration }>();
const { toasts, following, open } = live;
</script>

<template>
  <div
    class="room-toasts"
    :class="{ alongside: open, watching: !!following }"
    role="status"
    aria-atomic="false"
    aria-relevant="additions"
    :aria-label="tr('协作动态')"
  >
    <div
      v-for="item in toasts"
      :key="item.key"
      v-show="item.kind !== 'join' || item.peer.id !== following?.id"
      class="room-toast"
      :class="item.kind"
    >
      <PeerAvatar :peer="item.peer" :src="live.portrait(item.peer) ?? item.avatar" />
      <bdi>{{ item.peer.name }}</bdi>
      <span dir="auto">{{ item.text }}</span>
    </div>
  </div>
</template>

<style scoped>
.room-toasts {
  position: absolute;
  z-index: 21;
  top: calc(116px + env(safe-area-inset-top));
  right: max(12px, env(safe-area-inset-right));
  max-width: min(294px, calc(100% - 24px));
  display: grid;
  justify-items: end;
  gap: 6px;
  pointer-events: none;
  user-select: none;
  --accent: #79e4ce;
}
.room-toast {
  width: fit-content;
  max-width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  border: 1px solid #c4d8f531;
  background: #191e2bf5;
  color: #eef4ff;
  padding: 7px 12px 7px 8px;
  border-radius: 13px;
  font: 13px/1.4 system-ui;
  box-shadow: 0 4px 14px #07091b40;
  animation: arrive 180ms ease-out;
}
.room-toast bdi,
.room-toast span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.room-toast bdi {
  font-weight: 700;
}
.leave {
  --accent: #b5bfd1;
}
.room-toast:not(.chat) span {
  flex: none;
  color: var(--accent);
}
.room-toast.chat {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 1px 9px;
  border-inline-start-color: var(--accent);
}
.chat .peer-avatar {
  grid-row: 1 / 3;
}
.chat bdi {
  color: var(--accent);
  font-size: 12px;
}
.chat span {
  white-space: normal;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.sekai-mode .room-toasts {
  --head: calc(clamp(12px, 4.5vw, 32px) + clamp(36px, 10vw, 50px) + 43px);
  top: calc(var(--head) + env(safe-area-inset-top));
}
.sekai-mode .room-toasts.watching:not(.alongside) {
  top: calc(var(--head) + 51px + env(safe-area-inset-top));
}
@media (aspect-ratio > 11/10) {
  .sekai-mode .room-toasts:not(.alongside) {
    --head: 9px;
    right: 50%;
    transform: translateX(50%);
    justify-items: center;
    max-width: min(294px, 46%);
  }
}
.sekai-mode .room-toast {
  background: #191c41f7;
}
.room-toasts.alongside {
  top: calc(42px + env(safe-area-inset-top));
  right: calc(376px + env(safe-area-inset-right));
}
@media (max-width: 728px), (max-height: 570px) {
  .room-toast:not(:last-child) {
    display: none;
  }
  .room-toasts.watching:not(.alongside) {
    top: calc(166px + env(safe-area-inset-top));
  }
}
@media (max-width: 728px) {
  .room-toasts.alongside {
    top: max(4px, env(safe-area-inset-top));
    right: max(12px, env(safe-area-inset-right));
  }
  .alongside .room-toast {
    padding-block: 4px;
    --portrait: 22px;
  }
}
@keyframes arrive {
  from {
    opacity: 0;
    transform: translateY(-5px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .room-toast {
    animation: none;
  }
}
</style>
