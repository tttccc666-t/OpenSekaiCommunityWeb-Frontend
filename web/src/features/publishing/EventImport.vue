<script setup lang="ts">
import { computed, ref, shallowRef, watch, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { tr } from '../../i18n';
import { useCommunity } from '../community/useCommunity';
import { detailId } from '../community/query';
import UiButton from '../../components/UiButton.vue';
import AppIcon from '../../components/AppIcon.vue';

import UiCheckbox from '../../components/UiCheckbox.vue';
import UiSelect from '../../components/UiSelect.vue';
import type { EventSelection } from './contract';

const audio = ref(false),
  cover = ref(false),
  error = ref('');
const working = ref(false);
const original = shallowRef<File>();
const output = shallowRef<File>();
let current: AbortController | undefined;
function cancel() {
  current?.abort();
  current = undefined;
  working.value = false;
  emit('working', false);
}
const selection = defineModel<EventSelection | null>({ default: null });
const props = defineProps<{
  file: File | null;
  locked: boolean;
  editor?: boolean;
  ownerId?: number;
}>();
const emit = defineEmits<{ choose: [file: File]; working: [busy: boolean] }>();
const route = useRoute();
const lookup = useCommunity('event');
const list = useCommunity('events');
const open = ref(false);
const eventId = ref('');
const title = ref('');
const consent = ref(false);
const event = computed(() =>
  lookup.result.value?.event.id === Number(eventId.value) ? lookup.result.value.event : undefined,
);
const options = computed(() => {
  const available: Record<string, string> = { '': tr('不参加活动') };
  if (eventId.value)
    available[eventId.value] = event.value?.title ?? tr('活动 #{0}', eventId.value);
  for (const item of list.result.value?.items ?? [])
    if (item.phase === 'active' && !item.concealed && item.submissionVersion)
      available[String(item.id)] = item.title;
  return available;
});
function fetchList(page = 1) {
  void list.load({ state: 'active', per_page: '30', page: String(page) });
}
function expand() {
  open.value = !open.value;
  if (open.value && !list.result.value && !list.pending.value) fetchList();
}
function reload() {
  cancel();
  lookup.reset();
  consent.value = false;
  if (eventId.value) void lookup.load({ id: eventId.value });
}
watch(
  () =>
    [
      props.editor ? undefined : route?.query.event,
      props.editor ? undefined : route?.query.song,
      props.ownerId,
    ] as const,
  ([id, name]) => {
    consent.value = false;
    eventId.value = String(detailId(id) ?? '');
    title.value = typeof name === 'string' ? name : '';
    open.value = !!eventId.value;
  },
  { immediate: true },
);
watch(eventId, reload, { immediate: true });
watch([() => props.file, () => event.value?.submissionVersion], () => {
  consent.value = false;
});
const eligible = computed(
  () =>
    !!event.value?.submissionVersion &&
    event.value.phase === 'active' &&
    !event.value.concealed &&
    !lookup.pending.value &&
    !lookup.error.value,
);
watch(
  [eventId, event, eligible, consent],
  () => {
    const sealed = !!event.value?.policy?.sealed;
    selection.value = eventId.value
      ? {
          eventId: Number(eventId.value),
          eventVersion: event.value?.submissionVersion,
          sealed,
          ready: eligible.value && (!sealed || consent.value),
        }
      : null;
  },
  { immediate: true, flush: 'sync' },
);
const tracks = computed(() => event.value?.profile?.tracks ?? []);
const track = computed(() => tracks.value.find((row) => row.title === title.value));
watch(tracks, (rows) => {
  if (rows.length && !rows.some((row) => row.title === title.value)) title.value = rows[0].title;
});
watch(track, (next) => {
  cancel();
  error.value = '';
  audio.value = !!next?.audioUrl;
  cover.value = !!next?.coverUrl;
});
watch(
  () => props.file,
  (f) => {
    if (f !== output.value) {
      cancel();
      original.value = output.value = undefined;
      error.value = '';
    }
  },
);
onBeforeUnmount(cancel);
async function apply() {
  if (!track.value || !props.file || props.locked || working.value) return;
  const source = original.value ?? props.file;
  const task = new AbortController();
  current = task;
  working.value = true;
  emit('working', true);
  error.value = '';
  const timer = setTimeout(() => task.abort(), 120000);
  try {
    const { eventPackage } = await import('./eventPackage');
    const file = await eventPackage(
      source,
      track.value,
      { audio: audio.value, cover: cover.value },
      task.signal,
    );
    if (task.signal.aborted || current !== task || props.locked) return;
    original.value = source;
    output.value = file;
    emit('choose', file);
  } catch (e) {
    if (current === task)
      error.value = task.signal.aborted
        ? tr('操作超时，请重试。')
        : e instanceof Error
          ? e.message
          : tr('活动素材不可用');
  } finally {
    clearTimeout(timer);
    if (current === task) cancel();
  }
}
</script>
<template>
  <div v-show="!locked" class="materials">
    <UiButton
      v-if="!eventId"
      class="btn btn-ghost"
      type="button"
      :aria-expanded="open"
      @click="expand"
    >
      <AppIcon name="trophy" :size="17" />{{ tr('同时参加活动') }} <span>{{ tr('可选') }}</span>
      <AppIcon name="right" :size="16" class="chevron" />
    </UiButton>
    <div v-if="open || eventId" class="choices">
      <label
        >{{ tr('投稿活动') }}
        <UiSelect
          v-model="eventId"
          :options="options"
          :label="tr('投稿活动')"
          @change="
            title = '';
            if (!list.result.value) fetchList();
          "
          :disabled="working || !!output"
        />
      </label>
      <div v-if="list.result.value && list.result.value.pages > 1" class="assets">
        <UiButton
          type="button"
          class="btn btn-sm"
          :disabled="list.pending.value || list.result.value.page === 1"
          @click="fetchList(list.result.value.page - 1)"
          >{{ tr('上一页') }}</UiButton
        >
        {{ list.result.value.page }} / {{ list.result.value.pages }}
        <UiButton
          type="button"
          class="btn btn-sm"
          :disabled="list.pending.value || list.result.value.page === list.result.value.pages"
          @click="fetchList(list.result.value.page + 1)"
          >{{ tr('下一页') }}</UiButton
        >
      </div>
      <p v-if="list.error.value || lookup.error.value" role="alert">
        {{ lookup.error.value || list.error.value }}
        <UiButton
          type="button"
          class="btn btn-sm"
          @click="lookup.error.value ? reload() : fetchList()"
          >{{ tr('重试') }}</UiButton
        >
      </p>
      <p v-else-if="lookup.pending.value || list.pending.value">{{ tr('加载中…') }}</p>
      <p v-else-if="!eventId && Object.keys(options).length === 1">
        {{ tr('暂无可报名的活动。') }}
      </p>
      <template v-if="event">
        <RouterLink :to="{ path: '/event', query: { id: event.id } }" target="_blank" rel="noopener"
          >{{ event.title }} · {{ tr('查看规则') }}</RouterLink
        >
        <p v-if="!eligible" role="alert">
          {{ tr('当前活动暂不可报名。请更换活动，或选择“不参加活动”后单独发布。') }}
        </p>
        <template v-else>
          <small
            >{{ tr('上传处理成功即完成报名，请在 {0}（北京时间）前完成。', event.endsAt) }}
            <span v-if="event.policy?.entryLimit">{{
              tr('每人限投 {0} 份', event.policy.entryLimit)
            }}</span>
          </small>
          <p v-if="event.profile?.mode === 'theme'">
            {{ tr('创作主题') }} · {{ event.profile.theme }}
          </p>
          <p v-if="event.profile?.mode === 'limited'">
            {{ tr('谱面包曲名须匹配：') }}{{ event.profile.songs.join(' / ') }}
          </p>
          <label v-if="event.policy?.sealed" class="seal-check">
            <UiCheckbox v-model="consent" :label="tr('同意截止自动公开')" :disabled="working" />
            <span>{{
              tr('我同意截止时自动公开。此前仅作者、已接受的共创成员及有权限的管理可查看。')
            }}</span>
          </label>
        </template>
        <template v-if="!editor && tracks.length && eligible">
          <label
            >{{ tr('指定曲目') }}
            <UiSelect
              v-model="title"
              :label="tr('指定曲目')"
              :options="Object.fromEntries(tracks.map((row) => [row.title, row.title]))"
              :placeholder="track ? undefined : tr('选择曲目')"
              :disabled="working || !!output"
            />
          </label>
          <div v-if="track" class="assets">
            <img v-if="track.coverUrl" :src="track.coverUrl" alt="" />
            <label v-if="track.audioUrl"
              ><UiCheckbox
                :label="tr('指定音频')"
                v-model="audio"
                :disabled="working || !!output"
              />{{ tr('指定音频') }}</label
            >
            <label v-if="track.coverUrl"
              ><UiCheckbox
                :label="tr('曲目封面')"
                v-model="cover"
                :disabled="working || !!output"
              />{{ tr('曲目封面') }}</label
            >
          </div>
          <small v-if="!output">{{
            tr(
              '先选 ZIP，再带入。副本会使用指定曲名和勾选的素材，保留谱面、视频和未勾选的自备文件。不带入则使用原文件。',
            )
          }}</small>
          <p role="status" v-else>
            {{ tr('已带入活动素材。请核对踩音，上传成功后自动报名。') }}
          </p>
          <UiButton
            v-if="output && original"
            class="btn btn-outline"
            type="button"
            @click="emit('choose', original)"
            >{{ tr('撤销，恢复原文件') }}</UiButton
          >
          <UiButton v-else-if="working" class="btn btn-ghost" type="button" @click="cancel">{{
            tr('取消')
          }}</UiButton>
          <UiButton
            v-else
            class="btn btn-primary"
            type="button"
            :disabled="!file || !track || !(audio || cover)"
            @click="apply"
            >{{ tr('带入活动素材') }}</UiButton
          >
          <p v-if="error" role="alert">{{ error }}</p>
        </template>
      </template>
    </div>
  </div>
</template>
<style scoped>
.materials {
  color: var(--color-base-content);
  border-block: 1px solid var(--surface-border);
  padding-block: 4px;
}
.assets,
.assets label,
.seal-check {
  display: flex;
  gap: 8px;
  align-items: center;
}
.seal-check {
  cursor: pointer;
  line-height: 1.6;
  font-size: 0.9rem;
  font-weight: 600;
}
.seal-check > input {
  width: 18px;
  height: 18px;
  accent-color: var(--color-primary);
  flex: none;
}
.choices a {
  color: var(--color-primary);
  font-weight: 600;
}
.chevron {
  margin-inline-start: auto;
  transform: rotate(90deg);
}
button[aria-expanded='true'] .chevron {
  transform: rotate(-90deg);
}
.choices {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  padding-block: 8px 14px;
  overflow-wrap: anywhere;
}
.choices p {
  margin: 0;
}
.choices select {
  display: block;
  width: 100%;
  max-width: none;
  margin-top: 6px;
}
.assets {
  flex-wrap: wrap;
  gap: 12px 18px;
}
.assets img {
  width: 54px;
  height: 54px;
  object-fit: cover;
  border-radius: 10px;
}
.assets input[type='checkbox'] {
  width: 18px;
  height: 18px;
  flex: none;
  accent-color: var(--color-primary);
}
.choices small {
  opacity: 0.8;
  line-height: 1.65;
}
.choices [role='alert'] {
  color: var(--color-error);
}
</style>
