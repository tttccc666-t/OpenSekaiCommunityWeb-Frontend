<script setup lang="ts">
import { allowed } from '../account/staff';
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import UiSelect from '../../components/UiSelect.vue';

import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import PublicAvatar from '../../components/PublicAvatar.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import { modeLabels } from '../community/eventProfile';
import EventParticipants from './EventParticipants.vue';
import ContentEditor from './ContentEditor.vue';
import {
  contentName,
  contentResources,
  type ContentItem,
  type FriendItem,
  type SponsorItem,
} from './contract';
import { useContentAdmin } from './useContentAdmin';
import './content-admin.css';
const route = useRoute(),
  router = useRouter(),
  account = useAccount(),
  api = useContentAdmin();
const permittedResources = computed(() =>
  contentResources.filter((entry) =>
    allowed(account.session.value?.user, entry.key === 'events' ? 'events' : 'announcements'),
  ),
);
const resource = computed(
  () =>
    permittedResources.value.find((entry) => entry.key === route.query.resource)?.key ??
    permittedResources.value[0]?.key ??
    'announcements',
);
const label = computed(() => contentResources.find((item) => item.key === resource.value)!.label);
const rosterId = ref<number | null>(null);
const canViewRoster = computed(() => allowed(account.session.value?.user, 'events'));
watch(
  [
    canViewRoster,
    () => account.session.value?.user?.id,
    () => account.session.value?.csrf,
    () => route.fullPath,
  ],
  () => {
    rosterId.value = null;
  },
  { flush: 'sync' },
);
const q = ref(''),
  visibility = ref('all'),
  editorOpen = ref(false),
  selected = ref<ContentItem | null>(null);
const canAccess = computed(() => permittedResources.value.length > 0);
const page = computed(() =>
  /^\d+$/.test(String(route.query.page))
    ? Math.max(1, Math.min(1000000, Number(route.query.page)))
    : 1,
);
const records = api.result,
  pending = api.pending,
  busy = api.busy;
function load() {
  rosterId.value = null;
  return api.load(
    resource.value,
    String(route.query.q ?? ''),
    page.value,
    ['visible', 'hidden'].includes(String(route.query.visibility))
      ? String(route.query.visibility)
      : 'all',
  );
}
function navigate(target = 1, next = resource.value) {
  if (busy.value) return;
  const query: Record<string, string> = { resource: next, page: String(target) };
  if (q.value.trim()) query.q = q.value.trim().slice(0, 100);
  if (['friends', 'sponsors'].includes(next) && visibility.value !== 'all')
    query.visibility = visibility.value;
  if (JSON.stringify(route.query) === JSON.stringify(query)) void load();
  else void router.push({ path: '/admin-content', query });
}
function switchResource(next: typeof resource.value) {
  q.value = '';
  visibility.value = 'all';
  editorOpen.value = false;
  navigate(1, next);
}
function edit(item: ContentItem | null) {
  if (busy.value || pending.value) return;
  rosterId.value = null;
  selected.value = item;
  api.error.value = '';
  api.uncertain.value = false;
  editorOpen.value = true;
}
async function save(action: 'save' | 'delete', fields: Record<string, unknown>) {
  if (await api.mutate(resource.value, action, fields)) {
    editorOpen.value = false;
    selected.value = null;
    await load();
  }
}
function refresh() {
  editorOpen.value = false;
  selected.value = null;
  void load();
}
function excerpt(item: ContentItem) {
  return 'bodyMarkdown' in item
    ? item.bodyMarkdown
    : 'summary' in item
      ? item.summary
      : 'description' in item
        ? item.description
        : item.displayText;
}
function visible(item: ContentItem) {
  return 'visible' in item && item.visible;
}
function order(item: ContentItem) {
  return 'sortOrder' in item ? item.sortOrder : 0;
}
function sponsorAvatar(item: ContentItem) {
  return (item as SponsorItem).avatarUrl;
}
function friendUrl(item: ContentItem) {
  return (item as FriendItem).url;
}
watch(
  () => route.query,
  () => {
    q.value = String(route.query.q ?? '');
    visibility.value = String(route.query.visibility ?? 'all');
    editorOpen.value = false;
    if (canAccess.value) void load();
  },
  { deep: true },
);
watch(
  [() => account.session.value?.user?.id, () => account.session.value?.csrf, canAccess],
  () => {
    editorOpen.value = false;
    selected.value = null;
    if (canAccess.value) void load();
  },
  { flush: 'sync' },
);
onMounted(async () => {
  q.value = String(route.query.q ?? '');
  visibility.value = String(route.query.visibility ?? 'all');
  await account.refresh();
  if (canAccess.value) await load();
});
</script>
<template>
  <section class="content-admin-page">
    <header class="page-heading">
      <div>
        <h1>{{ tr('内容管理') }}</h1>
        <p>{{ tr('维护社区公告、活动、友链与赞助者名单。') }}</p>
      </div>
      <UiLink class="btn btn-ghost" to="/admin"
        ><AppIcon name="shield" :size="18" />{{ tr('返回审核后台') }}</UiLink
      >
    </header>
    <div
      v-if="account.pending.value && !account.session.value"
      class="content-loading"
      role="status"
    >
      <span class="loading loading-spinner loading-sm" />{{ tr('正在检查管理权限') }}
    </div>
    <section v-else-if="!canAccess" class="content-empty">
      <AppIcon name="lock" :size="32" />
      <h2>{{ tr('需要管理员权限') }}</h2>
      <p>{{ tr('请使用管理员或站长账号登录后管理内容。') }}</p>
      <UiLink
        variant="filled"
        v-if="!account.session.value?.user"
        class="btn btn-primary"
        to="/login?return=/admin-content"
        >{{ tr('登录社区') }}</UiLink
      >
    </section>
    <div v-else v-glass-panel class="content-workspace">
      <nav class="content-tabs" :aria-label="tr('管理内容类型')">
        <UiButton
          v-for="entry in permittedResources"
          :key="entry.key"
          class="content-tab"
          :class="{ active: entry.key === resource }"
          :aria-current="entry.key === resource ? 'page' : undefined"
          :disabled="busy"
          @click="switchResource(entry.key)"
        >
          <AppIcon :name="entry.icon" :size="18" />{{ entry.label }}
        </UiButton>
      </nav>
      <form class="content-toolbar" @submit.prevent="navigate()">
        <label class="content-search"
          ><span class="sr-only">{{ tr('搜索') }}{{ label }}</span
          ><AppIcon name="search" :size="19" /><input
            v-model="q"
            class="input"
            maxlength="100"
            :placeholder="tr('搜索{0}名称或内容', label)"
            :disabled="busy" /></label
        ><label v-if="resource === 'friends' || resource === 'sponsors'"
          ><span class="sr-only">{{ tr('展示状态') }}</span
          ><UiSelect
            v-model="visibility"
            :label="tr('展示状态')"
            :options="{ all: tr('全部状态'), visible: tr('公开展示'), hidden: tr('暂不展示') }"
            :disabled="busy" /></label
        ><UiButton class="btn btn-secondary" :disabled="busy || pending">{{ tr('搜索') }}</UiButton
        ><UiButton
          class="btn btn-ghost content-refresh"
          type="button"
          :disabled="busy || pending"
          @click="refresh"
        >
          <AppIcon name="refresh" :size="18" /><span>{{ tr('刷新') }}</span></UiButton
        ><UiButton
          variant="filled"
          class="btn btn-primary"
          type="button"
          :disabled="busy || pending"
          @click="edit(null)"
        >
          <AppIcon name="plus" :size="18" />{{ tr('新建') }}{{ label }}
        </UiButton>
      </form>
      <p v-if="api.notice.value" class="content-success" role="status">{{ api.notice.value }}</p>
      <p v-if="api.error.value && !editorOpen" class="content-error" role="alert">
        {{ api.error.value }}
      </p>
      <div v-if="pending" class="content-loading" role="status">
        <span class="loading loading-spinner loading-sm" />{{ tr('正在读取') }}{{ label }}
      </div>
      <div v-if="records && !pending" class="content-records" :aria-label="tr('{0}列表', label)">
        <div v-if="!records.items.length" class="content-empty">
          <AppIcon :name="contentResources.find((x) => x.key === resource)!.icon" :size="32" />
          <h2>{{ tr('暂无') }}{{ q ? tr('匹配的') : '' }}{{ label }}</h2>
          <p>
            {{ q ? tr('试试其他关键词，或清空搜索条件。') : tr('使用新建按钮添加第一条记录。') }}
          </p>
        </div>
        <div v-else class="content-list">
          <div class="content-row content-table-head" aria-hidden="true">
            <span>{{ label }}{{ tr('内容') }}</span
            ><span>{{
              resource === 'friends' || resource === 'sponsors' ? tr('展示与排序') : tr('创建时间')
            }}</span
            ><span>{{ tr('操作') }}</span>
          </div>
          <article v-for="item in records.items" :key="item.id" class="content-row">
            <div class="content-row-copy">
              <PublicAvatar
                v-if="resource === 'sponsors'"
                :url="sponsorAvatar(item)"
                :name="contentName(item)"
                :size="42"
              />
              <div>
                <h2>{{ contentName(item) }}</h2>
                <p>{{ excerpt(item) || tr('暂无补充说明') }}</p>
                <small v-if="resource === 'friends'" class="content-muted">{{
                  friendUrl(item)
                }}</small
                ><small v-else-if="'startsAt' in item" class="content-muted"
                  >{{ modeLabels[item.profile?.mode ?? 'open'] }} · {{ item.startsAt }} —
                  {{ item.endsAt }} ·
                  <template v-if="item.registrationOpensAt"
                    >{{ tr('提前报名 {0} 人', item.registrationCount) }} ·
                  </template>
                  <RouterLink :to="{ path: '/event', query: { id: item.id } }" class="link">{{
                    tr('查看活动页')
                  }}</RouterLink>
                  <button
                    v-if="canViewRoster"
                    type="button"
                    class="link participants-toggle"
                    :aria-expanded="rosterId === item.id"
                    :aria-controls="rosterId === item.id ? 'participants-' + item.id : undefined"
                    @click="rosterId = rosterId === item.id ? null : item.id"
                  >
                    <AppIcon name="users" :size="15" />{{ tr('报名名单') }}
                  </button></small
                >
              </div>
            </div>
            <div class="content-row-meta">
              <template v-if="resource === 'friends' || resource === 'sponsors'"
                ><span :class="{ 'content-hidden': !visible(item) }"
                  ><AppIcon :name="visible(item) ? 'eye' : 'eye-off'" :size="16" />{{
                    visible(item) ? tr('公开展示') : tr('暂不展示')
                  }}</span
                ><small class="content-muted">{{ tr('排序') }} {{ order(item) }}</small></template
              ><template v-else
                ><span>{{ item.createdAt }}</span
                ><small class="content-muted">{{ tr('记录 #') }}{{ item.id }}</small></template
              >
            </div>
            <UiButton
              class="btn btn-ghost content-edit"
              :aria-label="tr('编辑{0}', contentName(item))"
              @click="edit(item)"
            >
              {{ tr('编辑') }}<AppIcon name="arrow" :size="17" />
            </UiButton>
            <EventParticipants
              v-if="canViewRoster && resource === 'events' && rosterId === item.id"
              :event-id="item.id"
              @close="rosterId = null"
            />
          </article>
        </div>
        <footer class="content-list-footer">
          <span class="content-muted"
            >{{ tr('共') }} {{ records.total }} {{ tr('条') }}{{ label }}</span
          ><ArtistPagination
            :page="records.page"
            :pages="records.pages"
            :pending="pending || busy"
            :label="tr('{0}分页', label)"
            @navigate="navigate"
          />
        </footer>
      </div>
    </div>
    <ContentEditor
      :csrf="account.session.value?.csrf"
      :open="editorOpen"
      :resource="resource"
      :item="selected"
      :busy="busy"
      :error="api.error.value"
      :uncertain="api.uncertain.value"
      @close="editorOpen = false"
      @save="save"
      @refresh="refresh"
    />
  </section>
</template>
