<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { generate, tasks, type Proposal, type Task } from './eventGeneration';
import { stageArt, type EventDraft } from './eventDraft';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import CampaignStory from '../community/CampaignStory.vue';
import EventBanner from '../community/EventBanner.vue';

const props = defineProps<{
  draft: EventDraft;
  csrf?: string;
  locked: boolean;
  title: string;
  startsAt: string;
  endsAt: string;
  summary: string;
}>();
const emit = defineEmits<{ 'update:summary': [value: string]; reviewing: [value: boolean] }>();
const brief = ref('');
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
  problem.value = '';
  status.value = '';
}
onScopeDispose(() => {
  reset();
  emit('reviewing', false);
});
watch(selected, (v) => emit('reviewing', !!v), { flush: 'sync' });
watch(
  () => [
    props.csrf,
    props.title,
    props.draft.mode,
    props.draft.theme,
    props.draft.songs,
    props.summary,
    props.locked,
  ],
  (next, old) => {
    if (!next.some((v, i) => v !== old[i])) return;
    if (selected.value) {
      reset();
      status.value = '活动信息已更改，请按新内容重新生成。';
    }
  },
);
function discard() {
  const running = pending.value;
  reset();
  status.value = running ? '已停止等待，服务端可能已计费。' : '已放弃草稿，原内容未改动。';
}
async function create(kind: Task) {
  if (props.locked || selected.value) return;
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
      brief.value,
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
        ? '生成等待超时，已保留原稿。'
        : error instanceof Error
          ? error.message
          : '生成失败，请稍后再试。';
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
  } else if (next.kind === 'campaign') props.draft.campaign = next.design;
  else stageArt(next.kind === 'banner' ? props.draft.banner : props.draft.logo, next.file);
  reset();
  status.value = '已应用到活动草稿，保存活动后才会发布。';
}
</script>
<template>
  <section class="creative" aria-labelledby="creative-title">
    <header>
      <AppIcon name="sparkles" :size="24" />
      <div>
        <h3 id="creative-title">AI 创作助手</h3>
        <p>Gemini 写简介、设计宣传页，Nano Banana 绘制头图和标题图。</p>
      </div>
    </header>
    <label class="brief"
      >补充要求（可选）
      <textarea
        v-model="brief"
        class="textarea"
        rows="2"
        maxlength="600"
        :readonly="!!selected"
        placeholder="例如：海上日落、沿海铁道，首屏用蓝紫色，第二段做左右图文"
      />
    </label>
    <div class="task-list">
      <UiButton
        v-for="(task, kind) in tasks"
        size="md"
        :key="kind"
        type="button"
        class="btn"
        :class="selected === kind ? 'btn-primary' : 'btn-outline'"
        :variant="selected === kind ? 'filled' : 'glass'"
        :loading="pending === kind"
        :disabled="locked || !!selected"
        @click="create(kind)"
      >
        <AppIcon :name="task.icon" :size="18" />{{ task.generate }}</UiButton
      >
    </div>
    <p v-if="problem" role="alert" class="content-error">{{ problem }}</p>
    <p v-if="status || pending" role="status">
      {{ pending ? '正在' + tasks[pending].generate + '，请稍候…' : status }}
    </p>
    <template v-if="proposal">
      <label v-if="proposal.kind === 'summary'"
        >简介草稿
        <textarea v-model="proposal.text" class="textarea" rows="4" maxlength="2000" />
      </label>
      <div v-else-if="proposal.kind === 'campaign'" class="story-preview">
        <CampaignStory
          :design="proposal.design"
          :title="title"
          :starts-at="startsAt"
          :ends-at="endsAt"
          :banner-url="draft.banner.url"
          :title-image-url="draft.logo.url"
          preview
          action="参加活动"
        />
      </div>
      <template v-else>
        <EventBanner
          preview
          :banner-url="proposal.kind === 'banner' ? proposal.url : draft.banner.url"
          :title-image-url="proposal.kind === 'title' ? proposal.url : draft.logo.url"
        />
        <p v-if="proposal.warning" role="alert">{{ proposal.warning }}</p>
      </template>
    </template>
    <div class="notice">
      <small>生成时将标题、类型、主题或曲目、简介和补充要求发送至 Google，可能产生费用。</small>
      <div v-if="selected" class="proposal-actions">
        <UiButton
          :key="pending ? 'cancel' : 'discard'"
          type="button"
          class="btn btn-ghost"
          @click="discard"
          >{{ pending ? '停止等待' : '放弃' }}</UiButton
        >
        <UiButton
          v-if="proposal"
          type="button"
          variant="filled"
          class="btn btn-primary"
          :disabled="locked || (proposal.kind === 'summary' && !proposal.text.trim())"
          @click="accept"
          ><AppIcon name="check" :size="18" />{{ tasks[proposal.kind].apply }}</UiButton
        >
      </div>
    </div>
  </section>
</template>
<style scoped>
.creative {
  container: generation / inline-size;
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
  padding: 18px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100));
}
html[data-surface='glass'] .creative {
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
}
.creative header,
.notice,
.proposal-actions {
  display: flex;
  gap: 12px;
  align-items: center;
}
.creative header {
  align-items: flex-start;
}
.creative header svg {
  flex: none;
  color: var(--color-primary);
}
h3,
p {
  margin: 0;
}
h3 {
  font-size: 1.2rem;
  font-weight: 680;
}
.creative header p {
  margin-top: 3px;
  color: color-mix(in srgb, currentColor 78%, transparent);
}
.creative label {
  display: grid;
  gap: 8px;
  font-weight: 650;
  align-items: baseline;
}
.brief {
  grid-template-columns: 130px minmax(0, 1fr);
}
.task-list {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.creative .btn {
  min-height: 42px;
  border-radius: 10px;
  padding-inline: 10px;
  gap: 9px;
}
.task-list .btn-outline {
  background: color-mix(in srgb, var(--color-base-100) 45%, transparent);
}
.creative .task-list .btn-outline:disabled {
  opacity: 1;
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  border-color: var(--surface-border);
}
.task-list .btn-primary:disabled {
  opacity: 1;
  color: var(--color-primary-content);
  background: var(--color-primary);
}
.notice {
  justify-content: space-between;
  flex-wrap: wrap;
}
.notice small {
  font-size: 0.78rem;
  opacity: 0.77;
  flex: 1 1 205px;
}
.proposal-actions {
  margin-inline-start: auto;
}
.story-preview {
  overflow: hidden;
  border-radius: 12px;
}
@container generation (max-width: 612px) {
  .task-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .brief {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 780px) {
  .creative {
    padding: 14px;
    gap: 12px;
  }
  .task-list {
    gap: 8px;
  }
  .creative .btn {
    font-size: 0.85rem;
    padding-inline: 6px;
    gap: 6px;
  }
}
@media (max-width: 400px) {
  .creative {
    padding: 10px;
  }
  .task-list button svg {
    display: none;
  }
}
@container generation (max-width: 285px) {
  .task-list {
    grid-template-columns: minmax(0, 1fr);
  }
  .proposal-actions {
    flex-wrap: wrap;
    gap: 4px;
  }
}
</style>
