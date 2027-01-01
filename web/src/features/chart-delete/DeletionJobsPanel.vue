<script setup lang="ts">
import { allowed } from '../account/staff';
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import { computed, ref, watch } from 'vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import { deletionLabels, deletionProblem } from './contract';
import { useChartDelete } from './useChartDelete';
const props = withDefaults(defineProps<{ admin?: boolean }>(), { admin: false });
const account = useAccount(),
  jobs = useChartDelete(),
  status = ref('all'),
  page = ref(1),
  notice = ref('');
const scope = computed<'all' | 'mine'>(() =>
  props.admin && allowed(account.session.value?.user, 'charts') ? 'all' : 'mine',
);
const locked = computed(() => jobs.pending.value || jobs.busy.value);
async function load() {
  await jobs.load(scope.value, status.value, page.value);
}
watch(
  () => [
    account.session.value?.user?.id,
    account.session.value?.csrf,
    scope.value,
    status.value,
    page.value,
  ],
  () => {
    jobs.reset();
    if (account.session.value?.user) void load();
  },
  { immediate: true },
);
async function retry(id: number) {
  notice.value = '';
  if (await jobs.retry(id)) {
    notice.value = tr('已重新安排后台清理。');
    await load();
  }
}
</script>
<template>
  <section v-glass-panel class="deletion-jobs">
    <header>
      <div>
        <h2>{{ tr('云端清理记录') }}</h2>
        <p>{{ tr('谱面移除后，后台独立清理对应文件。共用资源不会被删除。') }}</p>
      </div>
      <UiButton class="btn btn-ghost btn-sm" type="button" :disabled="locked" @click="load">
        {{ tr('刷新状态') }}
      </UiButton>
    </header>
    <form
      @submit.prevent="
        page = 1;
        load();
      "
    >
      <label
        >{{ tr('状态')
        }}<GlisseControl
          v-if="surfaceStyle === 'glass'"
          v-model="status"
          kind="select"
          :label="tr('云端清理记录状态')"
          :disabled="locked"
          :items="[
            { value: 'all', label: tr('全部状态') },
            ...Object.entries(deletionLabels).map(([value, label]) => ({ value, label })),
          ]"
        /><select v-else v-model="status" class="select" :disabled="locked">
          <option value="all">{{ tr('全部状态') }}</option>
          <option v-for="(label, value) in deletionLabels" :key="value" :value="value">
            {{ label }}
          </option>
        </select></label
      >
    </form>
    <p v-if="notice" role="status" class="deletion-job-notice">{{ notice }}</p>
    <p v-if="jobs.error.value" role="alert" class="deletion-job-error">{{ jobs.error.value }}</p>
    <p v-if="jobs.pending.value" role="status">{{ tr('正在加载清理记录…') }}</p>
    <div v-else class="deletion-job-list">
      <article v-for="job in jobs.data.value?.items" :key="job.chartId">
        <div>
          <h3>#{{ job.chartId }} · {{ job.title }}</h3>
          <span :class="{ 'deletion-job-error': job.status === 'failed' }">{{
            deletionLabels[job.status]
          }}</span>
        </div>
        <p v-if="job.errorCode">{{ deletionProblem(job.errorCode) }}</p>
        <small
          >{{ job.updatedAt.slice(0, 16) }} {{ tr('· 已尝试') }} {{ job.attempts }} {{ tr('次')
          }}<span v-if="job.retainedCount">
            · {{ job.retainedCount }} {{ tr('个共用文件已保留') }}</span
          ></small
        ><UiButton
          v-if="job.canRetry"
          class="btn btn-secondary btn-sm"
          type="button"
          :disabled="locked"
          @click="retry(job.chartId)"
        >
          {{ tr('重新清理') }}
        </UiButton>
      </article>
      <p v-if="jobs.data.value && !jobs.data.value.items.length" class="deletion-job-empty">
        {{ tr('暂无符合条件的清理记录。') }}
      </p>
    </div>
    <ArtistPagination
      v-if="jobs.data.value"
      :page="jobs.data.value.page"
      :pages="jobs.data.value.pages"
      :pending="locked"
      :label="tr('云端清理记录分页')"
      @navigate="page = $event"
    />
  </section>
</template>
<style scoped>
.deletion-jobs {
  border: 1px solid var(--color-base-300);
  border-radius: 22px;
  padding: 24px;
  background: var(--color-base-100);
}
.deletion-jobs > header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 20px;
}
.deletion-jobs h2 {
  font-size: 1.1875rem;
  font-weight: 700;
}
.deletion-jobs header p {
  font-size: 0.75rem;
  line-height: 1.7;
  opacity: 0.65;
  margin-top: 7px;
}
.deletion-jobs form {
  margin-bottom: 18px;
}
.deletion-jobs label {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 0.8125rem;
}
.deletion-jobs .select {
  max-width: 230px;
}
.deletion-job-list {
  display: grid;
  gap: 12px;
}
.deletion-job-list article {
  border: 1px solid var(--color-base-300);
  border-radius: 15px;
  padding: 18px;
  position: relative;
}
.deletion-job-list article > div {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 0.75rem;
}
.deletion-job-list h3 {
  font-size: 0.875rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.deletion-job-list article p {
  font-size: 0.8125rem;
  line-height: 1.7;
  margin-top: 12px;
  opacity: 0.75;
}
.deletion-job-list small {
  display: block;
  font-size: 0.75rem;
  line-height: 1.7;
  opacity: 0.6;
  margin-top: 12px;
}
.deletion-job-list article > .btn {
  margin-top: 14px;
}
.deletion-job-error {
  color: var(--color-error);
  font-size: 0.8125rem;
  line-height: 1.7;
  margin-block: 12px;
}
.deletion-job-notice {
  font-size: 0.8125rem;
  line-height: 1.7;
  margin-block: 12px;
  color: var(--color-success);
}
.deletion-job-empty {
  padding: 28px;
  text-align: center;
  opacity: 0.65;
  font-size: 0.875rem;
}
@media (max-width: 600px) {
  .deletion-jobs {
    padding: 18px;
  }
  .deletion-jobs > header {
    gap: 10px;
  }
  .deletion-jobs header > .btn {
    white-space: nowrap;
    padding-inline: 6px;
  }
  .deletion-jobs h2 {
    font-size: 1.0625rem;
  }
  .deletion-jobs .select {
    font-size: 1rem;
  }
}
</style>
