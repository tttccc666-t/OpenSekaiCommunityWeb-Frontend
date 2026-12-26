<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, reactive, ref } from 'vue';
import UiButton from '../../components/UiButton.vue';
import UiSelect from '../../components/UiSelect.vue';
import AppIcon from '../../components/AppIcon.vue';
import { archiveTiming, withPreroll, type Chart } from './engine/timing';
import type { ZipSettings, Output } from './downloads';
const props = defineProps<{
  chart: Chart;
  audio: AudioBuffer;
  leading: number;
  name: string;
  disabled: boolean;
}>();
defineEmits<{ download: [type: Output, details: ZipSettings, preroll: boolean] }>();
const preroll = ref(false);
const form = reactive<ZipSettings>({
  title: props.chart.metadata.title || props.name,
  composer: props.chart.metadata.artist,
  user: props.chart.metadata.designer,
  level: 1,
  score: '',
  difficulty: 'master',
  choice: 'auto',
});
const info = computed(() => {
  try {
    const plan = archiveTiming(props, form.choice);
    return (
      tr('新增静音') +
      ' ' +
      +plan.padding.toFixed(4) +
      ' ' +
      tr('秒 · fillerSec =') +
      ' ' +
      +plan.filler.toFixed(6)
    );
  } catch (error) {
    return tr((error as Error).message);
  }
});
const offset = computed(() =>
  preroll.value
    ? withPreroll(props.chart, 9).chart.metadata.offset_ms
    : props.chart.metadata.offset_ms,
);
const formats = {
  sus: 'SUS',
  maker: 'Maker JSON',
  get report() {
    return tr('时间报告');
  },
  get wav() {
    return tr('配套 WAV');
  },
} as const;
</script>
<template>
  <div class="export-area">
    <p v-if="!chart.notes.length">
      {{ tr('当前是时间轴模板，没有可玩音符。可导入已有谱面后再校准。') }}
    </p>
    <label class="row"
      ><input class="checkbox checkbox-sm" type="checkbox" v-model="preroll" />{{
        tr('配套音频和时间轴同步补 9 秒')
      }}</label
    >
    <div class="row">
      <UiButton
        v-for="(label, key) in formats"
        :key="key"
        class="btn"
        type="button"
        :disabled="disabled"
        @click="$emit('download', key, form, preroll)"
        ><AppIcon name="download" :size="16" />{{ label }}</UiButton
      >
    </div>
    <p>{{ tr('Maker JSON 不含偏移，导入时请填写') }} {{ +offset.toFixed(3) }} ms。</p>
    <details>
      <summary>{{ tr('打包为 OpenSekai ZIP') }}</summary>
      <form @submit.prevent="$emit('download', 'zip', form, false)">
        <label
          >{{ tr('曲名') }}<input required maxlength="100" v-model="form.title" class="input"
        /></label>
        <label
          >{{ tr('谱面名')
          }}<input
            :placeholder="tr('与曲名相同')"
            maxlength="120"
            v-model="form.score"
            class="input"
        /></label>
        <label
          >{{ tr('作曲') }}<input maxlength="120" v-model="form.composer" class="input"
        /></label>
        <label>{{ tr('谱师') }}<input maxlength="96" v-model="form.user" class="input" /></label>
        <label
          >{{ tr('难度')
          }}<UiSelect
            v-model="form.difficulty"
            :label="tr('难度')"
            :options="{
              easy: 'EASY',
              normal: 'NORMAL',
              hard: 'HARD',
              expert: 'EXPERT',
              master: 'MASTER',
              append: 'APPEND',
            }"
        /></label>
        <label
          >{{ tr('等级')
          }}<input
            class="input"
            type="number"
            required
            min="1"
            max="999"
            v-model.number="form.level"
        /></label>
        <label
          >{{ tr('封面 · 居中裁剪')
          }}<input
            type="file"
            required
            accept="image/png,image/jpeg,image/webp"
            class="file-input"
            @change="form.cover = ($event.target as HTMLInputElement).files?.[0]"
        /></label>
        <label
          >{{ tr('ZIP 前置静音')
          }}<UiSelect
            v-model="form.choice"
            :label="tr('ZIP 前置静音')"
            :options="{
              auto: tr('自动补足约 9 秒'),
              none: tr('保持原音频长度'),
              add: tr('额外补 9 秒'),
            }"
        /></label>
        <p>{{ info }}</p>
        <UiButton type="submit" class="btn btn-primary" :disabled="disabled"
          ><AppIcon name="archive" />{{ tr('下载 ZIP') }}</UiButton
        >
      </form>
    </details>
  </div>
</template>
<style scoped>
.export-area {
  display: grid;
  gap: 1rem;
  padding-top: 1rem;
  font-size: 0.92rem;
}
p {
  color: var(--muted-text, inherit);
  overflow-wrap: anywhere;
}
.row {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
}
summary {
  cursor: pointer;
  font-weight: 650;
}
form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: 1rem;
  align-items: center;
  margin-top: 1rem;
}
form label {
  display: grid;
  gap: 0.4rem;
  min-width: 0;
}
form label > * {
  width: 100%;
  min-width: 0;
}
</style>
