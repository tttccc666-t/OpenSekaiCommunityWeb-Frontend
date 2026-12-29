<script setup lang="ts">
import { computed, ref, shallowRef, watch, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { tr } from '../../i18n';
import { useCommunity } from '../community/useCommunity';
import { detailId } from '../community/query';
import UiButton from '../../components/UiButton.vue';
import AppIcon from '../../components/AppIcon.vue';

const props = defineProps<{ file: File | null; locked: boolean }>();
const emit = defineEmits<{ choose: [file: File]; working: [busy: boolean] }>();
const route = useRoute();
const lookup = useCommunity('event');
const list = useCommunity('events');
const open = ref(false);
const eventId = ref(0);
const title = ref('');
const event = computed(() => lookup.result.value?.event);
const tracks = computed(() => event.value?.profile?.tracks ?? []);
const track = computed(() => tracks.value.find((row) => row.title === title.value));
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
function expand() {
  open.value = !open.value;
  if (open.value && !eventId.value && !list.result.value)
    void list.load({ state: 'active', mode: 'limited', per_page: '30' });
}
watch(
  () => [route.query.event, route.query.song] as const,
  ([id, name]) => {
    eventId.value = detailId(id) ?? 0;
    title.value = typeof name === 'string' ? name : '';
    open.value = !!eventId.value;
  },
  { immediate: true },
);
watch(
  eventId,
  (id) => {
    cancel();
    lookup.reset();
    if (id) void lookup.load({ id: String(id) });
  },
  { immediate: true },
);
watch(tracks, (rows) => {
  if (!title.value && rows.length) title.value = rows[0].title;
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
  <div v-if="!locked" class="materials">
    <button class="materials-toggle" type="button" @click="expand" :aria-expanded="open">
      <AppIcon name="music" :size="17" />{{ tr('活动曲目素材') }}
      <strong v-if="output">{{ tr('已带入') }}</strong>
      <AppIcon name="right" :size="16" class="chevron" />
    </button>
    <div v-if="open" class="choices">
      <label v-if="!eventId || list.result.value"
        >{{ tr('限定曲目活动') }}
        <select
          class="select"
          v-model="eventId"
          @change="title = ''"
          :disabled="working || !!output"
        >
          <option :value="0">{{ tr('选择活动') }}</option>
          <option v-for="item in list.result.value?.items" :key="item.id" :value="item.id">
            {{ item.title }}
          </option>
        </select>
      </label>
      <p v-if="list.error.value || lookup.error.value" role="alert">
        {{ lookup.error.value || list.error.value }}
      </p>
      <p v-else-if="lookup.pending.value || list.pending.value">{{ tr('加载中…') }}</p>
      <p v-else-if="!eventId && !list.result.value?.items.length">
        {{ tr('暂无进行中的限定曲目活动。') }}
      </p>
      <template v-if="event">
        <RouterLink :to="{ path: '/event', query: { id: event.id } }">{{ event.title }}</RouterLink>
        <p v-if="!tracks.length">{{ tr('本活动未提供曲目素材，可自备文件。') }}</p>
        <template v-else>
          <label
            >{{ tr('指定曲目') }}
            <select v-model="title" class="select" :disabled="working || !!output">
              <option v-if="!track" value="">{{ tr('选择曲目') }}</option>
              <option v-for="row in tracks" :key="row.title" :value="row.title">
                {{ row.title }}
              </option>
            </select>
          </label>
          <div v-if="track" class="assets">
            <img v-if="track.coverUrl" :src="track.coverUrl" alt="" />
            <label v-if="track.audioUrl"
              ><input type="checkbox" v-model="audio" :disabled="working || !!output" />{{
                tr('指定音频')
              }}</label
            >
            <label v-if="track.coverUrl"
              ><input type="checkbox" v-model="cover" :disabled="working || !!output" />{{
                tr('曲目封面')
              }}</label
            >
          </div>
          <small v-if="!output">{{
            tr(
              '先选 ZIP，再带入。副本会使用指定曲名和勾选的素材，保留谱面、视频和未勾选的自备文件。报名仍需返回活动页。',
            )
          }}</small>
          <p role="status" v-else>
            {{ tr('已带入活动素材。请核对踩音并在上传后返回活动页报名。') }}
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
.materials-toggle,
.assets,
.assets label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.materials-toggle {
  width: 100%;
  cursor: pointer;
  min-height: 44px;
  text-align: start;
  font-weight: 600;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding-block: 6px;
  overflow-wrap: anywhere;
}
.materials-toggle strong {
  font-size: 0.78rem;
  padding: 3px 9px;
  border-radius: 100px;
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
}
.materials-toggle strong,
.choices a {
  color: var(--color-primary);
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
