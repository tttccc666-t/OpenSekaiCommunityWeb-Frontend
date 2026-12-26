<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { tr } from '../../../../i18n';
import type { Collaboration } from './useCollaboration';
import PeerAvatar from './PeerAvatar.vue';
const props = defineProps<{ live: Collaboration }>();
const { frame, paused, speed, toggle, skip } = props.live.replay;
function watchWriter() {
  if (frame.value) props.live.follow(frame.value.peer.id);
}
</script>
<template>
  <div v-if="frame" class="replay-strip" @pointerdown.stop @keydown.stop>
    <button
      :title="tr('跟随') + ' ' + frame.peer.name"
      :aria-label="tr('跟随') + ' ' + frame.peer.name"
      @click="watchWriter"
    >
      <PeerAvatar :peer="frame.peer" />{{ frame.current }} / {{ frame.total }}
    </button>
    <button :aria-label="tr('演示速度')" @click="speed = speed >= 4 ? 1 : speed * 2">
      {{ speed }}×
    </button>
    <button @click="toggle">{{ paused ? tr('继续') : tr('暂停') }}</button>
    <button @click="skip">{{ tr('跳过') }}</button>
  </div>
</template>
<style scoped>
.replay-strip {
  --portrait: 21px;
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  z-index: 2;
  background: #141824f2;
  border: 1px solid #9084fa9c;
  border-radius: 20px;
  box-shadow: 0 4px 14px #0004;
  display: flex;
  max-width: calc(100% - 8px);
  width: max-content;
  align-items: center;
  padding: 2px;
}
.pulse-editor .replay-strip button {
  display: flex;
  gap: 5px;
  align-items: center;
  color: #dedafe;
  min-width: 0;
  min-height: 32px;
  padding: 3px 7px;
  font: 600 12px/1.3 system-ui;
  font-variant-numeric: tabular-nums;
  border-radius: 18px;
  white-space: nowrap;
}
.pulse-editor .replay-strip button:first-child {
  color: #a1ebee;
}
@media (pointer: coarse) {
  .pulse-editor .replay-strip button {
    min-height: 38px;
  }
}
</style>
