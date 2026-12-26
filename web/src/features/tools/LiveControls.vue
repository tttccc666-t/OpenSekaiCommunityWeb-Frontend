<script setup lang="ts">
import { tr } from '../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, watch, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { meterGrid } from './engine/timing';
import { closestBeat } from './engine/liveBeats';
import { timecode } from './analysis';
import type { LiveTiming } from './useLiveTiming';

const props = defineProps<{ live: LiveTiming; cursor: number; playing: boolean }>();
const emit = defineEmits<{
  pause: [];
  seek: [time: number];
  loop: [range: { start: number; end: number }];
}>();
const {
  beat,
  points,
  selected,
  duration,
  trial,
  reviews,
  locks,
  message,
  precision,
  tolerance,
  hint,
  canUndo,
  canRedo,
  canRegrid,
} = props.live;
const bars = computed(() => meterGrid(trial.value.meters));
const label = computed(() => {
  const { measure, offset, beatLength } = bars.value.atTick(beat.value.tick);
  return (
    tr('第') +
    ' ' +
    (measure + 1) +
    ' ' +
    tr('小节 · 第') +
    ' ' +
    (1 + Math.floor(offset / beatLength)) +
    ' ' +
    tr('拍')
  );
});
const bpm = computed(() => {
  const end = Math.min(points.value.length - 1, selected.value + 1);
  const a = points.value[end - 1],
    b = points.value[end];
  return (((b.tick - a.tick) * 60) / (480 * (b.time - a.time))).toFixed(2);
});
const count = computed(
  () => points.value.filter((p) => !p.boundary && p.time >= 0 && p.time <= duration.value).length,
);
const looping = ref(false);
watch(
  () => props.playing,
  (on) => {
    if (!on) looping.value = false;
  },
);
function act(fn: () => void) {
  emit('pause');
  fn();
  if (beat.value) emit('seek', beat.value.time);
}
function shift(ms: number) {
  act(() => props.live.move(selected.value, beat.value.time + ms / 1000));
}
function navigate(time: number) {
  selected.value = closestBeat(points.value, time, duration.value);
  emit('seek', time);
}
function loop() {
  if (looping.value && props.playing) {
    emit('pause');
    return;
  }
  const t = beat.value.time;
  looping.value = true;
  emit('loop', { start: Math.max(0, t - 1.5), end: Math.min(duration.value, t + 2) });
}
const qualities = {
  get beat() {
    return tr('逐拍');
  },
  get pair() {
    return tr('两拍');
  },
  get bar() {
    return tr('整小节');
  },
  get adaptive() {
    return tr('智能精简');
  },
} as const;
</script>
<template>
  <section class="live-panel" :aria-label="tr('实录曲校准')">
    <div v-if="beat" class="live-overview">
      <span
        ><strong>{{ count }}</strong> {{ tr('拍 ·') }} {{ trial.bpms.length }}
        {{ tr('段 BPM') }}</span
      >
      <button
        v-if="reviews"
        class="review-link"
        @click="act(() => live.jump(1, true))"
        :title="tr('定位下一条待复核拍线')"
      >
        <AppIcon name="flag" :size="15" />{{ tr('待复核') }} {{ reviews
        }}<AppIcon name="right" :size="14" />
      </button>
      <button class="undo" :disabled="!canUndo" @click="act(() => live.restore())">
        <AppIcon name="history" :size="16" />{{ tr('撤销') }}
      </button>
      <button :disabled="!canRedo" @click="act(() => live.restore(true))">{{ tr('重做') }}</button>
    </div>
    <label v-if="beat" class="scrub">
      <span>{{ tr('全曲定位') }}</span>
      <input
        type="range"
        min="0"
        :max="duration"
        :value="cursor"
        step="0.001"
        :aria-label="tr('全曲定位')"
        :aria-valuetext="timecode(cursor, true)"
        @input="navigate(($event.target as HTMLInputElement).valueAsNumber)"
      />
      <time>{{ timecode(duration) }}</time>
    </label>

    <div v-if="beat" class="live-selection">
      <div class="beat-nav">
        <button :aria-label="tr('上一拍')" @click="act(() => live.jump(-1))">
          <AppIcon name="rewind" :size="16" />
        </button>
        <button class="beat-readout" :title="tr('定位到选中拍线')" @click="act(() => {})">
          <b>{{ label }}</b>
          <span>{{ timecode(beat.time, true) }} · {{ bpm }} BPM</span>
        </button>
        <button :aria-label="tr('下一拍')" @click="act(() => live.jump(1))">
          <AppIcon name="forward" :size="16" />
        </button>
      </div>
      <div class="beat-fine">
        <button :aria-label="tr('提前 1 毫秒')" @click="shift(-1)">−1 ms</button>
        <button :aria-label="tr('推迟 1 毫秒')" @click="shift(1)">+1 ms</button>
        <button :aria-pressed="!!beat.locked" @click="beat.locked ? live.unlock() : shift(0)">
          <AppIcon name="lock" :size="15" />{{ beat.locked ? tr('解锁') : tr('锁定') }}
        </button>
        <button class="beat-loop" :aria-pressed="looping && playing" @click="loop">
          <AppIcon :name="looping && playing ? 'pause' : 'play'" :size="15" />{{
            looping && playing ? tr('停止循环') : tr('循环试听')
          }}
        </button>
      </div>
    </div>
    <p class="guide">
      {{ tr('左右拖动拍线校准并锁定，黄色菱形建议复核。')
      }}<template v-if="locks">{{ tr('已锁定') }} {{ locks }} {{ tr('拍。') }}</template>
    </p>
    <p v-if="message" role="status">{{ message }}</p>
    <p v-if="trial.bpms.length > 1295">
      {{ tr('变速段较多。若 SUS 导出超限，请尝试「智能精简」。') }}
    </p>
    <details>
      <summary>{{ tr('识别与校准选项 ·') }} {{ qualities[precision] }}</summary>
      <div class="options">
        <div class="choice">
          <span>{{ tr('变速精度') }}</span>
          <button
            v-for="(name, key) in qualities"
            :key
            :aria-pressed="precision === key"
            @click="
              emit('pause');
              precision = key;
            "
          >
            {{ name }}
          </button>
        </div>
        <label v-if="precision === 'adaptive'" class="choice"
          >{{ tr('允许误差') }} {{ tolerance }} ms
          <input type="range" v-model.number="tolerance" min="1" max="30" @input="emit('pause')" />
        </label>
        <p v-if="precision !== 'beat'">
          {{ tr('拍线显示识别位置，试听和导出会按所选精度合并变速段，已锁定的拍线不变。') }}
        </p>

        <div class="choice">
          <label
            >{{ tr('参考 BPM') }}
            <input
              v-model="hint"
              :disabled="!!locks"
              type="number"
              min="20"
              max="1000"
              :placeholder="tr('自动')"
              step="any"
          /></label>
          <button @click="act(() => live.detect(cursor, 'free'))">
            {{ locks ? tr('重估未锁定拍') : tr('自动逐拍识别') }}
          </button>
          <button v-if="locks" @click="live.unlock(true)">{{ tr('全部解锁') }}</button>
          <button v-else @click="act(() => live.detect(cursor, 'grid'))">
            {{ tr('沿用原网格') }}
          </button>
        </div>
        <div v-if="canRegrid" class="choice">
          <button @click="act(() => live.regrid('insert', cursor))">{{ tr('播放头补拍') }}</button>
          <button @click="act(() => live.regrid('remove', cursor))">{{ tr('删除选中拍') }}</button>
          <button :disabled="!selected" @click="act(() => live.regrid('first', cursor))">
            {{ tr('从选中拍开始') }}
          </button>
        </div>
      </div>
    </details>
  </section>
</template>
<style scoped>
.live-panel {
  --accent: var(--color-primary);
  --wash: color-mix(in srgb, currentColor 7%, transparent);
  --edge: color-mix(in srgb, currentColor 13%, transparent);
  margin-top: 14px;
  border-radius: 18px;
  padding: 12px 16px;
  background: color-mix(in srgb, var(--accent) 5%, transparent);
  color: var(--color-base-content);
  font-size: 14px;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
  container-type: inline-size;
}
.live-panel
  :is(.live-overview, .scrub, .live-selection, .beat-nav, .beat-fine, .choice, .choice label) {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.live-panel .live-overview {
  gap: 4px 10px;
}
.live-overview strong {
  font-size: 17px;
}
.live-panel .undo {
  margin-left: auto;
}
.live-panel button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 32px;
  min-height: 34px;
  padding: 4px 10px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  background: var(--wash);
  color: inherit;
  border: none;
  border-radius: 10px;
  cursor: pointer;
  white-space: nowrap;
}
.live-panel button[disabled] {
  opacity: 0.43;
  cursor: auto;
}
.live-panel button:hover:not(:disabled),
.live-panel button[aria-pressed='true'] {
  background: color-mix(in srgb, var(--accent) 19%, transparent);
  color: var(--accent);
}
.live-panel .review-link {
  background: color-mix(in srgb, #f0a318 19%, transparent);
}
.live-panel .scrub {
  flex-wrap: nowrap;
  gap: 12px;
  margin: 5px 0 8px;
  font-size: 12px;
}
.live-panel .scrub time,
.live-panel .scrub span {
  flex: none;
}
.live-panel input[type='range'],
.pulse-editor .live-panel input[type='range'] {
  flex: 1;
  appearance: auto;
  min-width: 48px;
  min-height: 24px;
  height: 24px;
  border: 0;
  padding: 0;
  cursor: pointer;
  accent-color: var(--accent);
  background: none;
}
.live-panel .live-selection {
  justify-content: space-between;
  gap: 10px;
}
.beat-nav {
  flex: 1;
}
.beat-nav button:not(.beat-readout) {
  min-height: 42px;
}
.live-panel .beat-readout {
  flex: 1;
  flex-direction: column;
  gap: 0;
  line-height: 1.5;
  background: none;
}
.beat-readout b {
  font-size: 15px;
}
.beat-readout span {
  font-weight: 500;
  font-size: 12px;
  opacity: 0.85;
}
.live-panel .beat-loop {
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 12%, transparent);
}
.live-panel p {
  margin: 8px 0 0;
  opacity: 0.86;
  font-size: 13px;
}
.live-panel details {
  border-top: 1px solid var(--edge);
  margin-top: 10px;
  padding-top: 8px;
}
.live-panel summary {
  font-size: 13px;
  cursor: pointer;
  font-weight: 600;
  line-height: 24px;
  color: var(--accent);
}
.live-panel .choice {
  margin: 8px 0;
}
.live-panel .choice span {
  margin-right: 6px;
}
.live-panel .choice input[type='number'],
.pulse-editor .live-panel .choice input[type='number'] {
  font-size: 16px;
  width: 6rem;
  min-height: 36px;
  padding: 4px 8px;
  color: inherit;
  background: var(--wash);
  border-radius: 8px;
}
.pulse-editor .live-panel {
  margin-top: 0;
  border-radius: 8px;
  background: #1d232d;
}
.pulse-editor .live-panel button {
  border-radius: 6px;
}
@container (max-width:615px) {
  .live-panel .beat-nav,
  .live-panel .beat-fine {
    flex-basis: 100%;
    justify-content: space-between;
  }
  .beat-fine button {
    flex: 1;
    min-height: 38px;
    padding: 4px;
  }
}
@container (max-width:380px) {
  .live-panel .live-overview {
    gap: 4px;
    font-size: 12px;
  }
  .live-panel .live-overview button {
    padding-inline: 5px;
    font-size: 12px;
  }
  .live-panel .undo svg {
    display: none;
  }
  .live-panel .live-overview .review-link svg:first-child {
    display: none;
  }
  .live-panel .beat-fine button {
    font-size: 12px;
  }
  .live-panel .choice span {
    width: 100%;
  }
  .live-panel .choice button {
    padding-inline: 7px;
  }
}
@container (max-width:292px) {
  .live-panel .beat-fine button {
    flex-basis: 46%;
  }
  .live-panel .live-overview span {
    width: 100%;
  }
}
@media (max-width: 600px) {
  .live-panel {
    padding: 10px;
  }
}
</style>
