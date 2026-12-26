<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { accentPresets, contrast, parseAccent } from '../../lib/accent';
import { accentColor, resolvedTheme, surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';

const defaultColor = ref('');
watch(
  resolvedTheme,
  () => {
    const style = getComputedStyle(document.documentElement);
    defaultColor.value = parseAccent(style.getPropertyValue('--ui-default-accent')) || '#B694FF';
  },
  { immediate: true },
);
const current = computed(() => accentColor.value || defaultColor.value);
const custom = computed(() => !accentPresets.some((preset) => preset.value === accentColor.value));
const draft = ref(current.value);
const invalid = ref(false);
function restore() {
  draft.value = current.value;
  invalid.value = false;
}
watch([accentColor, defaultColor], restore);
function commit() {
  const next = parseAccent(draft.value);
  if (!next) {
    invalid.value = true;
    return;
  }
  if (next !== current.value) accentColor.value = next;
  restore();
}
function edit(text: string) {
  draft.value = text;
  invalid.value = false;
  if (parseAccent(draft.value)) commit();
}
function pick(event: Event) {
  accentColor.value = parseAccent((event.target as HTMLInputElement).value);
  restore();
}
</script>

<template>
  <div class="accent-row">
    <div class="accent-copy">
      <b id="accent-title">{{ tr('主题色') }}</b>
      <small>{{ tr('文字和按钮会随明暗模式调整颜色。') }}</small>
    </div>
    <div role="radiogroup" aria-labelledby="accent-title" class="accent-swatches">
      <label
        v-for="preset in accentPresets"
        :key="preset.value"
        :title="preset.label"
        class="accent-choice"
      >
        <input
          v-model="accentColor"
          type="radio"
          name="accent"
          :aria-label="preset.label"
          :value="preset.value"
          @click="restore"
        />
        <span
          :style="{
            backgroundColor: preset.value || defaultColor,
            color: contrast(preset.value || defaultColor, '#FFFFFF') < 3 ? '#171329' : '#FFFFFF',
          }"
        >
          <AppIcon v-if="accentColor === preset.value" name="check" :size="21" />
        </span>
      </label>
    </div>
    <div class="custom-wrap">
      <div class="custom-accent" :class="{ selected: custom, glass: surfaceStyle === 'glass' }">
        <label>
          {{ tr('自定义') }}
          <input
            type="color"
            :value="current"
            :aria-label="tr('选择自定义主题色')"
            @change="pick"
          />
        </label>
        <GlisseControl
          v-if="surfaceStyle === 'glass'"
          kind="input"
          type="text"
          class="glass-accent-hex"
          :model-value="draft"
          spellcheck="false"
          autocomplete="off"
          :label="tr('主题色十六进制色值')"
          :aria-invalid="invalid"
          :aria-describedby="invalid ? 'accent-error' : undefined"
          @update:model-value="edit"
          @blur="commit"
          @keydown.enter.prevent="commit"
          @keydown.esc.prevent.stop="restore"
        />
        <input
          v-else
          type="text"
          class="accent-hex"
          :value="draft"
          size="7"
          spellcheck="false"
          autocomplete="off"
          :aria-label="tr('主题色十六进制色值')"
          :aria-invalid="invalid"
          :aria-describedby="invalid ? 'accent-error' : undefined"
          @input="edit(($event.target as HTMLInputElement).value)"
          @blur="commit"
          @keydown.enter.prevent="commit"
          @keydown.esc.prevent.stop="restore"
        />
      </div>
      <small v-if="invalid" id="accent-error" role="alert">{{
        tr('请输入六位色值，如 #82E5B9。')
      }}</small>
    </div>
  </div>
</template>

<style scoped>
.accent-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(298px, 39%) auto;
  gap: clamp(14px, 2vw, 28px);
  align-items: center;
  border-block: 1px solid var(--surface-border);
  padding-block: 18px;
  font-size: 1rem;
}
.accent-copy small {
  display: block;
  font-size: 0.875rem;
  margin-top: 2px;
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}
.accent-swatches {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.accent-choice {
  display: grid;
  place-items: center;
  cursor: pointer;
  position: relative;
  width: 44px;
  min-width: 0;
  min-height: 44px;
}
.accent-choice input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  cursor: pointer;
}
.accent-choice span {
  display: grid;
  place-items: center;
  width: min(80%, 36px);
  aspect-ratio: 1;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgb(127 127 151 / 15%);
  transition: transform var(--motion-fast);
}
.accent-choice input:checked + span {
  transform: scale(1.09);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-base-content) 30%, transparent);
}
.accent-choice span :deep(svg) {
  stroke-width: 2.5;
}
.accent-choice input:focus-visible + span,
.custom-accent:not(.glass):focus-within,
.custom-accent.glass input[type='color']:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.custom-wrap {
  padding-inline-start: clamp(14px, 1.6vw, 24px);
  border-inline-start: 1px solid var(--surface-border);
}
.custom-accent,
.custom-accent label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  gap: 12px;
}
.custom-accent {
  min-height: 44px;
  padding-inline: 20px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 22%, transparent);
  background: color-mix(in srgb, var(--color-base-content) 4%, transparent);
}
.custom-accent label {
  min-height: 42px;
  white-space: nowrap;
  gap: 20px;
}
.custom-accent.selected {
  border-color: var(--color-primary);
}
.custom-accent.glass {
  padding-inline: 0;
  border: 0;
  background: none;
}
.custom-accent.glass label {
  gap: 10px;
}
.custom-accent.glass .glass-accent-hex {
  flex: 0 1 112px;
  width: 112px;
}
.custom-accent input[type='color'] {
  width: 26px;
  height: 26px;
  appearance: none;
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
}
.custom-accent input[type='color']::-webkit-color-swatch-wrapper {
  padding: 0;
}
.custom-accent input[type='color']::-webkit-color-swatch {
  border-radius: 5px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 35%, transparent);
}
.custom-accent input[type='color']::-moz-color-swatch {
  border-radius: 5px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 35%, transparent);
}
.custom-accent .accent-hex {
  width: 8ch;
  min-width: 0;
  background: transparent;
  font-family: ui-monospace, monospace;
  outline: none;
}
#accent-error {
  display: block;
  margin-top: 6px;
  color: var(--color-error);
}
@media (max-width: 1120px) {
  .accent-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .accent-copy {
    grid-column: 1 / -1;
  }
}
@container tablet-settings (max-width: 640px) {
  .accent-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .custom-wrap {
    padding: 0;
    border: 0;
  }
  .custom-accent label {
    flex: 1;
  }
}
@media (max-width: 700px) {
  .accent-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .custom-wrap {
    border: none;
    padding: 0;
  }
  .custom-accent {
    justify-content: flex-start;
    gap: 10px;
    padding-inline: 14px;
  }
  .custom-accent label {
    gap: 12px;
    flex: 1;
  }
}
</style>
