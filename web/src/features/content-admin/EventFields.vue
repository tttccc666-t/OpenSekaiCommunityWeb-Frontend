<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch, useId, nextTick } from 'vue';
import { chooseArt, clearArt, selectedTracks, type EventDraft } from './eventDraft';
import { chapterSlots, modeLabels, type TitleSlot } from '../community/eventProfile';
import TitlePlacementEditor from './TitlePlacementEditor.vue';
import EventAssistant from './EventAssistant.vue';
import CampaignEditor from './CampaignEditor.vue';
import type { AssistantContext, ReviewTarget } from './eventGeneration';
import EventPolicyFields from './EventPolicyFields.vue';
import EventBanner from '../community/EventBanner.vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import UiField from '../../components/UiField.vue';
import AppIcon from '../../components/AppIcon.vue';
import SafeMarkdown from '../community/SafeMarkdown.vue';
const props = defineProps<AssistantContext>();
const emit = defineEmits<{ 'update:summary': [value: string]; reviewing: [value: boolean] }>();
const preview = ref(false);
const active = ref<ReviewTarget>();
const reviewer = ref<ReviewTarget>();
const summaryId = useId();
const titleTargets = computed<{ id: TitleSlot; label: string }[]>(() => [
  {
    id: 'hero',
    get label() {
      return tr('首屏');
    },
  },
  ...(props.draft.campaign?.sections ?? []).map((part, index) => ({
    id: chapterSlots[index]!,
    label:
      tr('第') +
      ' ' +
      (index + 1) +
      ' ' +
      tr('段') +
      (part.heading.trim() ? ' · ' + part.heading.trim() : ''),
  })),
  {
    id: 'overview',
    get label() {
      return tr('报名信息上方');
    },
  },
  {
    id: 'footer',
    get label() {
      return tr('页尾');
    },
  },
]);
const summaryText = computed({
  get: () => props.summary,
  set: (value: string) => emit('update:summary', value),
});
const host = ref<HTMLElement>();
const tracks = computed(() => selectedTracks(props.draft));
watch(reviewer, (value) => emit('reviewing', !!value), { flush: 'sync' });
async function review() {
  if (!reviewer.value) return;
  active.value = reviewer.value;
  await nextTick();
  const button = host.value?.querySelector<HTMLButtonElement>('.ai-orb[aria-expanded="true"]');
  button?.focus({ preventScroll: true });
  button?.scrollIntoView?.({ block: 'center' });
}
defineExpose({ review });
function select(art: EventDraft['banner'], event: Event) {
  chooseArt(art, event.target as HTMLInputElement);
}
function updateUrl(art: EventDraft['banner'], event: Event) {
  art.reference = (event.target as HTMLInputElement).value.trim();
  art.url = art.reference;
  art.error = '';
}
</script>
<template>
  <div ref="host" class="event-fields">
    <fieldset class="mode-picker" :disabled="draft.hasEntries">
      <legend>{{ tr('活动类型') }}</legend>
      <GlisseControl
        v-if="surfaceStyle === 'glass'"
        kind="segmented"
        v-model="draft.mode"
        :disabled="locked || draft.hasEntries"
        :label="tr('活动类型')"
        :items="Object.entries(modeLabels).map(([value, label]) => ({ value, label }))"
      />
      <div v-else class="mode-options">
        <label
          v-for="(name, mode) in modeLabels"
          :key="mode"
          :class="{ enabled: mode === draft.mode }"
        >
          <input
            v-model="draft.mode"
            type="radio"
            name="event-mode"
            :value="mode"
            class="sr-only"
          />
          <AppIcon
            :name="mode === 'limited' ? 'music' : mode === 'theme' ? 'edit' : 'trophy'"
            :size="18"
          />{{ name }}
        </label>
      </div>
    </fieldset>
    <small v-if="draft.hasEntries" class="content-muted">{{
      tr('已有报名，活动类型及曲目已锁定。')
    }}</small>
    <label class="event-theme" v-if="draft.mode === 'theme'"
      >{{ tr('创作主题') }}
      <UiField
        v-model="draft.theme"
        :label="tr('创作主题')"
        :readonly="draft.hasEntries && draft.hadPolicy"
        required
        :max-length="120"
        :placeholder="tr('例如：夏日海岸，曲目不限')"
      />
    </label>
    <label v-if="draft.mode === 'limited'"
      >{{ tr('指定曲目') }}
      <textarea
        v-model="draft.songs"
        class="textarea"
        required
        rows="3"
        maxlength="2400"
        :readonly="draft.hasEntries"
        :placeholder="tr('每行一首，最多 12 首')"
      />
      <small class="content-muted">{{
        tr(
          '填写谱面包 manifest.json 的 title，每首最多 128 字。广场合并同曲参赛谱面，活动结束后仍保留合集。',
        )
      }}</small>
    </label>
    <section class="track-slots" v-if="tracks.length">
      <h3>{{ tr('曲目素材') }}</h3>
      <p class="content-muted">
        {{ tr('音频和封面均可选。保存后，所有访客可试听、下载，投稿人也可自备。') }}
      </p>
      <small class="content-muted">MP3 / OGG / WAV ≤ 32 MiB · JPG / PNG ≤ 8 MiB</small>
      <div v-for="(row, index) in tracks" :key="row.title" class="track-slot">
        <div class="track-identity">
          <img v-if="row.cover.url" :src="row.cover.url" alt="" />
          <span v-else>{{ String(index + 1).padStart(2, '0') }}</span>
          <b>{{ row.title }}</b>
        </div>
        <div class="track-file" v-for="media in [row.audio, row.cover]" :key="media.kind">
          <div class="image-slot">
            <label class="pick-file">
              <AppIcon name="upload" :size="16" />{{ media.label }}
              <input
                type="file"
                class="sr-only"
                :aria-label="media.label + ' · ' + row.title"
                :accept="media.kind === 'audio' ? '.mp3,.wav,.ogg' : '.jpg,.jpeg,.png'"
                @change="select(media, $event)"
              />
            </label>
            <button
              v-if="media.url"
              type="button"
              :aria-label="tr('移除') + media.label + ' · ' + row.title"
              @click="clearArt(media)"
            >
              <AppIcon name="close" :size="18" />
            </button>
          </div>
          <small class="content-muted" v-if="media.url">{{
            media.file?.name || tr('已保存至云端')
          }}</small>
          <p v-if="media.error" class="content-error" role="alert">{{ media.error }}</p>
        </div>
        <audio
          v-if="row.audio.url"
          :aria-label="tr('试听') + ' · ' + row.title"
          controls
          preload="none"
          :src="row.audio.url"
        />
      </div>
    </section>
    <div class="event-summary">
      <label :for="summaryId">{{ tr('活动简介') }}</label>
      <EventAssistant
        v-bind="props"
        v-model:active="active"
        v-model:reviewer="reviewer"
        target="summary"
        @update:summary="emit('update:summary', $event)"
      >
        <textarea
          :id="summaryId"
          v-model="summaryText"
          class="textarea"
          rows="3"
          maxlength="2000"
          :placeholder="tr('介绍活动，或请 Gemini 起草')"
          required
        />
      </EventAssistant>
    </div>
    <div>
      <b class="visual-title">{{ tr('活动视觉') }}</b>
      <p class="content-muted">
        {{
          tr('建议使用 16:9 宣传头图和透明 PNG 标题图。普通横幅会裁切至约 3:1，每张不超过 10 MiB。')
        }}
      </p>
    </div>
    <fieldset class="title-slots" v-if="draft.logo.url">
      <legend>
        {{ tr('标题图展示位置') }} <small class="content-muted">{{ tr('可多选') }}</small>
      </legend>
      <div class="slot-options">
        <label v-for="target in titleTargets" :key="target.id" :title="target.label">
          <input
            v-model="draft.titleSlots"
            type="checkbox"
            :value="target.id"
            class="checkbox checkbox-xs"
          />
          <span>{{ target.label }}</span>
        </label>
      </div>
      <p
        v-if="!titleTargets.some((target) => draft.titleSlots.includes(target.id))"
        class="content-muted"
      >
        {{ tr('未选择位置，标题图只在活动列表显示。') }}
      </p>
    </fieldset>
    <EventAssistant
      v-bind="props"
      v-model:active="active"
      v-model:reviewer="reviewer"
      target="art"
    />
    <TitlePlacementEditor
      v-if="draft.logo.url && draft.titleSlots.includes('hero')"
      v-model="draft.titlePlacement"
    />
    <template v-for="art in [draft.banner, draft.logo, draft.teaser]" :key="art.kind">
      <template v-if="art.kind === 'teaser'">
        <slot />
        <EventPolicyFields :draft="draft" :locked="locked" :ends-at="endsAt" />
      </template>
      <template v-if="art.kind !== 'teaser' || (draft.mode !== 'open' && draft.policy.revealAt)">
        <div class="image-slot">
          <label v-if="!art.file && !art.reference.startsWith('event:')"
            >{{ art.label }}
            <input
              type="url"
              class="input"
              :value="art.reference"
              maxlength="2048"
              :placeholder="tr('https://… 或选择图片')"
              @input="updateUrl(art, $event)"
            />
          </label>
          <div v-else class="image-ready">
            <b>{{ art.label }}</b
            ><span>{{ art.file?.name || tr('已保存至云端') }}</span>
          </div>
          <label class="pick-file">
            <AppIcon name="upload" :size="16" />{{ art.url ? tr('替换') : tr('选图') }}
            <input
              type="file"
              class="sr-only"
              :aria-label="tr('选择') + art.label"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              @change="select(art, $event)"
            />
          </label>
          <button
            v-if="art.url"
            type="button"
            :aria-label="tr('移除') + art.label"
            @click="clearArt(art)"
          >
            <AppIcon name="close" :size="18" />
          </button>
        </div>
        <p v-if="art.error" class="content-error" role="alert">{{ art.error }}</p>
        <template v-if="art.kind === 'teaser'">
          <small class="content-muted">{{
            tr('公布前使用预告头图，留空显示默认图。公布后自动切换到活动头图。')
          }}</small>
          <EventBanner
            compact
            preview
            :campaign-title="draft.policy.teaserTitle"
            :banner-url="art.url"
          />
        </template>
      </template>
    </template>
    <CampaignEditor v-bind="props" v-model:active="active" v-model:reviewer="reviewer" />
    <label
      >{{ tr('活动规则（可选）') }}
      <textarea
        v-model="draft.rulesMarkdown"
        rows="5"
        class="textarea"
        maxlength="6000"
        :placeholder="tr('可用 Markdown 说明创作要求、评选标准和奖励。')"
      />
    </label>
    <button
      v-if="draft.rulesMarkdown"
      type="button"
      class="rules-toggle"
      :aria-expanded="preview"
      @click="preview = !preview"
    >
      {{ preview ? tr('收起规则预览') : tr('预览规则') }}
    </button>
    <SafeMarkdown v-if="preview && draft.rulesMarkdown" :source="draft.rulesMarkdown" />
  </div>
</template>
<style scoped>
.event-fields {
  display: grid;
  gap: 16px;
  font-size: 0.84rem;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr);
}
.track-slots {
  display: grid;
  gap: 8px;
  min-width: 0;
  container-type: inline-size;
}
.track-slots h3 {
  margin: 0;
  font-size: 1rem;
}
.track-slot {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding: 12px;
  align-items: start;
  border: 1px solid var(--surface-border);
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-primary) 4%, transparent);
}
.track-identity {
  display: flex;
  align-items: center;
  gap: 12px;
  grid-column: 1/-1;
  overflow-wrap: anywhere;
}
.track-identity :is(img, span) {
  width: 52px;
  height: 52px;
  object-fit: cover;
  border-radius: 10px;
  display: grid;
  place-items: center;
  flex: none;
  color: var(--color-primary);
  background: color-mix(in srgb, currentColor 10%, transparent);
  font-weight: 750;
}
.track-slot audio {
  grid-column: 1/-1;
  width: 100%;
  height: 36px;
}
.track-file {
  min-width: 0;
  overflow-wrap: anywhere;
}
.track-slot .image-slot .pick-file {
  padding: 6px;
  white-space: normal;
}
@container (width < 390px) {
  .track-slot {
    grid-template-columns: minmax(0, 1fr);
  }
}
.event-fields label,
.image-ready {
  display: grid;
  font-weight: 600;
  gap: 7px;
  min-width: 0;
}
.title-slots {
  padding: 0;
  border: 0;
  min-width: 0;
}
.title-slots legend {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 9px;
  font-weight: 600;
}
.slot-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.event-fields .slot-options label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 6px 12px;
  cursor: pointer;
  max-width: 100%;
  border: 1px solid var(--surface-border);
  border-radius: 12px;
  font-weight: 500;
}
.slot-options span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.slot-options label:has(:checked) {
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  border-color: color-mix(in srgb, var(--color-primary) 58%, transparent);
}
.slot-options label:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.mode-picker {
  padding: 0;
  min-width: 0;
  border: 0;
}
.mode-options {
  display: grid;
  min-width: 0;
  gap: 6px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.mode-picker legend {
  margin-bottom: 8px;
  font-weight: 600;
}
.event-fields .mode-picker label,
.event-fields .pick-file,
.image-slot button,
.rules-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 42px;
  cursor: pointer;
  border-radius: 12px;
  border: 1px solid var(--surface-border);
}
.mode-picker .enabled,
.event-fields .pick-file,
.rules-toggle {
  background: color-mix(in srgb, var(--color-primary) 11%, transparent);
  color: var(--color-primary);
}
.mode-picker .enabled {
  border-color: currentColor;
}
.event-fields .mode-picker:disabled label {
  cursor: default;
}
.event-fields label:focus-within:has(.sr-only) {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.event-fields .content-muted {
  display: block;
  margin: 0;
  font-weight: 400;
  line-height: 1.65;
}
.event-fields p.content-muted {
  margin-top: 5px;
}
.image-slot {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.image-slot :is(label:first-child, .image-ready) {
  flex: 1;
}
.image-ready span {
  line-height: 42px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  opacity: 0.75;
}
.image-slot .pick-file {
  padding: 0 12px;
}
.image-slot button {
  width: 40px;
}
.rules-toggle {
  justify-self: start;
  padding-inline: 14px;
}
@media (max-width: 560px) {
  .event-fields .mode-picker label {
    flex-direction: column;
    font-size: 0.78rem;
    padding-block: 9px;
  }
}
.visual-title {
  font-size: 1.15rem;
}
@media (min-width: 700px) {
  .event-fields .event-theme {
    grid-template-columns: 118px minmax(0, 1fr);
    align-items: center;
    gap: 10px;
  }
  .event-fields .event-theme,
  .mode-picker legend {
    font-size: 0.94rem;
  }
  .mode-picker legend {
    float: left;
    width: 128px;
    margin-block: 11px 0;
  }
}
</style>
