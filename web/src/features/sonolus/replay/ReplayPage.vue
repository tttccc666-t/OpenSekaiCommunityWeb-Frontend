<script setup lang="ts">
import { onBeforeUnmount, shallowRef, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { tr } from '../../../i18n';
import { RequestError } from '../../../lib/http';
import { useAccount } from '../../account/useAccount';
import { loadReplay, type ReplayData } from './decode';
import AppIcon from '../../../components/AppIcon.vue';
import ReplayPlayer from './ReplayPlayer.vue';
import ReplayShare from './ReplayShare.vue';

const route = useRoute();
const account = useAccount();
const target = route.query.replay;
const name =
  target === 'share'
    ? 'share-' + route.hash.slice(1)
    : typeof target === 'string' && target.startsWith('own-')
      ? target
      : null;
const run = shallowRef<ReplayData>();
const problem = ref(''),
  login = ref(false);
const shareKey = ref<string | null>(null);
const back = '/account#sonolus';
let controller: AbortController | undefined;
async function open() {
  controller?.abort();
  const current = new AbortController();
  controller = current;
  run.value = undefined;
  problem.value = '';
  login.value = false;
  try {
    const result = await loadReplay(name, current.signal);
    if (!current.signal.aborted) {
      run.value = result;
      shareKey.value = result.shareKey;
    }
  } catch (e) {
    if (current.signal.aborted) return;
    login.value = e instanceof RequestError && e.status === 401;
    problem.value =
      e instanceof RequestError ? e.message : tr('这份回放无法解析，请尝试在 Sonolus 中查看。');
  }
}
watch(
  () => account.session.value?.user?.id,
  () => void open(),
  { immediate: true },
);
onBeforeUnmount(() => controller?.abort());
</script>
<template>
  <section class="replay-app" :aria-label="tr('回放复盘')">
    <header class="replay-header">
      <RouterLink :to="run && !run.owner ? '/chart?id=' + run.chartId : back" class="replay-back"
        ><AppIcon name="arrow" :size="24" />{{
          run && !run.owner ? tr('返回谱面') : tr('我的成绩')
        }}</RouterLink
      >
      <div v-if="run" class="replay-track">
        <h1>
          <RouterLink :to="'/chart?id=' + run.chartId">{{ run.title }}</RouterLink>
        </h1>
        <span>{{ run.difficulty.toUpperCase() }} {{ run.levelText }}</span>
      </div>
      <div v-if="run" class="replay-actions">
        <ReplayShare v-if="run.owner && run.id" v-model="shareKey" :id="run.id" />
        <a :href="run.native" class="replay-native"
          ><AppIcon name="external" :size="22" />{{ tr('在 Sonolus 打开') }}</a
        >
      </div>
    </header>
    <ReplayPlayer v-if="run" :run />
    <div v-else-if="problem" class="replay-status" role="alert">
      <p>{{ problem }}</p>
      <RouterLink v-if="login" :to="{ path: '/login', query: { return: route.fullPath } }">{{
        tr('登录')
      }}</RouterLink>
      <button v-else type="button" @click="open">{{ tr('重试') }}</button>
    </div>
    <p v-else class="replay-status" role="status">{{ tr('正在读取回放…') }}</p>
  </section>
</template>
<style scoped>
.replay-app {
  --rp-accent: #bd9aff;
  --rp-faint: #b3afc7;
  --rp-edge: #78748b;
  --rp-inset: clamp(12px, 1.04vw, 20px);
  min-height: 100dvh;
  width: 100%;
  max-width: 2000px;
  margin: 0 auto;
  background: #10101c;
  color: #f7f5ff;
  color-scheme: dark;
  padding: 0 max(1.43vw, env(safe-area-inset-right), 12px)
    max(2.35vw, env(safe-area-inset-bottom), 16px) max(1.43vw, env(safe-area-inset-left), 12px);
  font-size: clamp(14px, 1.3vw, 22px);
  line-height: 1.4;
  font-variant-numeric: tabular-nums;
}
.replay-app :deep(:is(a, button):focus-visible) {
  outline: 2px solid var(--rp-accent);
  outline-offset: 3px;
}
.replay-app :deep(button:disabled) {
  cursor: not-allowed;
  opacity: 0.5;
}
.replay-app :deep(a) {
  text-decoration: none;
  color: inherit;
}
.replay-app :deep(button:not(:disabled)) {
  cursor: pointer;
}
.replay-app :deep(:is(a, button:not(:disabled, .rp-play)):hover) {
  color: var(--rp-accent);
}
.replay-header,
.replay-actions,
.replay-track,
.replay-back,
.replay-native {
  display: flex;
  align-items: center;
}
.replay-header {
  gap: 2.3vw;
  min-height: clamp(92px, 8.7vw, 152px);
  padding: calc(16px + env(safe-area-inset-top)) 0.25vw 16px 1vw;
}
.replay-back {
  gap: 0.8vw;
  flex-shrink: 0;
  font-size: 1.22em;
  border-right: 1px solid var(--rp-edge);
  padding-right: 2.55vw;
}
.replay-back svg {
  transform: rotate(180deg);
}
.replay-track {
  flex: 1;
  gap: 1.75vw;
  min-width: 0;
}
.replay-track h1 {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  font-weight: 750;
  font-size: 1.55em;
  min-width: 0;
  margin: 0;
  line-height: 1.24;
  overflow-wrap: anywhere;
}
.replay-track span {
  color: var(--rp-faint);
  font-size: 1.33em;
  font-weight: 500;
  white-space: nowrap;
}
.replay-actions {
  gap: 2.05vw;
  flex-shrink: 0;
  margin-left: auto;
}
.replay-native {
  gap: 0.84vw;
  border: 1.5px solid var(--rp-accent);
  border-radius: 10px;
  padding: 0.46em 0.8em;
  min-height: 42px;
}
.replay-status {
  display: grid;
  justify-items: center;
  gap: 20px;
  padding: 12vh 18px;
  text-align: center;
}
.replay-status button,
.replay-status a {
  color: var(--rp-accent);
  padding: 8px 16px;
  border: 1px solid currentColor;
  border-radius: 10px;
}

@media (max-width: 1000px) {
  .replay-header {
    flex-wrap: wrap;
    gap: 12px;
    min-height: 0;
    padding-inline: 0;
  }
  .replay-back {
    font-size: 1em;
    border-right: 0;
    padding-right: 0;
  }
  .replay-track {
    order: 3;
    flex-basis: 100%;
    justify-content: space-between;
  }
  .replay-track span {
    font-size: 1.08em;
  }
  .replay-actions {
    gap: 14px;
  }
}
@media (max-width: 620px) {
  .replay-header {
    padding-block: calc(10px + env(safe-area-inset-top)) 14px;
    gap: 8px;
  }
  .replay-back svg,
  .replay-native svg {
    width: 16px;
  }
  .replay-track h1 {
    font-size: 1.31em;
  }
  .replay-track span {
    font-size: 0.95em;
  }
  .replay-actions {
    gap: 9px;
  }
  .replay-native {
    font-size: 0.9em;
    min-height: 38px;
    padding: 0.38em 0.6em;
  }
}
</style>
