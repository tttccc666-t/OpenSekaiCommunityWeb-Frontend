<script setup lang="ts">
import { tr } from '../../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import Icon from '../EditorIcon.vue';
import PeerAvatar from './PeerAvatar.vue';
import { peerColor, type Peer } from './coordinates';
defineProps<{ peer: Peer; src?: string | null; viewing?: boolean }>();
defineEmits<{ stop: []; locate: [] }>();
</script>

<template>
  <div
    class="follow-strip"
    :style="{ '--tone': peerColor(peer.id) }"
    @keydown.stop.esc.prevent="$emit('stop')"
  >
    <PeerAvatar :peer :src />
    <span role="status" :title="peer.name">{{ tr('跟随') }} {{ peer.name }}</span>
    <button :title="viewing ? tr('在此浏览') : tr('在这个拍点继续编辑')" @click="$emit('locate')">
      <Icon name="locate" />{{ viewing ? tr('在此浏览') : tr('在此编辑') }}
    </button>
    <button :aria-label="tr('回到自己')" :title="tr('回到自己的视角 (Esc)')" @click="$emit('stop')">
      <Icon name="close" />
    </button>
  </div>
</template>

<style scoped>
.follow-strip {
  --portrait: 21px;
  position: absolute;
  z-index: 1;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 5px;
  width: max-content;
  max-width: calc(100% - 12px);
  padding: 2px 3px 2px 7px;
  background: #141824f5;
  box-shadow: 0 3px 12px #0004;
  border: 1px solid color-mix(in srgb, var(--tone) 58%, transparent);
  border-radius: 22px;
  font: 600 12px/1.35 system-ui;
  color: #f4f6ff;
}
.follow-strip [role='status'] {
  max-width: 15ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pulse-editor .follow-strip button {
  flex: none;
  color: var(--tone);
  border-radius: 18px;
  padding: 4px 7px;
  gap: 4px;
  min-width: 30px;
  font-size: 12px;
}
.follow-strip button svg {
  width: 15px;
  height: 15px;
}
.pulse-editor .follow-strip button:last-child {
  color: #edf3ff;
}
@media (pointer: coarse) {
  .pulse-editor .follow-strip button {
    min-width: 36px;
    min-height: 36px;
  }
}
</style>
