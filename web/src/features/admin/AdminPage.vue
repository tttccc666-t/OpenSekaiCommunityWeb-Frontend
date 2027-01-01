<script setup lang="ts">
import { allowed, banDate } from '../account/staff';
import StaffReview from './StaffReview.vue';
import UsageDashboard from './UsageDashboard.vue';
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import { surfaceStyle } from '../../lib/preferences';

import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import RevisionLinks from '../chart-history/RevisionLinks.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import ConfirmationImage from '../charts/ConfirmationImage.vue';
import { zoneLabels } from '../catalog/types';
import { useAccount } from '../account/useAccount';
import {
  adminTabs,
  canReadTab,
  type BanCase,
  type AdminUser,
  type AdminChart,
  type AdminCommentReport,
  type AdminChartReport,
  type AdminListing,
  type AdminDomain,
} from './contract';
import AdminUserDialog from './AdminUserDialog.vue';
import PendingDot from './PendingDot.vue';
import ListingReview from './ListingReview.vue';
import ChartReportReview from './ChartReportReview.vue';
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
const actor = computed(() => account.session.value?.user);
const tabs = computed(() => adminTabs.filter((t) => canReadTab(actor.value, t.id)));
const tab = computed(
  () => tabs.value.find((t) => t.id === route.query.tab)?.id ?? tabs.value[0]?.id ?? 'users',
);
const showUsage = computed(
  () => allowed(actor.value, 'usage') && (route.query.tab === 'usage' || tabs.value.length === 0),
);
const requests = computed(() =>
  api.result.value?.tab === 'staff' ? (api.result.value.items as BanCase[]) : [],
);
const placeholder = computed(() =>
  tab.value === 'users'
    ? tr('搜索用户名、邮箱或用户编号')
    : tab.value === 'staff'
      ? tr('搜索用户名、管理员或用户编号')
      : tr('搜索谱面、谱师或内容'),
);
const tabBar = ref<HTMLElement>();
// Reveal the selected tab on a narrow deep link, without scrolling the page.
watch(
  [tabBar, tab, surfaceStyle],
  ([bar, active], _, onCleanup) => {
    if (!bar) return;
    const item = bar.children[tabs.value.findIndex((entry) => entry.id === active)];
    if (!item) return;
    const reveal = () => {
      const bounds = bar.getBoundingClientRect(),
        rect = item.getBoundingClientRect();
      if (rect.left < bounds.left || rect.right > bounds.right) {
        bar.scrollLeft += rect.left - bounds.left + (rect.width - bounds.width) / 2;
      }
    };
    reveal();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(bar);
    observer.observe(item);
    onCleanup(() => observer.disconnect());
  },
  { flush: 'post' },
);
const q = ref(''),
  zone = ref('all'),
  selected = ref<AdminUser | null>(null),
  localNotice = ref('');
const selectedCharts = ref<number[]>([]),
  cleanupVersion = ref(0);
const result = api.result,
  pending = api.pending,
  busy = api.busy;
const badges = computed<Record<string, number | undefined>>(() => {
  const c = result.value?.counts;
  return {
    'comment-reports': c?.commentReports,
    'chart-reports': c?.chartReports,
    listings: c?.listings,
    staff: c?.staff,
    events: c?.events,
    tickets: c?.tickets,
    translations: (c?.translationReports ?? 0) + (c?.contributions ?? 0),
  };
});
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
const choices = ref<Record<number, string>>({});
const reviewing = ref<number>();
const page = computed(() =>
  /^\d+$/.test(String(route.query.page)) ? Math.max(1, Number(route.query.page)) : 1,
);
const canAccess = computed(
  () => account.session.value?.user?.isAdmin || account.session.value?.user?.isOwner,
);
function load() {
  if (showUsage.value || !tabs.value.length) return;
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
  localNotice.value = '';
  reviewing.value = action === 'chart-review' ? Number(fields.reportId) : undefined;
  const ok = await api.mutate(action, fields);
  if (ok) {
    selected.value = null;
    localNotice.value = api.notice.value;
    await load();
  }
}
async function chartsDeleted() {
  selectedCharts.value = [];
  cleanupVersion.value++;
  localNotice.value = tr('谱面已移除，云端资源将由后台独立清理。');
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
    localNotice.value = '';
    void load();
  },
  { immediate: true },
);
watch([() => account.session.value?.user?.id, () => actor.value?.staff?.revision], () => {
  selected.value = null;
  localNotice.value = '';
  void load();
});
onMounted(async () => {
  await account.refresh();
  if (canAccess.value && !result.value && !pending.value) void load();
});
</script>
<template>
  <section class="admin-page">
    <header class="page-heading">
      <div>
        <h1>{{ tr('管理后台') }}</h1>
      </div>
      <nav v-if="canAccess" class="admin-action-wrap" :aria-label="tr('管理后台')">
        <UiLink
          v-if="allowed(actor, 'usage') && tabs.length"
          :to="showUsage ? '/admin' : '/admin?tab=usage'"
          class="btn btn-outline"
        >
          <AppIcon :name="showUsage ? 'chevron-left' : 'performance'" />{{
            showUsage ? tr('返回管理后台') : tr('使用统计')
          }}</UiLink
        >
        <UiLink v-if="allowed(actor, 'events')" to="/admin-events" class="btn btn-outline"
          ><AppIcon name="trophy" />{{ tr('活动评审') }}<PendingDot :count="badges.events"
        /></UiLink>
        <UiLink
          v-if="allowed(actor, 'events') || allowed(actor, 'announcements')"
          :to="
            allowed(actor, 'announcements') ? '/admin-content' : '/admin-content?resource=events'
          "
          class="btn btn-outline"
          ><AppIcon name="settings" />{{ tr('内容管理') }}</UiLink
        ><UiLink
          v-if="allowed(actor, 'translations')"
          to="/admin-translations"
          class="btn btn-outline"
          ><AppIcon name="users" />{{ tr('译名审核')
          }}<PendingDot :count="badges.translations" /></UiLink
        ><UiLink v-if="allowed(actor, 'tickets')" to="/tickets?scope=all" class="btn btn-outline"
          ><AppIcon name="mail" />{{ tr('处理工单') }}<PendingDot :count="badges.tickets"
        /></UiLink>
      </nav>
    </header>
    <div v-if="account.pending.value && !account.session.value" class="loading-row" role="status">
      {{ tr('正在检查管理权限…') }}
    </div>
    <div v-else-if="!canAccess" class="empty-state">
      <AppIcon name="lock" :size="32" />
      <h2>{{ tr('需要管理员权限') }}</h2>
      <p>{{ tr('请使用有管理权限的账户登录。') }}</p>
      <UiLink
        variant="filled"
        class="btn btn-primary"
        :to="{ path: '/login', query: { return: '/admin' } }"
        >{{ tr('登录社区') }}</UiLink
      >
    </div>
    <UsageDashboard v-else-if="showUsage" :key="account.session.value?.user?.id" />
    <div v-else-if="!tabs.length" class="empty-state">
      <AppIcon name="shield" :size="30" />
      <p>{{ tr('请从上方进入已授权的模块。如需其他权限，请联系站长。') }}</p>
    </div>
    <template v-else>
      <div v-glass-panel class="admin-workspace">
        <nav ref="tabBar" class="admin-tabs" :aria-label="tr('管理类别')">
          <UiButton
            v-for="item in tabs"
            :key="item.id"
            class="admin-tab"
            :variant="tab === item.id ? 'filled' : 'glass'"
            :class="{ active: tab === item.id }"
            :aria-current="tab === item.id ? 'page' : undefined"
            :disabled="busy"
            @click="switchTab(item.id)"
          >
            {{ item.label }}<PendingDot :count="badges[item.id]" />
          </UiButton>
        </nav>
        <form class="admin-toolbar" @submit.prevent="navigate()">
          <GlisseControl
            v-if="surfaceStyle === 'glass'"
            v-model="q"
            kind="search"
            class="admin-glass-search"
            :label="tr('搜索管理记录')"
            :placeholder="placeholder"
            :max-length="100"
            :disabled="busy"
          />
          <label v-else class="admin-search"
            ><AppIcon name="search" /><input
              v-model="q"
              class="input"
              :placeholder="placeholder"
              maxlength="100"
              :aria-label="tr('搜索管理记录')"
          /></label>
          <UiSelect
            v-if="tab === 'charts'"
            v-model="zone"
            :label="tr('谱面分区')"
            :options="{ all: tr('全部分区'), ...zoneLabels }"
            :disabled="busy"
          />
          <UiButton variant="filled" class="btn btn-primary" :disabled="pending || busy">
            <AppIcon name="search" :size="17" />{{ tr('搜索') }}
          </UiButton>
          <UiButton
            class="btn btn-outline admin-refresh"
            layout-class="admin-refresh"
            type="button"
            :disabled="pending || busy"
            @click="load"
          >
            <AppIcon name="refresh" :size="17" />{{ tr('刷新') }}
          </UiButton>
        </form>
        <p v-if="localNotice" role="status" class="admin-success">{{ localNotice }}</p>
        <p v-if="api.error.value" class="admin-error" role="alert">{{ api.error.value }}</p>
        <p v-if="pending" class="admin-muted admin-loading" role="status">
          <span class="loading loading-spinner loading-xs" />{{ tr('正在加载管理记录…') }}
        </p>
        <template v-if="result && result.tab === tab">
          <div v-if="tab === 'users'" class="admin-table" :aria-busy="pending">
            <div class="admin-table-head admin-user-row" aria-hidden="true">
              <span>{{ tr('用户') }}</span
              ><span>{{ tr('权限与状态') }}</span
              ><span>{{ tr('当日上传') }}</span
              ><span>{{ tr('操作') }}</span>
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
                {{ u.isOwner ? tr('站长') : u.isAdmin ? tr('管理员') : tr('用户') }} ·
                <span :class="{ 'admin-danger-text': u.isBanned }">{{
                  u.isBanned ? tr('已封禁') : u.banPending ? tr('待审批') : tr('正常')
                }}</span>
                <small v-if="u.isBanned && u.banUntil" class="admin-muted" style="display: block">{{
                  banDate(u.banUntil)
                }}</small>
              </p>
              <p class="admin-quota">
                <span class="admin-mobile-label">{{ tr('今日上传') }} </span>{{ u.usedCount }} / 5
              </p>
              <UiButton
                class="btn btn-ghost admin-row-action"
                layout-class="admin-row-action"
                :disabled="busy || pending"
                @click="selected = u"
              >
                {{ tr('查看与管理') }}<AppIcon name="arrow" :size="16" />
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
                />{{ tr('选择本页') }}</label
              >
              <span class="admin-muted"
                >{{ tr('已选') }} {{ selectedCharts.length }} {{ tr('个') }}</span
              >
              <DeleteChartsButton :chart-ids="selectedCharts" @deleted="chartsDeleted" />
            </div>
            <article v-for="c in charts" :key="c.id" class="admin-chart-row admin-record">
              <div class="admin-chart-cover">
                <input
                  v-model="selectedCharts"
                  type="checkbox"
                  class="checkbox checkbox-sm admin-chart-checkbox"
                  :value="c.id"
                  :aria-label="tr('选择 {0}', c.title)"
                  :disabled="pending || busy"
                />
                <img v-if="c.coverUrl" :src="c.coverUrl" alt="" loading="lazy" /><AppIcon
                  v-else
                  name="music"
                  :size="28"
                />
              </div>
              <div class="admin-chart-copy">
                <RouterLink
                  :to="c.status === 'draft' ? `/my-chart?id=${c.id}` : `/chart?id=${c.id}`"
                  ><h3>{{ c.title }}</h3></RouterLink
                >
                <p class="admin-muted">{{ c.scoreTitle }}</p>
                <p>
                  {{ c.difficulty.toUpperCase() }} · {{ levelLabel(c) }}
                  <span class="admin-zone">{{ zoneLabels[c.zone] }}</span>
                </p>
                <p class="admin-muted">
                  {{ c.author.username }} · {{ c.views }} {{ tr('浏览 /') }} {{ c.downloads }}
                  {{ tr('下载') }}
                </p>
                <div v-if="c.canEdit" class="admin-revisions"><RevisionLinks :id="c.id" /></div>
              </div>
              <div class="admin-confirmation">
                <ConfirmationImage
                  v-if="c.imageUrl"
                  :src="c.imageUrl"
                  :title="c.title"
                  compact
                /><span v-else class="admin-muted">{{ tr('确认图暂不可用') }}</span>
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
                  :title="tr('在新标签页打开 WebSekai')"
                  ><AppIcon name="play" :size="16" />{{ tr('在线预览') }}</UiLink
                >
                <form
                  v-if="c.status === 'published' && c.canEdit !== false"
                  class="admin-zone-form"
                  @submit.prevent="
                    save('chart-zone', { chartId: c.id, zone: choices[c.id] ?? c.zone })
                  "
                >
                  <UiSelect
                    v-model="choices[c.id]"
                    :options="zoneLabels"
                    :disabled="busy"
                    :placeholder="tr('当前：{0}', zoneLabels[c.zone])"
                    :label="tr('{0} 的分区', c.title)"
                  /><UiButton
                    class="btn btn-secondary"
                    :disabled="busy || pending || !choices[c.id]"
                  >
                    {{ tr('保存分区') }}
                  </UiButton>
                </form>
              </div>
            </article>
          </div>
          <div v-else-if="tab === 'staff'" class="admin-review-list">
            <StaffReview
              v-for="item in requests"
              :key="item.id + ':' + item.state"
              :item="item"
              :busy="busy || pending"
              @review="save('ban-review', $event)"
            />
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
                  {{ r.reporterName }} {{ tr('举报') }} {{ r.authorName }} {{ tr('的评论 ·') }}
                  {{ r.createdAt }}
                </p>
                <blockquote>{{ r.body || tr('此评论内容已不可见') }}</blockquote>
                <p>
                  <b>{{ tr('举报理由：') }}</b
                  >{{ r.reason }}
                </p>
              </div>
              <form
                class="admin-review-actions"
                @submit.prevent="
                  save('comment-review', { commentId: r.commentId, decision: choices[r.id] })
                "
              >
                <label
                  >{{ tr('处理结果')
                  }}<UiSelect
                    v-model="choices[r.id]"
                    :label="tr('处理结果')"
                    :placeholder="tr('请选择处理结果')"
                    :options="{ keep: tr('保留评论'), remove: tr('移除评论') }"
                    required
                    :disabled="busy" /></label
                ><UiButton variant="filled" class="btn btn-primary" :disabled="busy || pending">{{
                  tr('确认处理')
                }}</UiButton>
              </form>
            </article>
            <ChartReportReview
              v-for="r in chartReports"
              :key="`${result.actorId}:${r.id}:${r.version}:${r.lastReportId}:${r.pendingCount}`"
              :report="r"
              :restrict-chart-changes="!allowed(actor, 'charts')"
              :busy="busy || pending"
              :saving="busy && reviewing === r.id"
              :error="reviewing === r.id ? api.error.value : ''"
              @submit-review="save('chart-review', $event)"
              @refresh="load"
            />
            <ListingReview
              v-for="r in listings"
              :key="`${result.actorId}:${r.id}:${r.revision}`"
              :request="r"
              :busy="busy || pending"
              @submit-review="save('listing-review', $event)"
            />
          </div>
          <div v-if="!result.items.length && !pending" class="empty-state">
            <AppIcon name="check" :size="32" />
            <h3>
              {{ ['users', 'charts'].includes(tab) ? tr('没有匹配的记录') : tr('暂无待处理记录') }}
            </h3>
            <p>{{ tr('可调整搜索条件，或稍后刷新。') }}</p>
          </div>
          <footer class="admin-list-footer">
            <p class="admin-muted">{{ tr('共') }} {{ result.total }} {{ tr('条记录') }}</p>
            <ArtistPagination
              :page="result.page"
              :pages="result.pages"
              :pending="pending || busy"
              :label="tr('管理记录分页')"
              @navigate="navigate($event)"
            />
          </footer>
        </template>
      </div>
      <DeletionJobsPanel v-if="tab === 'charts'" :key="cleanupVersion" admin />
      <AdminUserDialog
        :user="selected"
        :actor="actor"
        :busy="busy"
        :error="api.error.value"
        @close="selected = null"
        @save="save"
      />
    </template>
  </section>
</template>
