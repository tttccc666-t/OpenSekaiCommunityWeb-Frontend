<script setup lang="ts">
import { tr } from '../../../i18n';

// SPDX-License-Identifier: AGPL-3.0-only
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { checkNote, mirrorNote, moveNote, type Note } from './model';
import { editorRows, useEditorOwner } from './useDrafts';
import Icon from './EditorIcon.vue';

type Preset = { id: string; name: string; notes: Note[] };
const props = defineProps<{ selection: Note[] }>();
const emit = defineEmits<{ insert: [notes: Note[]]; error: [error: unknown] }>();
const owner = useEditorOwner();
const rows = shallowRef<Preset[]>([]);
const input = ref<HTMLInputElement>(),
  query = ref(''),
  name = ref(''),
  editing = ref('');
const loading = ref(false),
  available = ref(false);
const matches = computed(() =>
  rows.value.filter((row) => row.name.toLowerCase().includes(query.value.trim().toLowerCase())),
);
let serial = 0;
function valid(p: Preset) {
  try {
    return (
      p &&
      typeof p.name === 'string' &&
      typeof p.id === 'string' &&
      Array.isArray(p.notes) &&
      p.notes.length <= 4096 &&
      p.notes.length > 0 &&
      p.notes.every(checkNote)
    );
  } catch {
    return false;
  }
}
async function sync(update?: (items: Preset[]) => Preset[]) {
  if (!owner.value) return false;
  const seq = ++serial;
  loading.value = true;
  try {
    const list = await editorRows<Preset>('presets:' + owner.value, update);
    if (seq !== serial) return false;
    rows.value = list.filter(valid);
    available.value = true;
    return true;
  } catch {
    if (seq === serial) emit('error', tr('无法读写预设库，请检查浏览器存储空间。'));
    return false;
  } finally {
    if (seq === serial) loading.value = false;
  }
}
watch(
  owner,
  () => {
    serial++;
    rows.value = [];
    available.value = false;
    editing.value = query.value = '';
    void sync();
  },
  { immediate: true },
);
function edit(row?: Preset) {
  if (!row && !props.selection.length) {
    emit('error', tr('请先选择要保存的音符。'));
    return;
  }
  if (!row && props.selection.length > 4096) {
    emit('error', tr('每个预设最多可以保存 4096 个音符。'));
    return;
  }
  editing.value = row?.id || 'new';
  name.value = row?.name || '';
  void nextTick(() => input.value?.focus());
}
defineExpose({ edit });
async function save() {
  const title = name.value.trim(),
    id = editing.value;
  if (!title || !id || loading.value || !available.value) return;
  if (id === 'new' && rows.value.length >= 48) {
    emit('error', tr('本地预设已满，请先移除一个预设。'));
    return;
  }
  if (id === 'new' && !props.selection.length) {
    emit('error', tr('请先选择要保存的音符。'));
    return;
  }
  const delta = -(props.selection[0]?.tick ?? 0);
  const notes = id === 'new' ? props.selection.map((n) => moveNote(n, delta, 0)) : [];
  if (
    await sync((items) => {
      if (id !== 'new') return items.map((p) => (p.id === id ? { ...p, name: title } : p));
      if (items.length >= 48 || !notes.length || notes.length > 4096) throw Error();
      return [
        { name: title, id: crypto.randomUUID?.() ?? Date.now().toString(36), notes },
        ...items,
      ];
    })
  ) {
    editing.value = query.value = '';
  }
}
function remove(row: Preset) {
  if (window.confirm(tr('移除预设「') + row.name + tr('」？已放置的音符不会受影响。')))
    void sync((list) => list.filter((p) => p.id !== row.id));
}
</script>

<template>
  <div class="pulse-pane pulse-presets">
    <form v-if="editing" @submit.prevent="save" @keydown.esc.stop.prevent="editing = ''">
      <input
        ref="input"
        maxlength="40"
        v-model="name"
        :placeholder="tr('预设名称')"
        :aria-label="tr('预设名称')"
        required
      />
      <button type="submit" :disabled="!name.trim() || loading || !available">
        {{ tr('保存预设') }}
      </button>
      <button type="button" @click="editing = ''">{{ tr('取消') }}</button>
    </form>
    <div v-else>
      <input
        v-if="rows.length"
        type="search"
        v-model="query"
        :placeholder="tr('搜索预设')"
        :aria-label="tr('搜索预设')"
      />
      <button :disabled="!selection.length || loading || !available" @click="edit()">
        <Icon name="plus" />{{ tr('从选中音符创建') }}
      </button>
    </div>
    <p v-if="!available">{{ loading ? tr('正在读取…') : tr('本地预设不可用') }}</p>
    <p v-else-if="!matches.length && query">{{ tr('未找到符合条件的预设。') }}</p>
    <p v-else>{{ rows.length }} {{ tr('/ 48 · 保存在此浏览器，点击插入到播放线。') }}</p>
    <div v-for="row in matches" :key="row.id">
      <button @click="emit('insert', row.notes)" :title="row.name">
        <span>{{ row.name }}</span
        ><small>{{ row.notes.length }} {{ tr('键') }}</small>
      </button>
      <button
        :aria-label="tr('镜像插入')"
        :title="tr('镜像插入')"
        @click="emit('insert', row.notes.map(mirrorNote))"
      >
        <Icon name="mirror" />
      </button>
      <button :aria-label="tr('重命名预设')" :title="tr('重命名')" @click="edit(row)">
        <Icon name="sliders" />
      </button>
      <button
        :aria-label="tr('删除预设')"
        :title="tr('删除预设')"
        :disabled="loading"
        @click="remove(row)"
      >
        <Icon name="delete" />
      </button>
    </div>
  </div>
</template>
<style scoped>
.pulse-presets form {
  display: flex;
  gap: 4px;
}
.pulse-presets input {
  flex: 1;
  width: 0;
  min-width: 0;
}
.pulse-presets button:first-child {
  min-width: 0;
}
.pulse-presets button span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  text-align: left;
}
.pulse-presets button small {
  color: #a6b8c9;
}
</style>
