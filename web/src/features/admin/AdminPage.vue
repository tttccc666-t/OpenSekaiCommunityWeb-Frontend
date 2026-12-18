<script setup lang="ts">
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';

import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
import { zoneLabels } from '../catalog/types';
import { useAccount } from '../account/useAccount';
import {
  adminTabs,
  isAdminTab,
  type AdminUser,
  type AdminChart,
  type AdminCommentReport,
  type AdminChartReport,
  type AdminListing,
  type AdminDomain,
} from './contract';
import AdminUserDialog from './AdminUserDialog.vue';
import DomainPanel from './DomainPanel.vue';
import DeleteChartsButton from '../chart-delete/DeleteChartsButton.vue';
import DeletionJobsPanel from '../chart-delete/DeletionJobsPanel.vue';
import RenderChartButton from '../chart-render/RenderChartButton.vue';
import ChartGovernancePanel from './ChartGovernancePanel.vue';
import { useAdmin } from './useAdmin';
import './admin.css';
const account = useAccount(),
  api = useAdmin(),
  route = useRoute(),
  router = useRouter();
const tab = computed(() => (isAdminTab(route.query.tab) ? route.query.tab : 'users'));
const q = ref(''),
  zone = ref('all'),
  selected = ref<AdminUser | null>(null),
  localNotice = ref('');
const selectedCharts = ref<number[]>([]),
  cleanupVersion = ref(0);
const result = api.result,
  pending = api.pending,
  busy = api.busy;
const domains = computed(() =>
  result.value?.tab === 'domains' ? (result.value.items as AdminDomain[]) : [],
);
const users = computed(() =>
  result.value?.tab === 'users' ? (result.value.items as AdminUser[]) : [],
);
const charts = computed(() =>
  result.value?.tab === 'charts' ? (result.value.items as AdminChart[]) : [],
);
const commentReports = computed(() =>
  result.value?.tab === 'comment-reports' ? (result.value.items as AdminCommentReport[]) : [],
);
const chartReports = computed(() =>
  result.value?.tab === 'chart-reports' ? (result.value.items as AdminChartReport[]) : [],
);
const listings = computed(() =>
  result.value?.tab === 'listings' ? (result.value.items as AdminListing[]) : [],
);
const choices = ref<Record<number, string>>({}),
  notes = ref<Record<number, string>>({});
const page = computed(() =>
  /^\d+$/.test(String(route.query.page)) ? Math.max(1, Number(route.query.page)) : 1,
);
const canAccess = computed(
  () => account.session.value?.user?.isAdmin || account.session.value?.user?.isOwner,
);
function load() {
  return api.load(
    tab.value,
    String(route.query.q ?? ''),
    page.value,
    String(route.query.zone ?? 'all'),
  );
}
function navigate(target = 1, nextTab = tab.value) {
  if (busy.value) return;
  const query: Record<string, string> = { tab: nextTab, page: String(target) };
  if (q.value.trim()) query.q = q.value.trim().slice(0, 100);
  if (nextTab === 'charts' && zone.value !== 'all') query.zone = zone.value;
  if (JSON.stringify(route.query) === JSON.stringify(query)) void load();
  else void router.push({ path: '/admin', query });
}
function switchTab(next: typeof tab.value) {
  q.value = '';
  zone.value = 'all';
  selected.value = null;
  navigate(1, next);
}
async function save(action: string, fields: Record<string, unknown>) {
  const ok = await api.mutate(action, fields);
  if (ok) {
    selected.value = null;
    localNotice.value = '操作已保存。';
    await load();
  }
}
async function chartsDeleted() {
  selectedCharts.value = [];
  cleanupVersion.value++;
  localNotice.value = '谱面已移除，云端资源将由后台独立清理。';
  await load();
}
function selectPage(checked: boolean) {
  selectedCharts.value = checked ? charts.value.map((c) => c.id) : [];
}
watch(charts, () => {
  selectedCharts.value = [];
});
watch(
  () => route.query,
  () => {
    q.value = typeof route.query.q === 'string' ? route.query.q : '';
    zone.value = ['quality', 'beginner', 'abstract'].includes(String(route.query.zone))
      ? String(route.query.zone)
      : 'all';
    selected.value = null;
    choices.value = {};
    notes.value = {};
    localNotice.value = '';
    void load();
  },
  { immediate: true },
);
watch(
  () => account.session.value?.user?.id,
  () => {
    selected.value = null;
    localNotice.value = '';
    void load();
  },
);
onMounted(async () => {
  await account.refresh();
  if (canAccess.value && !result.value && !pending.value) void load();
});
</script>
<template>
  <section class="admin-page">
    <header class="page-heading">
      <div>
        <h1>管理后台</h1>
        <p class="admin-muted">审核与社区管理。</p>
      </div>
      <div v-if="canAccess" class="admin-action-wrap">
        <UiLink to="/admin-events" class="btn btn-outline"
          ><AppIcon name="trophy" />活动评审</UiLink
        >
        <UiLink to="/admin-content" class="btn btn-outline"
          ><AppIcon name="settings" />内容管理</UiLink
        ><UiLink to="/admin-translations" class="btn btn-outline"
          ><AppIcon name="users" />译名审核</UiLink
        ><UiLink to="/tickets?scope=all" class="btn btn-outline"
          ><AppIcon name="mail" />处理工单</UiLink
        >
      </div>
    </header>
    <div v-if="account.pending.value && !account.session.value" class="loading-row" role="status">
      正在检查管理权限…
    </div>
    <div v-else-if="!canAccess" class="empty-state">
      <AppIcon name="lock" :size="32" />
      <h2>需要管理员权限</h2>
      <p>请使用有管理权限的账户登录。</p>
      <UiLink
        variant="filled"
        class="btn btn-primary"
        :to="{ path: '/login', query: { return: '/admin' } }"
        >登录社区</UiLink
      >
    </div>
    <template v-else>
      <div v-glass-panel class="admin-workspace">
        <nav class="admin-tabs" aria-label="管理类别">
          <UiButton
            v-for="item in adminTabs"
            :key="item.id"
            class="admin-tab"
            :variant="tab === item.id ? 'filled' : 'glass'"
            :class="{ active: tab === item.id }"
            :aria-current="tab === item.id ? 'page' : undefined"
            :disabled="busy"
            @click="switchTab(item.id)"
          >
            {{ item.label }}
          </UiButton>
        </nav>
        <form class="admin-toolbar" @submit.prevent="navigate()">
          <GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="q"
            kind="search"
            class="admin-glass-search"
            label="搜索管理记录"
            :placeholder="tab === 'users' ? '搜索用户名、邮箱或用户编号' : '搜索谱面、谱师或内容'"
            :max-length="100"
            :disabled="busy"
          />
          <label v-else class="admin-search"
            ><AppIcon name="search" /><input
              v-model="q"
              class="input"
              :placeholder="tab === 'users' ? '搜索用户名、邮箱或用户编号' : '搜索谱面、谱师或内容'"
              maxlength="100"
              aria-label="搜索管理记录"
          /></label>
          <UiSelect
            v-if="tab === 'charts'"
            v-model="zone"
            label="谱面分区"
            :options="{ all: '全部分区', ...zoneLabels }"
            :disabled="busy"
          />
          <UiButton variant="filled" class="btn btn-primary" :disabled="pending || busy">
            <AppIcon name="search" :size="17" />搜索
          </UiButton>
          <UiButton
            class="btn btn-outline admin-refresh"
            type="button"
            :disabled="pending || busy"
            @click="load"
          >
            <AppIcon name="refresh" :size="17" />刷新
          </UiButton>
        </form>
        <p v-if="localNotice" role="status" class="admin-success">{{ localNotice }}</p>
        <p v-if="api.error.value" class="admin-error" role="alert">{{ api.error.value }}</p>
        <p v-if="pending" class="admin-muted admin-loading" role="status">
          <span class="loading loading-spinner loading-xs" />正在加载管理记录…
        </p>
        <template v-if="result">
          <div v-if="tab === 'users'" class="admin-table" :aria-busy="pending">
            <div class="admin-table-head admin-user-row" aria-hidden="true">
              <span>用户</span><span>权限与状态</span><span>当日上传</span><span>操作</span>
            </div>
            <article v-for="u in users" :key="u.id" class="admin-user-row admin-record">
              <div class="admin-identity">
                <PublicAvatar
                  :url="u.avatarUrl ?? ''"
                  :name="u.username"
                  :verification="u.verificationType"
                  :size="40"
                />
                <div>
                  <b>{{ u.username }}</b>
                  <p class="admin-muted">{{ u.email }}</p>
                </div>
              </div>
              <p class="admin-user-status">
                {{ u.isOwner ? '站长' : u.isAdmin ? '管理员' : '用户' }} ·
                <span :class="{ 'admin-danger-text': u.isBanned }">{{
                  u.isBanned ? '已封禁' : '正常'
                }}</span>
              </p>
              <p class="admin-quota">
                <span class="admin-mobile-label">今日上传 </span>{{ u.usedCount }} / 5
              </p>
              <UiButton
                class="btn btn-ghost admin-row-action"
                :disabled="busy || pending"
                @click="selected = u"
              >
                查看与管理<AppIcon name="arrow" :size="16" />
              </UiButton>
            </article>
          </div>
          <div v-else-if="tab === 'charts'" class="admin-chart-list">
            <div class="admin-bulk-bar">
              <label
                ><input
                  type="checkbox"
                  class="checkbox checkbox-sm"
                  :checked="charts.length > 0 && selectedCharts.length === charts.length"
                  :disabled="pending || busy || !charts.length"
                  @change="selectPage(($event.target as HTMLInputElement).checked)"
                />选择本页</label
              >
              <span class="admin-muted">已选 {{ selectedCharts.length }} 个</span>
              <DeleteChartsButton :chart-ids="selectedCharts" @deleted="chartsDeleted" />
            </div>
            <article v-for="c in charts" :key="c.id" class="admin-chart-row admin-record">
              <div class="admin-chart-cover">
                <input
                  v-model="selectedCharts"
                  type="checkbox"
                  class="checkbox checkbox-sm admin-chart-checkbox"
                  :value="c.id"
                  :aria-label="`选择 ${c.title}`"
                  :disabled="pending || busy"
                />
                <img v-if="c.coverUrl" :src="c.coverUrl" alt="" loading="lazy" /><AppIcon
                  v-else
                  name="music"
                  :size="28"
                />
              </div>
              <div class="admin-chart-copy">
                <RouterLink :to="`/chart?id=${c.id}`"
                  ><h3>{{ c.title }}</h3></RouterLink
                >
                <p class="admin-muted">{{ c.scoreTitle }}</p>
                <p>
                  {{ c.difficulty.toUpperCase() }} · {{ c.playLevel }}
                  <span class="admin-zone">{{ zoneLabels[c.zone] }}</span>
                </p>
                <p class="admin-muted">
                  {{ c.author.username }} · {{ c.views }} 浏览 / {{ c.downloads }} 下载
                </p>
              </div>
              <div class="admin-confirmation">
                <ConfirmationImage
                  v-if="c.imageUrl"
                  :src="c.imageUrl"
                  :title="c.title"
                  compact
                /><span v-else class="admin-muted">确认图暂不可用</span>
              </div>
              <div class="admin-chart-actions">
                <ChartGovernancePanel :chart-id="c.id" @updated="load" />
                <RenderChartButton :chart-id="c.id" @regenerated="load" />
                <UiLink
                  v-if="c.previewUrl"
                  :to="`/preview?id=${c.id}`"
                  class="btn btn-outline"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="在新标签页打开 WebSekai"
                  ><AppIcon name="play" :size="16" />在线预览</UiLink
                >
                <form
                  class="admin-zone-form"
                  @submit.prevent="
                    save('chart-zone', { chartId: c.id, zone: choices[c.id] ?? c.zone })
                  "
                >
                  <UiSelect
                    v-model="choices[c.id]"
                    :options="zoneLabels"
                    :disabled="busy"
                    :placeholder="`当前：${zoneLabels[c.zone]}`"
                    :label="`${c.title} 的分区`"
                  /><UiButton
                    class="btn btn-secondary"
                    :disabled="busy || pending || !choices[c.id]"
                  >
                    保存分区
                  </UiButton>
                </form>
              </div>
            </article>
          </div>
          <DomainPanel
            v-else-if="tab === 'domains'"
            :items="domains"
            :busy="busy || pending"
            @save="save"
          />
          <div v-else class="admin-review-list">
            <article v-for="r in commentReports" :key="r.id" class="admin-review admin-record">
              <div>
                <RouterLink :to="`/chart?id=${r.chartId}#comments`"
                  ><h3>{{ r.chartTitle }}</h3></RouterLink
                >
                <p class="admin-muted">
                  {{ r.reporterName }} 举报 {{ r.authorName }} 的评论 · {{ r.createdAt }}
                </p>
                <blockquote>{{ r.body || '此评论内容已不可见' }}</blockquote>
                <p><b>举报理由：</b>{{ r.reason }}</p>
              </div>
              <form
                class="admin-review-actions"
                @submit.prevent="
                  save('comment-review', { commentId: r.commentId, decision: choices[r.id] })
                "
              >
                <label
                  >处理结果<UiSelect
                    v-model="choices[r.id]"
                    label="处理结果"
                    placeholder="请选择处理结果"
                    :options="{ keep: '保留评论', remove: '移除评论' }"
                    required
                    :disabled="busy" /></label
                ><UiButton variant="filled" class="btn btn-primary" :disabled="busy || pending"
                  >确认处理</UiButton
                >
              </form>
            </article>
            <article v-for="r in chartReports" :key="r.id" class="admin-review admin-record">
              <div>
                <RouterLink :to="`/chart?id=${r.chartId}`"
                  ><h3>{{ r.chartTitle }}</h3></RouterLink
                >
                <p class="admin-muted">
                  {{ r.reporterName }} · {{ r.createdAt }} · {{ zoneLabels[r.zone] }}
                </p>
                <p><b>举报理由：</b>{{ r.reason }}</p>
                <blockquote v-if="r.details">{{ r.details }}</blockquote>
              </div>
              <form
                class="admin-review-actions"
                @submit.prevent="
                  save('chart-review', { chartId: r.chartId, decision: choices[r.id] })
                "
              >
                <label
                  >处理结果<UiSelect
                    v-model="choices[r.id]"
                    label="处理结果"
                    placeholder="请选择处理结果"
                    :options="{
                      keep: '维持现状',
                      abstract: '转到抽象区',
                      beginner: '转到未上架',
                      quality: '转到上架',
                    }"
                    required
                    :disabled="busy" /></label
                ><UiButton variant="filled" class="btn btn-primary" :disabled="busy || pending"
                  >确认处理</UiButton
                >
              </form>
            </article>
            <article v-for="r in listings" :key="r.id" class="admin-review admin-record">
              <div>
                <RouterLink :to="`/chart?id=${r.chartId}`"
                  ><h3>{{ r.chartTitle }}</h3></RouterLink
                >
                <p class="admin-muted">{{ r.username }} · {{ r.createdAt }}</p>
                <p>
                  {{ r.difficulty.toUpperCase() }} · {{ r.playLevel }} · {{ zoneLabels[r.zone] }}
                </p>
                <blockquote>{{ r.statement }}</blockquote>
                <div class="admin-listing-media">
                  <ConfirmationImage
                    v-if="r.imageUrl"
                    :src="r.imageUrl"
                    :title="r.chartTitle"
                    compact
                  /><UiLink
                    v-if="r.previewUrl"
                    :to="`/preview?id=${r.chartId}`"
                    class="btn btn-outline"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="在新标签页打开 WebSekai"
                    ><AppIcon name="play" :size="16" />在线预览</UiLink
                  >
                </div>
              </div>
              <form
                class="admin-review-actions"
                @submit.prevent="
                  save('listing-review', {
                    requestId: r.id,
                    decision: choices[r.id],
                    note: notes[r.id] ?? '',
                  })
                "
              >
                <label
                  >处理结果<UiSelect
                    v-model="choices[r.id]"
                    label="处理结果"
                    placeholder="请选择处理结果"
                    :options="{ approve: '批准上架', reject: '驳回申请' }"
                    required
                    :disabled="busy" /></label
                ><label
                  >审核备注<textarea
                    v-model="notes[r.id]"
                    class="textarea"
                    rows="3"
                    maxlength="2000"
                    :disabled="busy"
                  /></label
                ><UiButton variant="filled" class="btn btn-primary" :disabled="busy || pending"
                  >确认处理</UiButton
                >
              </form>
            </article>
          </div>
          <div v-if="!result.items.length && !pending" class="empty-state">
            <AppIcon name="check" :size="32" />
            <h3>{{ ['users', 'charts'].includes(tab) ? '没有匹配的记录' : '暂无待处理记录' }}</h3>
            <p>可调整搜索条件，或稍后刷新。</p>
          </div>
          <footer class="admin-list-footer">
            <p class="admin-muted">共 {{ result.total }} 条记录</p>
            <ArtistPagination
              :page="result.page"
              :pages="result.pages"
              :pending="pending || busy"
              label="管理记录分页"
              @navigate="navigate($event)"
            />
          </footer>
        </template>
      </div>
      <DeletionJobsPanel v-if="tab === 'charts'" :key="cleanupVersion" admin />
      <AdminUserDialog
        :user="selected"
        :busy="busy"
        :error="api.error.value"
        @close="selected = null"
        @save="save"
      />
    </template>
  </section>
</template>
