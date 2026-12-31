<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { tr } from '../../i18n';
import { useAssistant } from '../assistant/useAssistant';
import { vGlassPanel } from '../glass/glassPanel';
import { filterChips } from './filterChips';
import { parseSmartFilter } from './smartFilter';
import type { CatalogFilter } from './types';

const props = defineProps<{ seed: string }>();
const emit = defineEmits<{ apply: [filter: CatalogFilter]; close: [] }>();
const { run, reset, busy, error, owner } = useAssistant();
const text = ref(props.seed);
const input = ref<HTMLTextAreaElement>();
const proposed = ref<CatalogFilter>();
const chips = computed(() => (proposed.value ? filterChips(proposed.value, true) : []));
const examples = computed(() => [
  tr('热门上架 MASTER 29 到 31，不要纵连'),
  tr('找些有交互的 31+ 紫谱'),
]);
watch(
  [text, owner],
  () => {
    reset();
    proposed.value = undefined;
  },
  { flush: 'sync' },
);
onMounted(() => input.value?.focus({ preventScroll: true }));

async function interpret() {
  const query = text.value.trim();
  if (!query || busy.value || !owner.value) return;
  const result = await run(async () => ({ action: 'smart-search', query }), parseSmartFilter);
  // An older, cancelled request can still settle after a newer proposal.
  if (result && text.value.trim() === query) proposed.value = result;
}
function onKey(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229 || e.shiftKey) return;
  e.preventDefault();
  if (!e.repeat) submit();
}
function submit() {
  if (proposed.value) emit('apply', proposed.value);
  else void interpret();
}
</script>
<template>
  <section
    id="smart-search"
    v-glass-panel
    class="smart-search"
    :aria-label="tr('智能搜谱')"
    @keydown.esc.prevent="emit('close')"
  >
    <header>
      <strong><AppIcon name="sparkles" :size="18" />{{ tr('智能搜谱') }}</strong>
      <span>{{ tr('仅发送这句话进行解析，确认后再筛选。') }}</span>
      <button class="close-search" type="button" :aria-label="tr('关闭')" @click="emit('close')">
        <AppIcon name="close" :size="18" />
      </button>
    </header>
    <form @submit.prevent="submit">
      <textarea
        rows="1"
        @keydown.enter="onKey"
        ref="input"
        v-model="text"
        maxlength="160"
        enterkeyhint="search"
        autocomplete="off"
        :aria-label="tr('想找什么谱面？')"
        :placeholder="tr('想找什么谱面？')"
      />
      <UiButton class="btn btn-primary" type="submit" :disabled="busy || !text.trim()" size="md">
        <AppIcon name="search" :size="18" />{{
          busy ? tr('正在解析…') : proposed ? tr('应用筛选') : tr('解析条件')
        }}
      </UiButton>
    </form>
    <div aria-live="polite">
      <p v-if="error" class="search-error" role="alert">{{ error }}</p>
      <div v-if="proposed" class="parsed-filters">
        <span v-for="chip in chips" :key="chip.key">{{ chip.label }}</span>
        <small v-if="proposed.difficulty_mode === 'estimate'">{{
          tr('仅匹配已分析的谱面。估计难度按整数段筛选，如 31 包含 31.0 至不足 32 的结果。')
        }}</small
        ><small v-else-if="proposed.exclude_trait || proposed.trait">{{
          tr('仅匹配已分析谱面的主要配置标签。')
        }}</small>
      </div>
      <div v-else-if="!busy" class="search-ideas">
        <button
          v-for="example in examples"
          :key="example"
          type="button"
          @click="
            text = example;
            input?.focus();
          "
        >
          {{ example }}<AppIcon name="right" :size="14" />
        </button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.smart-search {
  min-width: 0;
  margin: -6px 0 24px;
  padding: 18px clamp(14px, 2vw, 26px) 20px;
  background: linear-gradient(
    112deg,
    color-mix(in srgb, var(--color-primary) 6%, var(--color-base-100)),
    var(--color-base-100) 65%
  );
  border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-base-300));
  border-radius: 20px;
  font-size: 0.875rem;
}
.smart-search header,
.smart-search strong,
.smart-search form,
.search-ideas,
.search-ideas button,
.parsed-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}
.smart-search header {
  position: relative;
  padding-right: 34px;
  gap: 6px 14px;
  min-height: 32px;
}
.smart-search strong {
  color: var(--color-primary);
  font-size: 1rem;
}
.smart-search header span,
.parsed-filters small {
  opacity: 0.76;
}
.close-search {
  position: absolute;
  right: -5px;
  top: -3px;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  background: none;
  color: inherit;
  border: 0;
  cursor: pointer;
}
.smart-search form {
  margin: 12px 0 0;
}
.smart-search textarea {
  flex: 1 1 220px;
  min-width: 0;
  max-width: 100%;
  font-size: 1rem;
  color: inherit;
  border: 1px solid var(--color-base-300);
  background: color-mix(in srgb, var(--color-base-100) 62%, transparent);
  border-radius: 12px;
  line-height: 1.5;
  resize: vertical;
  height: 48px;
  min-height: 48px;
  max-height: 160px;
  padding: 11px 14px;
}
.smart-search textarea:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}
.search-ideas,
.parsed-filters {
  margin-top: 12px;
  gap: 6px 12px;
}
.search-ideas button,
.parsed-filters span {
  background: none;
  border: 0;
  color: inherit;
  font: inherit;
  padding: 5px 0;
  text-align: left;
  cursor: pointer;
}
.search-ideas button {
  display: inline-flex;
  flex-wrap: nowrap;
}
.search-ideas button:hover {
  color: var(--color-primary);
}
.parsed-filters span {
  overflow-wrap: anywhere;
  color: var(--color-primary);
  font-weight: 600;
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  border-radius: 8px;
  padding: 6px 10px;
  cursor: auto;
}
.parsed-filters small {
  width: 100%;
  line-height: 1.6;
}
.search-error {
  color: var(--color-error);
  margin: 12px 0 0;
}
@media (width<620px) {
  .smart-search {
    margin-top: 0;
  }
  .smart-search textarea {
    flex: 1 1 100%;
    height: 76px;
  }
  .smart-search form :deep(.btn),
  .smart-search form :deep(.ui-action) {
    width: 100%;
  }
}
</style>
