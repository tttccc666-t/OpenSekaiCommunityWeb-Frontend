<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { onMounted, ref } from 'vue';
import Icon from './EditorIcon.vue';
import Stepper from './Stepper.vue';
import { spriteURL, type SkinId } from './noteSkins';

defineProps<{ hasHands: boolean }>();
const showHands = defineModel<boolean>('showHands', { required: true });
const skin = defineModel<SkinId>('skin', { required: true });
const speed = defineModel<number>('speed', { required: true });
const laneOpacity = defineModel<number>('laneOpacity', { required: true });
const laneCover = defineModel<number>('laneCover', { required: true });
const showCombo = defineModel<boolean>('showCombo', { required: true });
const showPerfect = defineModel<boolean>('showPerfect', { required: true });
const controls = defineModel<boolean>('controls', { required: true });
const mirror = defineModel<boolean>('mirror', { required: true });
const simultaneous = defineModel<boolean>('simultaneous', { required: true });
const simpleEffects = defineModel<boolean>('simpleEffects', { required: true });
const rewindOnPause = defineModel<boolean>('rewindOnPause', { required: true });
const effects = defineModel<boolean>('effects', { required: true });
defineEmits<{ close: [] }>();
const showScore = defineModel<boolean>('showScore', { required: true });
const showLife = defineModel<boolean>('showLife', { required: true });
const holdAnimation = defineModel<boolean>('holdAnimation', { required: true });
const flickAnimation = defineModel<boolean>('flickAnimation', { required: true });
const brightness = defineModel<number>('brightness', { required: true });
const holdAlpha = defineModel<number>('holdAlpha', { required: true });
const guideAlpha = defineModel<number>('guideAlpha', { required: true });
const designs = [
  {
    id: 'custom01',
    get label() {
      return tr('经典');
    },
  },
  {
    id: 'custom02',
    get label() {
      return tr('圆弧');
    },
  },
] as const;
const panel = ref<HTMLElement>();
onMounted(() => panel.value?.focus({ preventScroll: true }));
</script>
<template>
  <section
    ref="panel"
    class="preview-settings pulse-options"
    :aria-label="tr('按键与预览设置')"
    tabindex="-1"
  >
    <header>
      <strong>{{ tr('按键与预览') }}</strong>
      <button :aria-label="tr('关闭预览设置')" @click="$emit('close')">
        <Icon name="close" />
      </button>
    </header>
    <div class="skin-pair" role="group" :aria-label="tr('按键贴图')">
      <button
        v-for="choice in designs"
        :key="choice.id"
        :aria-pressed="skin === choice.id"
        :aria-label="choice.label + tr('按键')"
        @click="skin = choice.id"
      >
        <span aria-hidden="true">
          <img v-for="n in ['2', '1', '3', '0']" :key="n" :src="spriteURL(choice.id, n)" alt="" />
        </span>
        {{ choice.label }}<Icon v-if="skin === choice.id" name="check" />
      </button>
    </div>
    <Stepper v-model="speed" :label="tr('下落速度')" :min="1" :max="12" :step="0.5" />
    <label v-if="hasHands">{{ tr('双色手序') }}<input v-model="showHands" type="checkbox" /></label>
    <label
      >{{ tr('轨道不透明度') }}
      <input
        v-model.number="laneOpacity"
        type="range"
        min="0"
        max="100"
        :aria-label="tr('轨道不透明度')"
      />
      <output>{{ laneOpacity }}%</output>
    </label>
    <label
      >{{ tr('上方遮挡')
      }}<input
        v-model.number="laneCover"
        type="range"
        min="0"
        max="80"
        :aria-label="tr('上方遮挡')"
      /><output>{{ laneCover }}%</output></label
    >
    <label
      >{{ tr('背景亮度')
      }}<input
        v-model.number="brightness"
        type="range"
        min="0"
        max="100"
        :aria-label="tr('背景亮度')"
      /><output>{{ brightness }}%</output></label
    >
    <label
      >{{ tr('长按不透明度')
      }}<input
        v-model.number="holdAlpha"
        type="range"
        min="0"
        max="100"
        :aria-label="tr('长按不透明度')"
      /><output>{{ holdAlpha }}%</output></label
    >
    <label
      >{{ tr('引导线不透明度')
      }}<input
        v-model.number="guideAlpha"
        type="range"
        min="0"
        max="100"
        :aria-label="tr('引导线不透明度')"
      /><output>{{ guideAlpha }}%</output></label
    >
    <label>{{ tr('分数与评级') }}<input v-model="showScore" type="checkbox" /></label
    ><label>{{ tr('生命条') }}<input v-model="showLife" type="checkbox" /></label>
    <label>{{ tr('同押连接线') }}<input v-model="simultaneous" type="checkbox" /></label>
    <label>{{ tr('连击数') }}<input v-model="showCombo" type="checkbox" /></label>
    <label>{{ tr('判定文字') }}<input v-model="showPerfect" type="checkbox" /></label>
    <label>{{ tr('滑键箭头动画') }}<input v-model="flickAnimation" type="checkbox" /></label
    ><label>{{ tr('长按动画') }}<input v-model="holdAnimation" type="checkbox" /></label
    ><label>{{ tr('击键特效') }}<input v-model="effects" type="checkbox" /></label>
    <label v-if="effects"
      >{{ tr('精简击键特效') }}<input v-model="simpleEffects" type="checkbox"
    /></label>
    <label>{{ tr('暂停后回到播放起点') }}<input v-model="rewindOnPause" type="checkbox" /></label>
    <label>{{ tr('镜像预览') }}<input v-model="mirror" type="checkbox" /></label>
    <label>{{ tr('预览工具栏') }}<input v-model="controls" type="checkbox" /></label>
  </section>
</template>

<style scoped>
.preview-settings {
  position: absolute;
  z-index: 5;
  inset: 36px 4px auto auto;
  width: min(305px, calc(100% - 8px));
  max-height: calc(100% - 40px);
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--panel);
  border: 1px solid var(--edge);
  box-shadow: 0 9px 27px #0009;
  border-radius: 6px;
  padding: 6px 13px 12px;
  font-size: 13px;
  outline: none;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
header button {
  margin-inline-end: -6px;
}
.skin-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
  margin-bottom: 6px;
}
.skin-pair button {
  position: relative;
  flex-direction: column;
  background: #15161b;
  border: 1px solid var(--edge);
  gap: 1px;
  padding: 6px 0;
}
.skin-pair button[aria-pressed='true'] {
  border-color: #63b6fa;
}
.skin-pair span {
  display: flex;
  align-items: center;
  width: 100%;
  padding-inline: 6px;
}
.skin-pair img {
  width: 25%;
  height: auto;
}
.skin-pair svg {
  position: absolute;
  right: 7px;
  bottom: 8px;
  width: 14px;
  height: 14px;
}
label {
  gap: 8px;
  min-height: 30px;
}
.preview-settings input[type='range'] {
  flex: 1;
  width: 0;
  padding: 0;
  accent-color: var(--focus);
}
.preview-settings input[type='checkbox'] {
  appearance: auto;
  width: 17px;
  height: 17px;
  min-height: 0;
  accent-color: var(--focus);
}
output {
  min-width: 36px;
  text-align: right;
}
</style>
