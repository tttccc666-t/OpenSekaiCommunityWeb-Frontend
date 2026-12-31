<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { tr } from '../../i18n';
import { useAssistant } from '../assistant/useAssistant';
import { vGlassPanel } from '../glass/glassPanel';
import { filterChips } from './filterChips';
import { parseSmartResult } from './smartFilter';
import { levelLabel, type CatalogFilter } from './types';

const props = defineProps<{ seed: string }>();
const emit = defineEmits<{ apply: [filter: CatalogFilter]; close: [] }>();
const { run, reset, busy, error, owner } = useAssistant();
const text = ref(props.seed);
const input = ref<HTMLTextAreaElement>();
const result = ref<ReturnType<typeof parseSmartResult>>();
const proposed = computed(() => result.value?.filters);
const chips = computed(() => (proposed.value ? filterChips(proposed.value, true) : []));
const examples = computed(() => [
  tr('热门上架 MASTER 29 到 31，不要纵连'),
  tr('找些有交互的 31 紫谱'),
]);
watch(
  [text, owner],
  () => {
    reset();
    result.value = undefined;
  },
  { flush: 'sync' },
);
onMounted(() => input.value?.focus({ preventScroll: true }));

async function interpret() {
  const query = text.value.trim();
  if (!query || busy.value || !owner.value) return;
  const next = await run(async () => ({ action: 'smart-search', query }), parseSmartResult);
  // An older, cancelled request can still settle after a newer proposal.
  if (next && text.value.trim() === query) result.value = next;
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
      <span>{{ tr('根据你的描述和公开谱面资料推荐，每次搜谱计 1 次额度。') }}</span>
      <button class="close-search" type="button" :aria-label="tr('关闭')" @click="emit('close')">
        <AppIcon name="close" :size="18" />
      </button>
    </header>
    <form @submit.prevent="submit">
      <div class="query-box">
        <AppIcon name="search" :size="20" />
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
      </div>
      <UiButton
        v-if="!proposed"
        class="btn btn-primary"
        type="submit"
        :disabled="busy || !text.trim()"
        size="md"
      >
        {{ busy ? tr('正在搜谱…') : tr('搜谱') }}
      </UiButton>
    </form>
    <div aria-live="polite">
      <p v-if="error" class="search-error" role="alert">{{ error }}</p>
      <div v-if="proposed" class="smart-results">
        <template v-if="result?.recommendations">
          <p class="smart-answer">
            {{
              result.answer ||
              (result.recommendations.length
                ? tr('推荐理由暂不可用，先看看符合条件的谱面。')
                : tr('没有匹配的公开谱面，试试放宽条件。'))
            }}
          </p>
          <ul v-if="result.recommendations.length">
            <li v-for="pick in result.recommendations" :key="pick.id">
              <RouterLink class="smart-pick" :to="{ path: '/chart', query: { id: pick.id } }">
                <img :src="pick.coverUrl" width="62" height="62" alt="" loading="lazy" />
                <div class="smart-title">
                  <b>{{ pick.title || '#' + pick.id }}</b>
                  <span>{{ pick.difficulty.toUpperCase() }} {{ levelLabel(pick) }}</span>
                </div>
                <span v-if="pick.reason" class="smart-reason">{{ pick.reason }}</span>
                <AppIcon name="arrow" :size="18" />
              </RouterLink>
            </li>
          </ul>
        </template>
        <div class="parsed-filters">
          <span v-for="chip in chips" :key="chip.key" class="filter-chip">{{ chip.label }}</span>
          <UiButton
            class="btn btn-primary btn-sm"
            layout-class="apply-glass"
            size="sm"
            type="button"
            @click="submit"
          >
            <AppIcon name="filter" :size="16" />{{ tr('应用筛选') }}
          </UiButton>
        </div>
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
  --rule: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: var(--color-base-100);
  border: 1px solid var(--rule);
  border-radius: var(--radius-panel);
  container: search / inline-size;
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
  font-size: 1.16rem;
}
.smart-search header span,
.smart-results small {
  font-size: 0.8rem;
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
.query-box {
  position: relative;
  flex: 1 1 220px;
  min-width: 0;
}
.query-box > .app-icon {
  position: absolute;
  left: 14px;
  top: 14px;
  opacity: 0.75;
  pointer-events: none;
}
.smart-search textarea {
  display: block;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  font-size: 1rem;
  color: inherit;
  border: 1px solid var(--color-base-300);
  background: color-mix(in srgb, var(--color-base-content) 5%, transparent);
  border-radius: 12px;
  line-height: 1.5;
  resize: vertical;
  height: 48px;
  min-height: 48px;
  max-height: 160px;
  padding: 11px 14px 11px 44px;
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
.filter-chip {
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
.filter-chip {
  overflow-wrap: anywhere;
  color: var(--color-primary);
  font-weight: 600;
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  border-radius: 8px;
  padding: 6px 10px;
  cursor: auto;
}
.parsed-filters {
  margin-top: 14px;
}
.parsed-filters :is(.btn, .apply-glass) {
  margin-inline-start: auto;
}
.smart-results small {
  display: block;
  margin-top: 6px;
  line-height: 1.6;
}
.smart-answer {
  margin: 14px 0 2px;
  font-size: 0.98rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.smart-results li {
  border-bottom: 1px solid var(--rule);
}
.smart-pick {
  display: grid;
  grid-template-columns: 60px minmax(0, 26%) 1fr 18px;
  align-items: center;
  gap: clamp(12px, 1.65cqi, 26px);
  padding: 10px 8px;
  color: inherit;
  text-decoration: none;
  border-radius: 10px;
  transition: background var(--motion-fast);
}
.smart-pick:hover,
.smart-pick:focus-visible {
  background: color-mix(in srgb, var(--color-primary) 9%, transparent);
}
.smart-pick img {
  border-radius: 7px;
  aspect-ratio: 1;
  width: 100%;
  height: auto;
  object-fit: cover;
  background: var(--color-base-300);
}
.smart-pick .app-icon {
  grid-column: 4;
  opacity: 0.78;
}
.smart-title {
  display: grid;
  justify-items: start;
  gap: 4px;
  min-width: 0;
}
.smart-title b {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 1rem;
  font-weight: 650;
}
.smart-title span {
  font-size: 0.76rem;
  font-weight: 650;
  letter-spacing: 0.02em;
  border: 1px solid color-mix(in srgb, var(--color-primary) 65%, transparent);
  padding: 1px 7px;
  border-radius: 6px;
  color: var(--color-primary);
  overflow-wrap: anywhere;
}
.smart-reason {
  border-left: 1px solid var(--rule);
  padding: 3px 0 3px clamp(12px, 2cqi, 26px);
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.search-error {
  color: var(--color-error);
  margin: 12px 0 0;
}
@container search (max-width:620px) {
  .smart-pick {
    grid-template-columns: 48px 1fr 18px;
    gap: 8px 12px;
    padding-inline: 2px;
  }
  .smart-pick .app-icon {
    grid-column: 3;
    grid-row: 1;
  }
  .smart-reason {
    grid-column: 1/-1;
    padding: 0;
    border: none;
  }
  .smart-search form {
    flex-wrap: nowrap;
    align-items: stretch;
  }
  .smart-search form :is(.btn, .ui-action) {
    align-self: center;
    flex: none;
  }
  .smart-search header {
    padding-right: 0;
  }
  .smart-search strong {
    padding-right: 36px;
  }
  .smart-search header span {
    width: 100%;
    text-wrap: pretty;
  }
  .parsed-filters {
    gap: 8px;
  }
}
@container search (max-width:340px) {
  .query-box > .app-icon {
    display: none;
  }
  .smart-search textarea {
    padding-left: 10px;
    height: 70px;
    line-height: 1.4;
  }
}
</style>
