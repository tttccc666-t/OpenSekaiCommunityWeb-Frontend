<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed } from 'vue';
import type { PreviewFrame } from './previewScore';
import Icon from './EditorIcon.vue';
const props = defineProps<{
  playing: boolean;
  focus: boolean;
  playback: string;
  tick: number;
  last: number;
  frame: PreviewFrame;
  offset: number;
}>();
const emit = defineEmits<{
  nudge: [direction: number, grid: boolean];
  stop: [];
  play: [];
  focusMode: [];
  rate: [delta: number];
  settings: [];
}>();
const time = computed(() => {
  const v = props.frame.songTime;
  return [v / 60, v % 60, (v * 100) % 100]
    .map((n) => Math.floor(n).toString().padStart(2, '0'))
    .join(':');
});
const interval = (n: number) => Number(n.toFixed(3));
</script>
<template>
  <div
    class="preview-transport"
    role="group"
    :aria-label="tr('预览逐帧工具栏')"
    :style="{ '--offset': offset + 'px' }"
    :title="frame.label + ' · ' + frame.played + ' / ' + frame.total + ' ' + tr('键')"
  >
    <button
      :disabled="tick >= last + 480"
      :title="tr('下一吸附格')"
      :aria-label="tr('下一吸附格')"
      @click="emit('nudge', 1, true)"
    >
      <Icon name="gridUp" />
    </button>
    <button
      :disabled="tick >= last + 480"
      :title="tr('前进 1 tick')"
      :aria-label="tr('前进 1 tick')"
      @click="emit('nudge', 1, false)"
    >
      <Icon name="tickUp" />
    </button>
    <button :title="tr('停止并回到开头')" :aria-label="tr('停止并回到开头')" @click="emit('stop')">
      <Icon name="stop" />
    </button>
    <button
      :title="playing ? tr('暂停') : tr('播放')"
      :aria-label="playing ? tr('预览暂停') : tr('预览播放')"
      @click="emit('play')"
    >
      <Icon :name="playing ? 'pause' : 'play'" />
    </button>
    <button
      :disabled="tick <= 0"
      :title="tr('后退 1 tick')"
      :aria-label="tr('后退 1 tick')"
      @click="emit('nudge', -1, false)"
    >
      <Icon name="tickDown" />
    </button>
    <button
      :disabled="tick <= 0"
      :title="tr('上一吸附格')"
      :aria-label="tr('上一吸附格')"
      @click="emit('nudge', -1, true)"
    >
      <Icon name="gridDown" />
    </button>
    <button
      class="expand"
      :title="focus ? tr('退出专注预览 (Esc)') : tr('专注预览 (F5)')"
      :aria-label="focus ? tr('退出专注预览') : tr('全屏预览')"
      @click="emit('focusMode')"
    >
      <Icon :name="focus ? 'collapse' : 'expand'" />
    </button>
    <hr />
    <button
      :aria-label="tr('降低播放速度')"
      :disabled="Number(playback) <= 0.25"
      @click="emit('rate', -0.25)"
    >
      <Icon name="minus" />
    </button>
    <span>{{ Number(playback) * 100 }}%</span>
    <button
      :aria-label="tr('提高播放速度')"
      :disabled="Number(playback) >= 1"
      @click="emit('rate', 0.25)"
    >
      <Icon name="plus" />
    </button>
    <hr />
    <div class="clock">
      <span>{{ time }}</span>
      <span style="color: #e68a47">{{ frame.scaledTime.toFixed(2) }}s</span>
      <span style="color: #d9b50d">{{ frame.meter }}</span>
      <span style="color: #85de59">{{ interval(frame.bpm) }} BPM</span>
      <span style="color: #d64029">{{ interval(frame.hiSpeed) }}x</span>
      <span style="color: #57c7db">SE {{ interval(frame.volume) }}</span>
    </div>
    <button v-if="focus" :aria-label="tr('全屏预览设置')" @click="emit('settings')">
      <Icon name="sliders" />
    </button>
  </div>
</template>

<style scoped>
.preview-transport {
  position: absolute;
  top: calc(20px + var(--offset));
  right: 6px;
  border-radius: 5px;
  background: rgba(17, 17, 22, 0.25);
  transition: background-color 1.5s cubic-bezier(0.215, 0.61, 0.355, 1);
  width: 88px;
  padding: 6px 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  max-height: calc(100% - var(--offset) - 25px);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  user-select: none;
  font:
    13px/1.38 'Segoe UI',
    sans-serif;
  color: #fff;
  cursor: auto;
  font-variant-numeric: tabular-nums;
}
.preview-transport:hover,
.preview-transport:focus-within {
  background: #17181cf5;
  transition-duration: 80ms;
}
.preview-transport button {
  width: 32px;
  height: 30px;
  flex-shrink: 0;
  min-height: 0;
  padding: 4px;
}
.preview-transport svg {
  width: 16px;
  height: 16px;
}
.preview-transport hr {
  margin: 4px 2px;
  width: 90%;
  border: 0;
  border-top: 1px solid #9296ad58;
}
.clock {
  display: grid;
  justify-items: center;
}
.clock span {
  white-space: nowrap;
  text-shadow: 0 1px 2px #101018;
}
@container (max-width:800px) {
  .preview-transport {
    right: 3px;
    top: calc(var(--offset) + 6px);
    width: 69px;
    font-size: 11px;
  }
}
@container (max-width:500px) or (max-height:450px) {
  .preview-transport {
    flex-direction: row;
    top: auto;
    bottom: 4px;
    right: 0;
    left: 0;
    margin: auto;
    width: max-content;
    max-width: 99%;
    padding: 2px;
    flex-wrap: nowrap;
    overflow-x: auto;
    justify-content: safe center;
    background: #17181c99;
  }
  .preview-transport button {
    width: clamp(25px, 8cqw, 34px);
  }
  .preview-transport hr,
  .clock {
    display: none;
  }
}
@container (max-width: 500px) and (max-aspect-ratio: 3/5) {
  .preview-transport {
    padding-top: 24px;
    bottom: 6px;
  }
  .preview-transport .clock {
    display: flex;
    position: absolute;
    top: 3px;
    inset-inline: 3px;
    justify-content: space-evenly;
    gap: 1px;
    font-size: clamp(10px, 3cqw, 12px);
    pointer-events: none;
  }
  .clock span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
