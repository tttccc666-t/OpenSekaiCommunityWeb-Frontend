<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, onScopeDispose, reactive, ref, useId, watch } from 'vue';
import {
  generate,
  tasks,
  type AssistantContext,
  type Target,
  type ReviewTarget,
  type Proposal,
  type Task,
} from './eventGeneration';
import { stageArt } from './eventDraft';
import AiComposer from '../../components/AiComposer.vue';
import AiOrb from '../../components/AiOrb.vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import CampaignStory from '../community/CampaignStory.vue';
import EventBanner from '../community/EventBanner.vue';

const props = defineProps<AssistantContext & { target: Target; customFont?: string }>();
const active = defineModel<ReviewTarget | undefined>('active');
const reviewer = defineModel<ReviewTarget | undefined>('reviewer');
const open = computed({
  get: () => active.value === props.target,
  set: (v: boolean) => {
    active.value = v ? props.target : undefined;
  },
});
const orb = ref<InstanceType<typeof AiOrb>>();
const noticeId = useId();
const isTeaser = props.target === 'teaser';
const isArt = props.target === 'art' || isTeaser;
const kind = ref<Task>(props.target === 'art' ? 'banner' : props.target);
const task = computed(() => tasks[kind.value]);
const briefs = reactive({
  teaser: '',
  banner: '',
  title: '',
  summary: '',
  campaign: '',
  stylesheet: '',
});
const blocked = computed(
  () => props.locked || (!!reviewer.value && reviewer.value !== props.target),
);
const showOriginal = ref(false);
const labels = {
  get summary() {
    return tr('Gemini · 活动简介');
  },
  get teaser() {
    return tr('Nano Banana · 预告头图');
  },
  get art() {
    return tr('Nano Banana · 活动头图和标题图');
  },
  get campaign() {
    return tr('Gemini · 活动宣传页');
  },
};
const emit = defineEmits<{ 'update:summary': [value: string] }>();
const pending = ref<Task>();
const proposal = ref<Proposal>();
const problem = ref('');
const status = ref('');
const selected = computed(() => pending.value ?? proposal.value?.kind);
let request: AbortController | undefined;
function release(x?: Proposal) {
  if (x && 'url' in x) URL.revokeObjectURL(x.url);
}
function reset() {
  request?.abort();
  request = undefined;
  pending.value = undefined;
  release(proposal.value);
  proposal.value = undefined;
  showOriginal.value = false;
  problem.value = '';
  status.value = '';
}
onScopeDispose(() => {
  reset();
  if (reviewer.value === props.target) reviewer.value = undefined;
});
watch(
  selected,
  (v) => {
    reviewer.value = v ? props.target : undefined;
  },
  { flush: 'sync' },
);
watch(open, (expanded) => {
  if (expanded) status.value = '';
});
function invalidate() {
  if (!selected.value) return;
  reset();
  status.value = tr('活动信息已更改，请按新内容重新生成。');
}
watch(
  [
    () => props.csrf,
    () => props.title,
    () => props.draft.mode,
    () => props.draft.theme,
    () => props.draft.songs,
    () => props.draft.policy.revealAt,
    () => props.draft.policy.songsRevealAt,
    () => props.summary,
    () => props.locked,
  ],
  invalidate,
);
// Don't replace a newer manual edit with a proposal from an earlier draft.
if (isTeaser)
  watch([() => props.draft.teaser.url, () => props.draft.policy.teaserTitle], invalidate);
else if (isArt) watch([() => props.draft.banner.url, () => props.draft.logo.url], invalidate);
if (props.target === 'campaign')
  watch(
    () => props.draft.campaign,
    (value) => {
      invalidate();
      if (!value) kind.value = 'campaign';
    },
    { deep: true },
  );
function discard() {
  const running = pending.value;
  reset();
  orb.value?.collapse();
  status.value = running ? tr('已停止等待，服务端可能已计费。') : tr('已放弃草稿，原内容未改动。');
}
async function create(kind: Task) {
  if (blocked.value || selected.value || !open.value) return;
  reset();
  const active = new AbortController();
  request = active;
  pending.value = kind;
  const timer = setTimeout(() => active.abort(), 75000);
  try {
    const result = await generate(
      kind,
      props.draft,
      props.title,
      props.summary,
      briefs[kind],
      props.csrf,
      active.signal,
    );
    if (request !== active) {
      release(result);
      return;
    }
    proposal.value = result;
  } catch (error) {
    if (request === active)
      problem.value = active.signal.aborted
        ? tr('生成等待超时，已保留原稿。')
        : error instanceof Error
          ? error.message
          : tr('生成失败，请稍后再试。');
  } finally {
    clearTimeout(timer);
    if (request === active) {
      pending.value = undefined;
      request = undefined;
    }
  }
}
function accept() {
  const next = proposal.value;
  if (!next || props.locked) return;
  if (next.kind === 'summary') {
    if (!next.text.trim()) return;
    emit('update:summary', next.text.trim());
  } else if ('design' in next) {
    if (next.kind === 'stylesheet' && props.draft.campaign)
      props.draft.campaign.css = next.design.css;
    else props.draft.campaign = next.design;
  } else if (next.kind === 'teaser') stageArt(props.draft.teaser, next.file);
  else stageArt(next.kind === 'banner' ? props.draft.banner : props.draft.logo, next.file);
  reset();
  orb.value?.collapse();
  status.value = tr('已应用到草稿，保存后发布。');
}
const artwork = computed(() =>
  open.value && !showOriginal.value && proposal.value && 'url' in proposal.value
    ? proposal.value
    : undefined,
);
const previewBanner = computed(() =>
  artwork.value?.kind === 'banner' ? artwork.value.url : props.draft.banner.url,
);
const previewTitle = computed(() =>
  artwork.value?.kind === 'title' ? artwork.value.url : props.draft.logo.url,
);
function choose(next: 'banner' | 'title' | 'campaign' | 'stylesheet') {
  if (selected.value || kind.value === next) return;
  kind.value = next;
  problem.value = '';
  status.value = '';
}
</script>
<template>
  <AiOrb
    ref="orb"
    v-model:open="open"
    :placement="isArt ? 'image' : target === 'summary' ? 'text' : 'row'"
    :label="labels[target]"
    :disabled="blocked"
    :ready="!!proposal"
    :pending="!!pending"
    :failed="!!problem"
  >
    <EventBanner
      v-if="isTeaser"
      compact
      preview
      :campaign-title="draft.policy.teaserTitle"
      :banner-url="artwork?.url ?? draft.teaser.url"
    />
    <CampaignStory
      v-else-if="isArt && draft.campaign && previewTitle"
      class="artwork-stage"
      :design="draft.campaign"
      :title="title"
      :starts-at="startsAt"
      :ends-at="endsAt"
      :banner-url="previewBanner"
      :title-image-url="previewTitle"
      :title-slots="draft.titleSlots"
      :title-placement="draft.titlePlacement"
      :editable-title="!artwork"
      preview
      hero-only
      :action="tr('参加活动')"
      @move-title="draft.titlePlacement = $event"
    />
    <EventBanner
      v-else-if="isArt"
      :campaign-title="previewTitle ? title || tr('活动标题') : undefined"
      :title-placement="draft.titlePlacement"
      :editable-title="!artwork"
      @move-title="draft.titlePlacement = $event"
      :banner-url="previewBanner"
      :title-image-url="draft.titleSlots.includes('hero') ? previewTitle : undefined"
      preview
    />
    <slot v-else />
    <template #panel>
      <div class="creative" :class="{ composing: !selected }">
        <header class="assistant-heading">
          <strong
            ><AppIcon name="sparkles" :size="19" />{{ isArt ? 'Nano Banana' : 'Gemini' }}</strong
          >
          <div
            v-if="target === 'art' && !selected"
            class="art-modes"
            role="group"
            :aria-label="tr('生成图片类型')"
          >
            <button type="button" :aria-pressed="kind === 'banner'" @click="choose('banner')">
              <AppIcon name="image" :size="16" />{{ tr('头图') }}
            </button>
            <button type="button" :aria-pressed="kind === 'title'" @click="choose('title')">
              <AppIcon name="type" :size="16" />{{ tr('标题图') }}
            </button>
          </div>
          <div
            v-else-if="target === 'campaign' && draft.campaign && !selected"
            class="art-modes"
            role="group"
            :aria-label="tr('宣传页生成范围')"
          >
            <button type="button" :aria-pressed="kind === 'campaign'" @click="choose('campaign')">
              {{ tr('整页设计') }}
            </button>
            <button
              type="button"
              :aria-pressed="kind === 'stylesheet'"
              @click="choose('stylesheet')"
            >
              {{ tr('只改 CSS') }}
            </button>
          </div>
          <span v-else-if="isTeaser">{{ tr('预告头图') }}</span>
          <span v-else-if="kind === 'stylesheet'">{{ tr('宣传页样式表') }}</span>
          <span v-else>{{
            kind === 'campaign'
              ? tr('宣传页设计')
              : kind === 'summary'
                ? tr('活动简介')
                : kind === 'title'
                  ? tr('标题图')
                  : tr('活动头图')
          }}</span>
        </header>
        <template v-if="!selected">
          <AiComposer
            class="brief"
            v-model="briefs[kind]"
            :action="task.generate"
            :hint="task.prompt"
            :limit="600"
            :described-by="noticeId"
            :disabled="blocked"
            @collapse="orb?.collapse()"
            @generate="create(kind)"
          />
          <p v-if="problem" class="content-error" role="alert">{{ problem }}</p>
        </template>
        <p v-else-if="pending" role="status" class="working">
          <span class="loading loading-spinner loading-sm" />{{ tr('正在') }}{{ task.generate }}…
        </p>
        <template v-else-if="proposal">
          <label v-if="proposal.kind === 'summary'"
            >{{ tr('简介草稿') }}
            <textarea v-model="proposal.text" class="textarea" rows="4" maxlength="2000" />
          </label>
          <template v-else-if="'design' in proposal">
            <p v-if="proposal.warning" role="status" class="assistant-note">
              {{ proposal.warning }}
            </p>
            <div
              class="story-preview"
              tabindex="0"
              role="region"
              :aria-label="tr('宣传页草稿预览')"
            >
              <CampaignStory
                :design="proposal.design"
                :custom-font="customFont"
                :font-scope="draft.fontScope"
                :title="title"
                :starts-at="startsAt"
                :ends-at="endsAt"
                :banner-url="draft.banner.url"
                :title-image-url="draft.logo.url"
                :title-placement="draft.titlePlacement"
                :title-slots="draft.titleSlots"
                preview
                :action="tr('参加活动')"
              />
            </div>
            <details v-if="proposal.design.css" class="source">
              <summary>{{ tr('查看生成的 CSS') }}</summary>
              <pre>{{ proposal.design.css }}</pre>
            </details>
          </template>
          <div v-else>
            <p role="status">
              {{ showOriginal ? tr('正在查看原图') : tr('上方为生成预览，尚未替换原图。') }}
            </p>
            <p v-if="proposal.warning" role="alert">{{ proposal.warning }}</p>
          </div>
        </template>
        <div class="actions">
          <template v-if="!selected">
            <small :id="noticeId">{{
              tr('标题、类型、主题或曲目、简介和要求将发送给 Google，可能产生费用。')
            }}</small>
          </template>
          <template v-else>
            <button
              v-if="isArt && proposal"
              type="button"
              class="compare"
              @click="showOriginal = !showOriginal"
            >
              {{ showOriginal ? tr('看新图') : tr('对比原图') }}
            </button>
            <UiButton size="md" type="button" class="btn btn-ghost" @click="discard">{{
              pending ? tr('停止等待') : tr('放弃')
            }}</UiButton>
            <UiButton
              v-if="proposal"
              type="button"
              size="md"
              class="btn btn-primary"
              :disabled="blocked || (proposal.kind === 'summary' && !proposal.text.trim())"
              @click="accept"
            >
              <AppIcon name="check" :size="17" />{{ task.apply }}
            </UiButton>
          </template>
        </div>
      </div>
    </template>
  </AiOrb>
  <p v-if="status" role="status" class="assistant-note">{{ status }}</p>
</template>
<style scoped>
.artwork-stage {
  overflow: hidden;
  border-radius: var(--radius-panel);
}
.creative {
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
  font-weight: 400;
  container: creative / inline-size;
}
.creative header,
.actions,
.creative strong,
.art-modes,
.art-modes button,
.working {
  display: flex;
  align-items: center;
  gap: 8px;
}
.creative header,
.actions {
  flex-wrap: wrap;
}
.creative strong {
  font-size: 1rem;
  font-weight: 680;
}
.creative strong svg,
.compare,
.working {
  color: var(--color-primary);
}
.creative header > span {
  opacity: 0.72;
}
.composing .assistant-heading {
  margin-bottom: 2px;
}
.composing .brief {
  margin: 2px 0;
}
.composing:has(.docked) .actions {
  grid-row: 2;
}
.composing:has(.docked) {
  gap: 8px;
}
.composing .actions small {
  text-align: end;
}
@container creative (max-width:370px) {
  .composing .actions small {
    text-align: start;
  }
}
.creative label {
  display: grid;
  gap: 6px;
  min-width: 0;
  font-weight: 600;
}
.creative p,
.assistant-note {
  margin: 0;
}
.creative .textarea {
  font-size: 0.92rem;
  font-weight: 400;
}
.ai-field .creative .btn {
  border-radius: 12px;
  padding-inline: 14px;
  min-height: 42px;
  gap: 7px;
}
.actions {
  justify-content: flex-end;
}
.actions small {
  margin-right: auto;
  font-size: 0.78rem;
  line-height: 1.6;
  flex: 1 1 195px;
  color: color-mix(in srgb, var(--color-base-content) 76%, transparent);
}
.art-modes {
  margin-left: auto;
  background: color-mix(in srgb, var(--color-primary) 9%, transparent);
  gap: 2px;
  padding: 3px;
  border-radius: 12px;
}
.art-modes button,
.compare {
  padding: 0 12px;
  min-height: 36px;
  font-weight: 600;
  cursor: pointer;
  border-radius: 9px;
}
.art-modes button[aria-pressed='true'] {
  background: var(--color-base-100);
  color: var(--color-primary);
  box-shadow: 0 1px 4px #18114218;
}
.compare {
  margin-right: auto;
  padding-inline: 3px;
}
.source summary {
  cursor: pointer;
  font-weight: 600;
  padding-block: 6px;
}
.source pre {
  max-height: 15rem;
  overflow: auto;
  padding: 12px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-base-content) 6%, transparent);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.82rem;
}
.story-preview {
  overflow: auto;
  max-height: clamp(200px, 45dvh, 480px);
  border-radius: 12px;
}
.assistant-note {
  font-size: 0.83rem;
  color: var(--color-primary);
}
@container creative (max-width: 370px) {
  .art-modes {
    width: 100%;
  }
  .art-modes button {
    flex: 1;
    justify-content: center;
    min-height: 40px;
    padding-inline: 4px;
  }
  .actions small {
    flex-basis: 100%;
  }
  .ai-field .creative .btn {
    padding-inline: 10px;
  }
  .creative .textarea {
    font-size: 1rem;
  }
}
</style>
