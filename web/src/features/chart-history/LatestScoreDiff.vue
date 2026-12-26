<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, shallowRef, watch } from 'vue';
import { readJson, RequestError } from '../../lib/http';
import { useAccount } from '../account/useAccount';
import UiButton from '../../components/UiButton.vue';
import ScoreDiff from './ScoreDiff.vue';
import { historyRequest, parseHistory, type ChartHistory } from './history';

const props = defineProps<{ id: number; revision: number }>();
const account = useAccount();
const viewer = computed(() => account.session.value?.user?.id ?? null);
const data = shallowRef<ChartHistory>();
const entry = computed(() =>
  data.value?.entries.find((row) => row.revision === data.value?.selected),
);
const error = ref(''),
  retry = ref(0);

watch(
  [() => props.id, viewer, () => props.revision, () => account.session.value?.csrf, retry],
  async ([id, user, revision], _, cleanup) => {
    const controller = new AbortController();
    cleanup(() => controller.abort());
    data.value = undefined;
    error.value = '';
    const request = historyRequest({ id: String(id), revision: String(revision) });
    if (!request) return;
    try {
      const response = await readJson<unknown>(request.url, controller.signal);
      if (!controller.signal.aborted) data.value = parseHistory(response, request, user);
    } catch (e) {
      if (!controller.signal.aborted)
        error.value = e instanceof RequestError ? e.message : tr('暂时无法读取谱面改动。');
    }
  },
  { immediate: true, flush: 'sync' },
);
</script>
<template>
  <div class="inline-changes">
    <div v-if="error" role="alert">
      {{ error }}
      <UiButton class="btn btn-outline" type="button" @click="retry++">{{ tr('重试') }}</UiButton>
    </div>
    <p v-else-if="!data" role="status">{{ tr('正在读取谱面改动…') }}</p>
    <p
      v-else-if="
        !entry || entry.private || entry.role === 'baseline' || data.status !== 'published'
      "
    >
      {{ tr('暂无可对比的公开版本。') }}
    </p>
    <template v-else>
      <ScoreDiff
        v-if="data.changes.preview"
        :snapshot="data.changes.preview"
        :revision="entry.revision"
        section="all"
      />
      <p
        v-else-if="
          data.changes.counts.notes || data.changes.counts.timing || data.changes.warnings.length
        "
      >
        {{ tr('这次重传没有可用的谱面差异图，请查看版本明细。') }}
      </p>
      <p v-else>{{ tr('这次重传没有更改音符或时间轴。') }}</p>
      <RouterLink :to="{ path: '/chart-history', query: { id, revision: entry.revision } }"
        >{{ tr('查看第') }} {{ entry.revision }} {{ tr('版明细') }}</RouterLink
      >
    </template>
  </div>
</template>
<style scoped>
.inline-changes {
  padding: 14px;
  border-radius: var(--radius-panel);
  background: var(--color-base-100);
  border: 1px solid var(--surface-border);
}
.inline-changes a {
  display: inline-flex;
  color: var(--color-primary);
  font-weight: 650;
  align-items: center;
  min-height: 36px;
}
@media (max-width: 550px) {
  .inline-changes {
    padding: 10px;
  }
}
</style>
