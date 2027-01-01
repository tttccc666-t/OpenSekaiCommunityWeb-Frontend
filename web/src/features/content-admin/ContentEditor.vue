<script setup lang="ts">
import { tr } from '../../i18n';
import { eventInstant } from '../community/eventPolicy';

import UiField from '../../components/UiField.vue';
import EventFields from './EventFields.vue';
import { useEventDraft } from './eventDraft';
import UiButton from '../../components/UiButton.vue';
import { surfaceStyle } from '../../lib/preferences';

import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import SafeMarkdown from '../community/SafeMarkdown.vue';
import ContentActionIcon from './ContentActionIcon.vue';
import { contentResources, requestKey, type ContentItem, type ContentResource } from './contract';
const props = defineProps<{
  open: boolean;
  csrf?: string;
  resource: ContentResource;
  item: ContentItem | null;
  busy: boolean;
  error: string;
  uncertain: boolean;
}>();
const emit = defineEmits<{
  close: [];
  save: [action: 'save' | 'delete', fields: Record<string, unknown>];
  refresh: [];
}>();
const glass = computed(() => surfaceStyle.value === 'glass');
const dialog = ref<HTMLDialogElement | InstanceType<typeof GlisseSurface>>(),
  preview = ref(false),
  confirmDelete = ref(false),
  confirmed = ref(false);
const key = ref(requestKey()),
  deleteKey = ref(requestKey());
const draft = reactive({
  title: '',
  bodyMarkdown: '',
  summary: '',
  startsAt: '',
  endsAt: '',
  resultsMarkdown: '',
  name: '',
  url: '',
  description: '',
  sortOrder: 0,
  visible: true,
  displayText: '',
  avatarUrl: '',
});
const label = computed(() => contentResources.find((item) => item.key === props.resource)!.label);
const markdown = computed(() =>
  props.resource === 'announcements' ? draft.bodyMarkdown : draft.resultsMarkdown,
);
const {
  settings,
  mediaError,
  uploading,
  reset,
  prepare,
  cancelUpload,
  fields: eventFields,
} = useEventDraft();
const reviewing = ref(false);
const eventForm = ref<InstanceType<typeof EventFields>>();
const saving = computed(() => props.busy || uploading.value);
const invalidRegistration = computed(
  () =>
    props.resource === 'events' &&
    !!settings.registrationOpensAt &&
    !!draft.startsAt &&
    !(eventInstant(settings.registrationOpensAt) < eventInstant(draft.startsAt)),
);
const invalidReveal = computed(
  () =>
    props.resource === 'events' &&
    settings.mode !== 'open' &&
    !!draft.endsAt &&
    [settings.policy.revealAt, settings.mode === 'limited' && settings.policy.songsRevealAt].some(
      (time) => !!time && !(eventInstant(time) < eventInstant(draft.endsAt)),
    ),
);
const locked = computed(() => saving.value || props.uncertain);
watch(
  settings,
  () => {
    if (!props.uncertain) key.value = requestKey();
  },
  { deep: true, flush: 'sync' },
);
function nativeDialog() {
  return dialog.value instanceof HTMLDialogElement ? dialog.value : undefined;
}
let previousOverflow = '';
let nativeScrollLocked = false;
function restoreNativeScroll() {
  if (!nativeScrollLocked) return;
  document.body.style.overflow = previousOverflow;
  nativeScrollLocked = false;
}
watch(
  draft,
  () => {
    if (!props.uncertain) key.value = requestKey();
  },
  { deep: true },
);
watch(
  () => props.open,
  async (open) => {
    reviewing.value = false;
    reset(open && props.item && 'startsAt' in props.item ? props.item : undefined);
    if (!open) {
      nativeDialog()?.close();
      return;
    }
    Object.assign(
      draft,
      {
        title: '',
        bodyMarkdown: '',
        summary: '',
        startsAt: '',
        endsAt: '',
        resultsMarkdown: '',
        name: '',
        url: '',
        description: '',
        sortOrder: 0,
        visible: true,
        displayText: '',
        avatarUrl: '',
      },
      props.item ?? {},
    );
    draft.startsAt = draft.startsAt.replace(' ', 'T');
    draft.endsAt = draft.endsAt.replace(' ', 'T');
    preview.value = false;
    confirmDelete.value = false;
    confirmed.value = false;
    key.value = requestKey();
    deleteKey.value = requestKey();
    await nextTick();
    if (glass.value || !props.open || nativeDialog()?.open) return;
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    nativeScrollLocked = true;
    nativeDialog()?.showModal();
  },
);
function closed() {
  restoreNativeScroll();
  emit('close');
}
function closeEditor() {
  if (saving.value) return;
  if (glass.value) emit('close');
  else nativeDialog()?.close();
}
onBeforeUnmount(() => {
  if (nativeDialog()?.open) {
    nativeDialog()?.close();
  }
  restoreNativeScroll();
});
async function submit() {
  if (reviewing.value || saving.value || invalidRegistration.value || invalidReveal.value) return;
  if (props.resource === 'events' && !(await prepare(props.csrf))) return;
  if (!props.open || saving.value) return;
  const fields =
    props.resource === 'announcements'
      ? { title: draft.title, bodyMarkdown: draft.bodyMarkdown }
      : props.resource === 'events'
        ? {
            title: draft.title,
            summary: draft.summary,
            startsAt: draft.startsAt,
            endsAt: draft.endsAt,
            resultsMarkdown: draft.resultsMarkdown,
            ...eventFields(),
          }
        : props.resource === 'friends'
          ? {
              name: draft.name,
              url: draft.url,
              description: draft.description,
              sortOrder: draft.sortOrder,
              visible: draft.visible,
            }
          : {
              name: draft.name,
              displayText: draft.displayText,
              avatarUrl: draft.avatarUrl,
              sortOrder: draft.sortOrder,
              visible: draft.visible,
            };
  emit('save', 'save', {
    id: props.item?.id ?? null,
    version: props.item?.version ?? null,
    requestId: key.value,
    ...fields,
  });
}
function remove() {
  if (!props.item || saving.value || reviewing.value || !confirmed.value) return;
  emit('save', 'delete', {
    id: props.item.id,
    version: props.item.version,
    requestId: deleteKey.value,
  });
}
</script>
<template>
  <component
    :is="glass ? GlisseSurface : 'dialog'"
    ref="dialog"
    :class="[
      glass ? 'content-glass-editor' : 'content-editor',
      { 'editing-event': resource === 'events' },
    ]"
    v-bind="
      glass
        ? {
            kind: 'modal',
            open,
            label: `${item ? tr('编辑') : tr('新建')}${label}`,
            closeButton: false,
            dismissible: !saving,
          }
        : {}
    "
    @update:open="(value: boolean) => !value && closeEditor()"
    :aria-labelledby="glass ? undefined : 'content-editor-title'"
    @close="closed"
    @cancel="saving && $event.preventDefault()"
  >
    <header class="content-editor-heading">
      <div>
        <h2 id="content-editor-title">{{ item ? tr('编辑') : tr('新建') }}{{ label }}</h2>
        <p class="content-muted">
          {{
            item
              ? tr('记录 #{0}，保存前会检查内容版本。', item.id)
              : tr('保存后将按当前展示设置发布。')
          }}
        </p>
      </div>
      <UiButton
        class="btn btn-ghost btn-square"
        :aria-label="tr('关闭内容编辑')"
        type="button"
        :disabled="saving"
        @click="closeEditor"
      >
        <AppIcon name="close" />
      </UiButton>
    </header>
    <p v-if="error" class="content-error" role="alert">{{ error }}</p>
    <form @submit.prevent="submit">
      <fieldset class="content-editor-fields" :disabled="locked">
        <template v-if="resource === 'announcements' || resource === 'events'">
          <label class="content-title"
            >{{ resource === 'events' ? tr('活动标题') : tr('标题')
            }}<UiField
              v-model="draft.title"
              :label="resource === 'events' ? tr('活动标题') : tr('标题')"
              :max-length="120"
              required
          /></label>
          <EventFields
            ref="eventForm"
            v-if="resource === 'events' && open"
            :draft="settings"
            :title="draft.title"
            :starts-at="draft.startsAt"
            :ends-at="draft.endsAt"
            :locked="locked"
            :csrf="csrf"
            v-model:summary="draft.summary"
            @reviewing="reviewing = $event"
          >
            <label>
              {{ tr('报名开放时间（可选）') }}
              <UiField
                v-model="settings.registrationOpensAt"
                :label="tr('报名开放时间（可选）')"
                type="datetime-local"
                :step="1"
                :readonly="settings.registrationCount > 0"
              />
            </label>
            <p v-if="invalidRegistration" class="content-error" role="alert">
              {{ tr('报名开放时间必须早于活动开始时间') }}
            </p>
            <p v-else class="content-muted">
              {{
                settings.registrationCount
                  ? tr('已有 {0} 人提前报名，报名和开始时间已锁定。', settings.registrationCount)
                  : tr('留空则不开放提前报名。提前报名无需谱面，不会提前开放投稿。')
              }}
            </p>
            <div class="content-field-pair">
              <label
                >{{ tr('开始时间')
                }}<UiField
                  v-model="draft.startsAt"
                  :label="tr('开始时间')"
                  :readonly="
                    settings.registrationCount > 0 || (settings.hasEntries && settings.hadPolicy)
                  "
                  type="datetime-local"
                  :step="1"
                  required /></label
              ><label
                >{{ tr('结束时间')
                }}<UiField
                  v-model="draft.endsAt"
                  :label="tr('结束时间')"
                  :readonly="settings.hasEntries && settings.hadPolicy"
                  type="datetime-local"
                  :step="1"
                  required
              /></label>
            </div>
            <p class="content-muted">
              {{ tr('时间以北京时间（UTC+8）保存。活动结束前不会向成员展示结果。') }}
            </p>
          </EventFields>
          <div class="content-markdown-toolbar">
            <b>{{ resource === 'announcements' ? tr('公告正文') : tr('活动结果（可选）') }}</b
            ><UiButton
              class="btn btn-ghost"
              type="button"
              :aria-pressed="preview"
              @click="preview = !preview"
            >
              <ContentActionIcon v-if="preview" name="edit" /><AppIcon
                v-else
                name="eye"
                :size="17"
              />{{ preview ? tr('继续编辑') : tr('预览 Markdown') }}
            </UiButton>
          </div>
          <div v-if="preview" class="content-markdown-preview">
            <SafeMarkdown v-if="markdown.trim()" :source="markdown" />
            <p v-else class="content-muted">{{ tr('填写正文后即可预览。') }}</p>
          </div>
          <label v-else class="content-markdown-label"
            ><span class="sr-only">{{
              resource === 'announcements' ? tr('公告正文') : tr('活动结果')
            }}</span
            ><textarea
              v-if="resource === 'announcements'"
              v-model="draft.bodyMarkdown"
              class="textarea content-markdown-input"
              maxlength="12000"
              rows="12"
              required
            /><textarea
              v-else
              v-model="draft.resultsMarkdown"
              class="textarea content-markdown-input"
              maxlength="12000"
              rows="10"
            />
          </label>
          <small class="content-muted"
            >{{ markdown.length }} {{ tr('/ 12000 · 支持标题、表格、列表和代码块。') }}</small
          >
        </template>
        <template v-else>
          <label
            >{{ tr('名称') }}<input v-model="draft.name" class="input" maxlength="80" required
          /></label>
          <template v-if="resource === 'friends'"
            ><label
              >{{ tr('网站地址')
              }}<input
                v-model="draft.url"
                class="input"
                type="url"
                maxlength="2048"
                placeholder="https://"
                required /></label
            ><label
              >{{ tr('简介')
              }}<textarea
                v-model="draft.description"
                class="textarea"
                maxlength="300"
                rows="4"
              /></label
          ></template>
          <template v-else
            ><label
              >{{ tr('致谢文字')
              }}<textarea
                v-model="draft.displayText"
                class="textarea"
                maxlength="300"
                rows="4"
              /></label
            ><label
              >{{ tr('头像地址（可选）')
              }}<input
                v-model="draft.avatarUrl"
                class="input"
                maxlength="4096"
                :placeholder="tr('HTTPS 图片地址或本站路径')" /></label
          ></template>
          <div class="content-field-pair">
            <label
              >{{ tr('排序')
              }}<input
                v-model.number="draft.sortOrder"
                class="input"
                type="number"
                min="0"
                max="9999"
                step="1"
                required
              /><small class="content-muted">{{ tr('数值越小，展示越靠前。') }}</small></label
            ><label class="content-visible-switch"
              ><input
                v-model="draft.visible"
                class="toggle toggle-primary"
                type="checkbox"
              /><span>{{ tr('在公开页面展示') }}</span></label
            >
          </div>
        </template>
      </fieldset>
      <section v-if="confirmDelete && item" class="content-delete-confirm">
        <h3>{{ tr('删除此') }}{{ label }}？</h3>
        <p>
          {{
            resource === 'friends'
              ? tr('友链将移出公开页面和当前列表。')
              : resource === 'events'
                ? tr('活动及其报名记录将删除，无法撤销。')
                : tr('此记录将被删除，无法撤销。')
          }}
        </p>
        <label
          ><input v-model="confirmed" class="checkbox" type="checkbox" :disabled="saving" />{{
            tr('我确认删除此记录')
          }}</label
        >
        <div class="content-actions">
          <UiButton
            class="btn btn-ghost"
            type="button"
            :disabled="saving"
            @click="confirmDelete = false"
          >
            {{ tr('返回编辑') }}</UiButton
          ><UiButton
            class="btn btn-error"
            destructive
            type="button"
            :disabled="saving || reviewing || !confirmed"
            @click="remove"
          >
            {{ tr('确认删除') }}
          </UiButton>
        </div>
      </section>
      <p v-if="mediaError" class="content-error" role="alert">{{ mediaError }}</p>
      <footer class="content-editor-footer">
        <UiButton
          type="button"
          v-if="reviewing"
          class="btn btn-ghost"
          size="md"
          @click="eventForm?.review()"
          ><AppIcon name="sparkles" :size="16" />{{ tr('查看 AI 草稿') }}</UiButton
        >
        <UiButton
          v-if="item && !confirmDelete"
          class="btn btn-ghost content-danger"
          type="button"
          :disabled="locked || reviewing"
          @click="confirmDelete = true"
        >
          <ContentActionIcon name="trash" />{{ tr('删除') }}</UiButton
        ><span class="content-editor-spacer" /><UiButton
          v-if="uncertain"
          class="btn btn-ghost"
          type="button"
          :disabled="saving"
          @click="emit('refresh')"
        >
          {{ tr('刷新确认') }}</UiButton
        ><UiButton
          v-else
          class="btn btn-ghost"
          type="button"
          :disabled="busy"
          @click="uploading ? cancelUpload() : closeEditor()"
        >
          {{ uploading ? tr('停止上传') : tr('取消') }}</UiButton
        ><UiButton
          variant="filled"
          v-if="!confirmDelete"
          class="btn btn-primary"
          type="submit"
          :disabled="saving || reviewing || invalidRegistration || invalidReveal"
          :loading="saving"
        >
          <span
            v-if="saving && surfaceStyle !== 'glass'"
            class="loading loading-spinner loading-xs"
          /><AppIcon v-else name="check" :size="18" />{{
            uploading
              ? tr('正在上传图片')
              : busy
                ? tr('正在保存')
                : uncertain
                  ? tr('重试原提交')
                  : tr('保存内容')
          }}
        </UiButton>
      </footer>
    </form>
  </component>
</template>
