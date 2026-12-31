<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { language, languages, tr, type Language } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { textVersion, useAssistant } from './useAssistant';

const props = defineProps<{
  id: number;
  resource: 'chart' | 'announcement' | 'event-summary' | 'event-rules';
  source: string;
}>();
const { run, owner, reset, busy, error } = useAssistant();
const target = ref<Language>(language.value);
const choices = computed(() =>
  [...languages].sort(([a], [b]) => Number(b === language.value) - Number(a === language.value)),
);
function choose(e: Event) {
  const select = e.target as HTMLSelectElement;
  const code = languages.find(([key]) => key === select.value)?.[0];
  select.value = '';
  if (!code || busy.value || !owner.value) return;
  target.value = code;
  if (parts.value.length) show.value = true;
  else void translate();
}
const locale = computed(() => languages.find(([key]) => key === target.value)?.[1]);
const parts = ref<string[]>([]);
const total = ref(0);
const show = ref(false);
watch(language, (next) => (target.value = next));
watch(
  [owner, target, () => props.id, () => props.resource, () => props.source],
  () => {
    reset();
    parts.value = [];
    total.value = 0;
    show.value = false;
  },
  { flush: 'sync' },
);
async function translate() {
  const part = parts.value.length;
  let version = '';
  const content = await run(
    async () => {
      version = await textVersion(props.source);
      return {
        action: 'translate-content',
        resource: props.resource,
        id: props.id,
        version,
        language: target.value,
        part,
      };
    },
    (raw) => {
      const data = raw as {
        text?: unknown;
        total: number;
        part: number;
        version: string;
        language: string;
      };
      if (
        !data ||
        typeof data.text !== 'string' ||
        !data.text.trim() ||
        data.text.length > 32768 ||
        data.part !== part ||
        data.version !== version ||
        data.language !== target.value ||
        !Number.isSafeInteger(data.total) ||
        data.total <= part ||
        data.total > 221 ||
        (total.value && data.total !== total.value)
      )
        throw new Error('Invalid translation');
      return { text: data.text, total: data.total };
    },
  );
  if (content) {
    parts.value.push(content.text);
    total.value = content.total;
    show.value = true;
  }
}
</script>

<template>
  <div v-if="owner && source.trim()" class="translation-heading" :class="'translation-' + resource">
    <slot name="heading" />
    <label
      class="translation-picker"
      :title="busy ? tr('翻译中…') : tr('选择译文语言')"
      :aria-busy="busy"
    >
      <AppIcon :name="busy ? 'refresh' : 'translate'" :size="18" />
      <select
        :aria-label="busy ? tr('翻译中…') : tr('选择译文语言')"
        :disabled="busy"
        @change="choose"
      >
        <option value="" disabled selected hidden>{{ tr('选择译文语言') }}</option>
        <option v-for="[code, , label] in choices" :key="code" :value="code">{{ label }}</option>
      </select>
    </label>
  </div>
  <slot v-else name="heading" />
  <slot name="before" />
  <div v-if="error" class="translation-error" role="alert">{{ error }}</div>
  <div v-if="show && owner" class="translation-result">
    <div class="translation-label">
      <span
        >{{ tr('机器翻译，仅供参考') }}
        <template v-if="total > 1">· {{ parts.length }} / {{ total }}</template></span
      >
      <button type="button" class="translation-original" :disabled="busy" @click="show = false">
        {{ tr('查看原文') }}
      </button>
    </div>
    <p v-for="(text, i) in parts" :key="i" :lang="locale" dir="auto">{{ text }}</p>
    <UiButton
      v-if="parts.length < total"
      type="button"
      class="btn btn-sm btn-outline"
      size="sm"
      :disabled="busy"
      @click="translate"
      >{{ tr('继续翻译') }}</UiButton
    >
  </div>
  <slot v-else />
</template>
<style scoped>
.translation-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-width: 0;
}
.translation-heading :slotted(:first-child) {
  min-width: 0;
}
.translation-announcement {
  margin-bottom: 28px;
  align-items: end;
}
.translation-announcement :slotted(.community-detail-heading) {
  margin-bottom: 0;
}
.translation-event-summary {
  align-items: start;
}
.translation-picker {
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: 0 0 36px;
  /* WebKit counts text in the transparent native select as page overflow. */
  overflow: hidden;
  width: 36px;
  height: 36px;
  margin: -6px 0;
  border-radius: 50%;
  color: inherit;
  opacity: 0.64;
  transition:
    background-color 0.16s,
    opacity 0.16s;
}
.translation-picker:hover,
.translation-picker:focus-within,
.translation-picker[aria-busy='true'] {
  opacity: 1;
  background: color-mix(in srgb, currentColor 8%, transparent);
}
.translation-picker:focus-within {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
.translation-picker select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  min-width: 0;
  opacity: 0;
  cursor: pointer;
  font-size: 16px;
}
.translation-picker select:disabled {
  cursor: wait;
}
@media (prefers-reduced-motion: no-preference) {
  .translation-picker[aria-busy='true'] svg {
    animation: translate-spin 1s linear infinite;
  }
}
@keyframes translate-spin {
  to {
    transform: rotate(360deg);
  }
}
.translation-label {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 0.82rem;
  margin-bottom: 6px;
}
.translation-label span {
  opacity: 0.72;
}
.translation-original {
  border: 0;
  background: none;
  color: var(--color-primary);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
}
.translation-original:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}
.translation-error {
  color: var(--color-error);
  margin-bottom: 8px;
  font-size: 0.9rem;
}
.translation-result {
  padding-inline-start: 1rem;
  border-inline-start: 2px solid color-mix(in srgb, var(--color-primary) 50%, transparent);
  overflow-wrap: anywhere;
  line-height: 1.82;
  margin: 0.5rem 0 1rem;
}
.translation-result p {
  white-space: pre-wrap;
  margin: 0;
}
.translation-result p + p,
.translation-result :deep(.btn) {
  margin-top: 12px;
}
</style>
