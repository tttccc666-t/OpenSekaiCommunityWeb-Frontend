<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { RequestError } from '../../../lib/http';
import { useAccount } from '../../account/useAccount';
import { readReplacement, type Target } from '../../publishing/replacement';
import { fetchArchive, readBoundArchive, requestArchive, type SourceVersion } from './remote';
import Icon from './EditorIcon.vue';
import ReplacementPicker from './ReplacementPicker.vue';
const props = defineProps<{ initialId?: number }>();
const emit = defineEmits<{ close: []; open: [file: File, version: SourceVersion] }>();
const account = useAccount();
const viewer = computed(() => account.session.value?.user?.id);
const login = useRouter().resolve('/login').href;
const input = ref<HTMLInputElement>(),
  box = ref<HTMLElement>();
const target = shallowRef<Target>();
const busy = ref(''),
  problem = ref(''),
  fallback = ref('');
let controller = new AbortController();
function reset() {
  controller.abort();
  controller = new AbortController();
  target.value = undefined;
  fallback.value = problem.value = busy.value = '';
}
watch(
  [viewer, () => account.session.value?.csrf],
  ([uid, csrf]) => {
    reset();
    if (uid && csrf && props.initialId) void select(props.initialId);
  },
  { immediate: true, flush: 'sync' },
);
onBeforeUnmount(() => controller.abort());
onMounted(() => {
  box.value?.focus();
  if (!viewer.value) void account.refresh();
});
async function select(id: number) {
  reset();
  const { signal } = controller;
  busy.value = '核对作品权限…';
  try {
    const { target: info } = await readReplacement(id, viewer.value, signal);
    signal.throwIfAborted();
    target.value = info;
  } catch {
    if (!signal.aborted) problem.value = '无法打开该作品。请确认你有更新权限，或稍后重试。';
  } finally {
    if (!signal.aborted) busy.value = '';
  }
}
async function load(local?: File) {
  const info = target.value,
    uid = viewer.value,
    csrf = account.session.value?.csrf;
  if (!info || !uid || !csrf || busy.value) return;
  const { signal } = controller;
  problem.value = fallback.value = '';
  busy.value = '准备读取…';
  try {
    let file = local;
    if (!file) {
      const progress = (size: number, total: number) => {
        busy.value =
          '读取中 · ' +
          (total ? Math.round((size / total) * 100) + '%' : (size / 1048576).toFixed(1) + ' MB');
      };
      try {
        file = await readBoundArchive(info, csrf, signal, progress);
      } catch (error) {
        signal.throwIfAborted();
        // A permission, version or rate-limit rejection is final. Only a
        // transport or service failure should try the alternate reader.
        if (error instanceof RequestError && error.status >= 400 && error.status < 500) throw error;
        busy.value = '尝试从云端直接读取…';
        const grant = await requestArchive(info.id, csrf, signal);
        try {
          file = await fetchArchive(grant, signal, progress);
        } catch {
          signal.throwIfAborted();
          fallback.value = grant.url;
          problem.value = '暂时无法直接读取。可先下载，再选择同一版本的 ZIP。';
          return;
        }
      }
    }
    const current = await readReplacement(info.id, uid, signal);
    signal.throwIfAborted();
    if (current.target.version !== info.version) {
      reset();
      problem.value = '作品在读取期间有更新，请重新选择。';
      return;
    }
    emit('open', file, { viewer: uid, chartId: info.id, version: info.version });
  } catch (error) {
    if (!signal.aborted)
      problem.value =
        error instanceof RequestError
          ? error.message
          : '无法获取作品资源，请核对账号、权限或稍后重试。';
  } finally {
    if (!signal.aborted) busy.value = '';
  }
}
function pick(e: Event) {
  const el = e.target as HTMLInputElement;
  if (el.files?.[0]) void load(el.files[0]);
  el.value = '';
}
</script>

<template>
  <div class="release-shade" @keydown.stop @keydown.esc.prevent="emit('close')" @drop.prevent.stop>
    <section
      ref="box"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      aria-label="打开我的作品"
      class="release-dialog open-library"
    >
      <header>
        <Icon name="folder" />
        <h2>{{ props.initialId ? '打开站内谱面' : '打开我的作品' }}</h2>
        <button aria-label="关闭作品库" @click="emit('close')"><Icon name="close" /></button>
      </header>
      <div v-if="!viewer" class="release-account">
        <span>登录后可以打开自己的谱面。未登录时请在文件菜单导入本地 ZIP。</span>
        <a :href="login" target="_blank" rel="noopener">登录社区</a>
        <button :disabled="account.pending.value" @click="account.refresh()">我已登录</button>
      </div>
      <template v-else-if="target">
        <strong>#{{ target.id }} · {{ target.title }}</strong>
        <p>{{ target.status === 'draft' ? '私有草稿' : '已发布' }} · 第 {{ target.revision }} 版</p>
        <p v-if="target.editingForOther">
          你正在编辑 {{ target.ownerName }} 的作品。重传成功后将通知作者。
        </p>
        <p>读取原谱包到当前浏览器。仅在确认重传后才会更新站内作品。</p>
        <p v-if="fallback">
          <a :href="fallback" rel="noreferrer" referrerpolicy="no-referrer" target="_blank"
            >下载原谱包（短时有效）</a
          >
        </p>
      </template>
      <ReplacementPicker v-else-if="!busy" @pick="select" />
      <p v-if="problem" role="alert">{{ problem }}</p>
      <p v-if="busy" role="status">{{ busy }}</p>
      <footer v-if="target || busy">
        <button @click="reset">{{ busy ? '取消读取' : '重新选择' }}</button>
        <input ref="input" hidden type="file" accept=".zip" aria-label="作品原包" @change="pick" />
        <button v-if="fallback" :disabled="!!busy" @click="input?.click()">选择本地 ZIP</button>
        <button v-if="target" class="release-primary" :disabled="!!busy" @click="load()">
          {{ fallback ? '重试' : '打开编辑' }}
        </button>
      </footer>
    </section>
  </div>
</template>
<style scoped>
.open-library header {
  margin-bottom: 20px;
}
.open-library strong {
  overflow-wrap: anywhere;
}
.open-library p {
  margin-top: 9px;
}
.open-library footer {
  flex-wrap: wrap;
}
</style>
