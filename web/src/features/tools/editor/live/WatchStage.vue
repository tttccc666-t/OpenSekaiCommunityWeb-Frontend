<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { ref } from 'vue';
import { tr } from '../../../../i18n';
import type { EditorChart } from '../model';
import type { SkinId } from '../noteSkins';
import type { Collaboration } from './useCollaboration';
import RollCanvas from '../RollCanvas.vue';
import Icon from '../EditorIcon.vue';
import LiveToggle from './LiveToggle.vue';
import FollowStrip from './FollowStrip.vue';
import ReplayStrip from './ReplayStrip.vue';

const props = defineProps<{
  live: Collaboration;
  chart: EditorChart;
  tick: number;
  skin: SkinId;
  guideAlpha: number;
  snap: number;
  zoom: number;
  sekai: boolean;
}>();
defineEmits<{ seek: [number]; error: [string] }>();
const { camera, following, online } = props.live;
const scale = ref(props.zoom);
</script>
<template>
  <section class="watch-stage" :aria-label="tr('仅观看')">
    <header>
      <b><Icon name="observe" />{{ tr('仅观看') }}</b>
      <span>{{ chart.metadata.title || tr('未命名') }}</span>
      <LiveToggle :live />
      <button @click="live.leave()">{{ tr('退出观看') }}</button>
    </header>
    <RollCanvas
      :chart
      :skin
      :guide-alpha
      :snap
      :zoom="scale"
      :tick
      :camera
      :sekai
      locked
      spectator
      tool="select"
      :selected="[]"
      :width="1"
      :playing="false"
      :play-time="0"
      :effects="false"
      :simple-effects="true"
      :presence="online ? live.presence : undefined"
      :reveal="live.replay.frame.value"
      @seek="$emit('seek', $event)"
      @zoom="scale = $event"
      @error="$emit('error', $event)"
    >
      <ReplayStrip :live />
      <FollowStrip
        v-if="following"
        viewing
        :peer="following"
        :src="live.portrait(following)"
        @stop="live.follow('')"
        @locate="$emit('seek', tick)"
      />
    </RollCanvas>
  </section>
</template>
<style scoped>
.watch-stage {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  grid-template-columns: minmax(0, 1fr);
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
    env(safe-area-inset-left);
  background: #191b20;
}
.watch-stage header,
.watch-stage b {
  display: flex;
  align-items: center;
  gap: 8px;
}
.watch-stage header {
  padding: 6px 12px;
  background: var(--panel);
  border-bottom: 1px solid var(--edge);
  font-size: 14px;
}
.watch-stage b {
  color: var(--focus);
  flex: none;
}
.watch-stage span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}
.watch-stage > .pulse-roll {
  grid-area: 2/1;
}
.watch-stage button {
  min-height: 36px;
}
@media (max-width: 500px) {
  .watch-stage header {
    padding: 4px 6px;
    gap: 5px;
    font-size: 13px;
  }
  .watch-stage b {
    gap: 4px;
  }
  .watch-stage button {
    min-height: 40px;
  }
}
</style>
