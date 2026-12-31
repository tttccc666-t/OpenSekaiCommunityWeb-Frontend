<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, watch, watchEffect } from 'vue';
import { tr } from '../../i18n';
import UiButton from '../../components/UiButton.vue';
import UiSelect from '../../components/UiSelect.vue';
import AiOrb from '../../components/AiOrb.vue';
import AiComposer from '../../components/AiComposer.vue';
import { parseCampaignCss } from '../community/campaignCss';
import { generatePatch, patchParts, presentation, type PatchMode } from './campaignPatch';
import type { AssistantContext, ReviewTarget } from './eventGeneration';

const props = defineProps<AssistantContext & { sample?: HTMLElement }>();
const active = defineModel<ReviewTarget>('active');
const reviewer = defineModel<ReviewTarget>('reviewer');
const candidate = defineModel<string>('candidate');
const phone = defineModel<boolean>('phone');
const open = computed({
  get: () => active.value === 'patch',
  set: (on: boolean) => (active.value = on ? 'patch' : undefined),
});
const blocked = computed(() => props.locked || !!(reviewer.value && reviewer.value !== 'patch'));
const design = computed(() => props.draft.campaign);
const part = ref('.hero .tagline');
const mode = ref<PatchMode>('all');
const options = ref<Record<string, string>>({});
const brief = ref('');
const pending = ref(false);
const status = ref('');
const problem = ref('');
const addition = ref('');
const original = ref(false);
const undo = ref<{ before?: string; after: string }>();
const root = () => props.sample?.querySelector('.campaign')?.shadowRoot;
const merged = computed(() => {
  const css = design.value?.css ?? '';
  return css + (css ? '\n\n' : '') + addition.value;
});
let request: AbortController | undefined;
const ready = computed(() => !!addition.value);
const busy = computed(() => pending.value || ready.value);
watch(
  busy,
  (v) => {
    if (v) reviewer.value = 'patch';
    else if (reviewer.value === 'patch') reviewer.value = undefined;
  },
  { flush: 'sync' },
);
watchEffect(() => {
  candidate.value = open.value && ready.value && !original.value ? merged.value : undefined;
});
function clear() {
  request?.abort();
  request = undefined;
  pending.value = false;
  addition.value = '';
  original.value = false;
  status.value = '';
  problem.value = '';
}
onScopeDispose(() => {
  clear();
  candidate.value = undefined;
  if (reviewer.value === 'patch') reviewer.value = undefined;
});
watch(
  [
    () => props.csrf,
    () => props.locked,
    () => props.draft,
    () => props.title,
    () => props.startsAt,
    () => props.endsAt,
  ],
  () => {
    if (busy.value) {
      clear();
      status.value = tr('活动信息已更改，请按新内容重新生成。');
    }
    if (undo.value?.after !== design.value?.css) undo.value = undefined;
  },
  { deep: true, flush: 'sync' },
);
watch(
  [open, () => props.sample, design, () => props.draft.logo.url, () => props.draft.titleSlots],
  async () => {
    if (!open.value) return;
    await nextTick();
    const shadow = root();
    options.value = shadow ? patchParts(shadow) : {};
    if (!Object.hasOwn(options.value, part.value)) part.value = '.hero';
  },
  { deep: true, immediate: true, flush: 'post' },
);
watch([part, mode], () => {
  clear();
  if (mode.value === 'mobile') phone.value = true;
});
watchEffect(
  (cleanup) => {
    if (!open.value || busy.value) return;
    const shadow = root();
    if (!shadow || !Object.hasOwn(options.value, part.value)) return;
    const marker = document.createElement('style');
    marker.textContent =
      '.poster *{cursor:crosshair!important} .poster ' +
      part.value +
      '{outline: 2px dashed #a78bfa!important;outline-offset:-2px!important}';
    shadow.append(marker);
    cleanup(() => marker.remove());
  },
  { flush: 'post' },
);
function pick(e: MouseEvent) {
  if (!open.value) return;
  e.preventDefault();
  e.stopPropagation();
  if (busy.value) return;
  for (const node of e.composedPath()) {
    if (!(node instanceof Element)) continue;
    const key = Object.keys(options.value).find((key) => node.matches(key));
    if (key) {
      part.value = key;
      return;
    }
  }
}
function locate() {
  const node = root()?.querySelector(part.value);
  node?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
}
defineExpose({ pick });
async function generate() {
  if (!open.value || blocked.value || busy.value || !brief.value.trim()) return;
  clear();
  const base = design.value;
  if (!base || !props.csrf) {
    problem.value = tr('请重新登录管理员账号。');
    return;
  }
  const error = parseCampaignCss(base.css).error;
  if (error) {
    problem.value = error;
    return;
  }
  const node = root()?.querySelector(part.value);
  if (!node) return;
  const appearance = presentation(node);
  const controller = new AbortController();
  request = controller;
  pending.value = true;
  const timer = setTimeout(() => controller.abort(), 65000);
  try {
    const text = await generatePatch(
      part.value,
      mode.value,
      appearance,
      brief.value.trim(),
      props.csrf,
      controller.signal,
    );
    if (request !== controller) return;
    const checked = parseCampaignCss((base.css ?? '') + '\n\n' + text);
    if (checked.error) throw new Error(checked.error);
    addition.value = text;
  } catch (e) {
    if (request === controller)
      problem.value = controller.signal.aborted
        ? tr('生成等待超时，已保留原稿。')
        : e instanceof Error
          ? e.message
          : tr('生成失败，请稍后再试。');
  } finally {
    clearTimeout(timer);
    if (request === controller) {
      pending.value = false;
      request = undefined;
    }
  }
}
function discard() {
  const running = pending.value;
  clear();
  status.value = running ? tr('已停止等待，服务端可能已计费。') : tr('已放弃草稿，原内容未改动。');
}
function apply() {
  if (!design.value || !ready.value || blocked.value) return;
  const before = design.value.css,
    after = merged.value;
  clear();
  design.value.css = after;
  undo.value = { before, after };
  status.value = tr('已应用到草稿，保存后发布。');
}
function restore() {
  if (
    !design.value ||
    !undo.value ||
    undo.value.after !== design.value.css ||
    blocked.value ||
    busy.value
  )
    return;
  const css = undo.value.before;
  undo.value = undefined;
  clear();
  design.value.css = css;
}
</script>
<template>
  <AiOrb
    v-model:open="open"
    :label="tr('Gemini · 局部改样式')"
    placement="row"
    :disabled="blocked"
    :pending="pending"
    :ready="ready"
    :failed="!!problem"
  >
    <div class="tools">
      <UiButton
        class="btn btn-ghost btn-sm"
        type="button"
        :disabled="blocked"
        :aria-expanded="open"
        @click="open = !open"
        >{{ tr('局部改样式') }}</UiButton
      >
      <code v-if="open">{{ part }}</code>
      <UiButton v-if="open" class="btn btn-ghost btn-sm" type="button" @click="locate">{{
        tr('定位元素')
      }}</UiButton>
      <UiButton
        v-if="undo && !busy"
        type="button"
        class="btn btn-ghost btn-sm"
        :disabled="blocked"
        @click="restore"
        >{{ tr('撤销上次修改') }}</UiButton
      >
    </div>
    <template #panel>
      <div class="local-css">
        <div class="pickers">
          <UiSelect
            v-model="part"
            :options="options"
            :label="tr('选择元素')"
            :disabled="busy || blocked"
          />
          <UiSelect
            v-model="mode"
            :options="{ all: tr('全部尺寸'), mobile: tr('仅手机'), hover: tr('鼠标悬停') }"
            :label="tr('生效范围')"
            :disabled="busy || blocked"
          />
        </div>
        <p v-if="!busy">{{ tr('点击预览选取元素。仅将所选样式和要求发送给 Gemini。') }}</p>
        <AiComposer
          v-if="!busy"
          v-model="brief"
          required
          :limit="600"
          :disabled="blocked"
          :action="tr('生成局部样式')"
          :hint="tr('例如：加宽字距，改为浅金色')"
          @generate="generate"
          @collapse="open = false"
        />
        <p v-if="pending" role="status">{{ tr('正在生成') }}</p>
        <details v-if="ready" open>
          <summary>{{ tr('仅追加以下 CSS') }}</summary>
          <pre dir="ltr">{{ addition }}</pre>
        </details>
        <div v-if="busy" class="tools">
          <UiButton
            v-if="ready"
            type="button"
            class="btn btn-primary"
            :disabled="blocked"
            @click="apply"
            >{{ tr('应用局部样式') }}</UiButton
          >
          <UiButton
            v-if="ready"
            type="button"
            class="btn btn-outline"
            :aria-pressed="original"
            @click="original = !original"
            >{{ original ? tr('预览修改') : tr('查看原样') }}</UiButton
          >
          <UiButton v-if="ready" class="btn btn-ghost btn-sm" type="button" @click="locate">{{
            tr('定位元素')
          }}</UiButton>
          <UiButton type="button" class="btn btn-ghost" @click="discard">{{
            pending ? tr('停止等待') : tr('放弃')
          }}</UiButton>
        </div>
        <p v-if="problem" role="alert">{{ problem }}</p>
      </div>
    </template>
  </AiOrb>
  <p v-if="status" role="status" class="content-muted">{{ status }}</p>
</template>
<style scoped>
.tools,
.pickers {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.tools code {
  overflow-wrap: anywhere;
  color: var(--color-primary);
  font-size: 0.8125rem;
}
.pickers > :is(.select, .ui-select) {
  min-width: 0;
  flex: 1 1 160px;
}
.local-css {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
.local-css p {
  font-size: 0.875rem;
  line-height: 1.55;
}
.local-css summary {
  font-weight: 650;
  cursor: pointer;
}
.local-css pre {
  padding: 10px 14px;
  margin-top: 8px;
  color: #daf8e4;
  background: #12251e;
  border-inline-start: 3px solid #59cc99;
  border-radius: 8px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font:
    0.84rem/1.6 ui-monospace,
    monospace;
  max-height: 160px;
  overflow: auto;
}
</style>
