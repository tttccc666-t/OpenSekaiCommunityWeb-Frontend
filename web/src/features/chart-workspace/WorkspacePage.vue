<script setup lang="ts">
import AgentByline from '../catalog/AgentByline.vue';
import { tr } from '../../i18n';

import { levelLabel } from '../catalog/types';
import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import RevisionLinks from '../chart-history/RevisionLinks.vue';
import { surfaceStyle } from '../../lib/preferences';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import { memberLabels, type WorkspaceChart, type WorkspaceInvitation } from './contract';
import { useWorkspace } from './useWorkspace';

const account = useAccount(),
  route = useRoute();
const mine = useWorkspace('mine'),
  invites = useWorkspace('invitations');
const members = useWorkspace('members'),
  users = useWorkspace('users');
const tab = ref<'mine' | 'invitations'>('mine');
const glass = computed(() => surfaceStyle.value === 'glass');
const statuses = computed(() => [
  {
    value: 'all',
    get label() {
      return tr('全部状态');
    },
  },
  ...(tab.value === 'mine'
    ? [
        {
          value: 'published',
          get label() {
            return tr('公开');
          },
        },
        {
          value: 'draft',
          get label() {
            return tr('私有作品');
          },
        },
      ]
    : Object.entries(memberLabels).map(([value, label]) => ({ value, label }))),
]);
const q = ref(''),
  search = ref(''),
  status = ref('all'),
  page = ref(1);
const selected = ref(0),
  memberSearch = ref(''),
  userSearch = ref('');
const confirm = ref<WorkspaceChart | null>(null),
  notice = ref('');
const dialog = ref<HTMLDialogElement>();
const confirmTitle = computed(() =>
  confirm.value?.status === 'published' ? tr('将作品设为私有作品？') : tr('公开这份作品？'),
);
const confirmDescription = computed(() =>
  confirm.value?.status === 'published'
    ? tr('作品将从广场、搜索、RSS 和谱师主页隐藏；上传者、已接受的共同作者和管理员仍可查看。')
    : tr('公开后所有访客均可查看、试听与下载。未上架分区同样是公开分区。'),
);
watch([confirm, glass], async () => {
  await nextTick();
  if (glass.value) return;
  if (confirm.value && !dialog.value?.open) dialog.value?.showModal();
  else if (!confirm.value) dialog.value?.close();
});
const current = computed(() => (tab.value === 'mine' ? mine : invites));
const busy = computed(() => current.value.busy.value || members.busy.value || users.busy.value);
const ownerKey = () =>
  `${account.session.value?.user?.id ?? ''}:${account.session.value?.csrf ?? ''}`;
async function load() {
  if (!account.session.value?.user) return;
  await current.value.load(q.value, page.value, status.value);
}
function filter() {
  q.value = search.value.trim();
  page.value = 1;
  void load();
}
function changeStatus(next: string) {
  status.value = next;
  page.value = 1;
  void load();
}
function changeTab(next: 'mine' | 'invitations') {
  if (busy.value) return;
  tab.value = next;
  status.value = 'all';
  q.value = '';
  search.value = '';
  page.value = 1;
  selected.value = 0;
  members.reset();
  users.reset();
  notice.value = '';
  void load();
}
async function manage(id: number) {
  selected.value = id;
  memberSearch.value = '';
  userSearch.value = '';
  users.reset();
  await members.load('', 1, 'all', id);
}
async function toggleAgents(row: WorkspaceChart) {
  if (await mine.mutate('ai-credit', row.id, row.version, { showAI: !row.showAI })) {
    notice.value = row.showAI ? tr('已隐藏 AI 署名。') : tr('已恢复 AI 署名。');
    await load();
  }
}
async function visibility() {
  const chart = confirm.value;
  if (!chart) return;
  const ack = await mine.mutate('visibility', chart.id, chart.version, {
    visibility: chart.status === 'published' ? 'draft' : 'published',
  });
  if (ack) {
    confirm.value = null;
    notice.value = tr('可见性已更新，分区与投稿次数保持不变。');
    await load();
  }
}
async function invite(userId: number) {
  const chart = members.data.value?.chart;
  if (!chart) return;
  if (await members.mutate('invite', chart.id, chart.version, { userId })) {
    notice.value = tr('共创邀请已发送，对方接受后才会获得协作权限。');
    await manage(chart.id);
    await load();
  }
}
async function remove(userId: number) {
  const chart = members.data.value?.chart;
  if (!chart) return;
  if (await members.mutate('remove', chart.id, chart.version, { userId })) {
    notice.value = tr('邀请或共创署名已撤销。');
    await manage(chart.id);
    await load();
  }
}
async function respond(row: WorkspaceInvitation, decision: 'accepted' | 'declined' | 'left') {
  const ack =
    decision === 'left'
      ? await invites.mutate('leave', row.chartId, row.version)
      : await invites.mutate('respond', row.chartId, row.version, { decision });
  if (ack) {
    notice.value = tr('共创状态已保存。');
    await load();
  }
}
watch(
  ownerKey,
  () => {
    confirm.value = null;
    selected.value = 0;
    notice.value = '';
    page.value = 1;
    mine.reset();
    invites.reset();
    members.reset();
    users.reset();
    void load();
  },
  { immediate: true, flush: 'sync' },
);
watch(
  () => [route.query.chart, account.session.value?.user?.id],
  ([value]) => {
    const id = typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : 0;
    if (Number.isSafeInteger(id) && id > 0 && account.session.value?.user) void manage(id);
  },
  { immediate: true },
);
onMounted(() => void account.refresh());
</script>
<template>
  <header class="page-heading">
    <div>
      <h1>{{ tr('我的作品') }}</h1>
      <p class="section-hint">{{ tr('管理作品可见性与共同创作，公开分区和私有状态互不混淆。') }}</p>
    </div>
    <UiLink class="btn btn-primary" to="/upload"
      ><AppIcon name="upload" />{{ tr('发布谱面') }}</UiLink
    >
  </header>
  <section v-if="!account.session.value?.user" v-glass-panel class="workspace-panel">
    <h2>{{ tr('登录后管理作品') }}</h2>
    <UiLink class="btn btn-primary" :to="{ path: '/login', query: { return: '/my-charts' } }">{{
      tr('登录社区')
    }}</UiLink>
  </section>
  <template v-else>
    <nav class="workspace-tabs" :aria-label="tr('作品管理类型')">
      <GlisseControl
        v-if="glass"
        kind="segmented"
        :label="tr('作品管理类型')"
        :model-value="tab"
        :items="[
          { value: 'mine', label: tr('我上传的作品') },
          { value: 'invitations', label: tr('共创邀请与参与') },
        ]"
        :disabled="busy"
        @update:model-value="changeTab"
      />
      <template v-else>
        <UiButton
          type="button"
          class="btn"
          :class="{ 'btn-primary': tab === 'mine' }"
          :disabled="busy"
          @click="changeTab('mine')"
        >
          <AppIcon name="music" />{{ tr('我上传的作品') }}</UiButton
        ><UiButton
          type="button"
          class="btn"
          :class="{ 'btn-primary': tab === 'invitations' }"
          :disabled="busy"
          @click="changeTab('invitations')"
        >
          <AppIcon name="users" />{{ tr('共创邀请与参与') }}
        </UiButton>
      </template>
    </nav>
    <form class="workspace-search" role="search" @submit.prevent="filter">
      <label
        >{{ tr('搜索作品')
        }}<GlisseControl
          v-if="glass"
          v-model="search"
          kind="search"
          :label="tr('搜索作品')"
          :max-length="100"
          :placeholder="tr('曲名或谱面标题')" /><input
          v-else
          v-model="search"
          class="input"
          maxlength="100"
          :placeholder="tr('曲名或谱面标题')" /></label
      ><label
        >{{ tr('状态')
        }}<GlisseControl
          v-if="glass"
          kind="select"
          :label="tr('状态')"
          :model-value="status"
          :items="statuses"
          @update:model-value="changeStatus"
        /><select v-else v-model="status" class="select" @change="changeStatus(status)">
          <option v-for="option in statuses" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select></label
      ><UiButton type="submit" class="btn btn-primary" :disabled="busy || current.pending.value">
        <AppIcon name="search" />{{ tr('搜索') }}</UiButton
      ><UiButton
        type="button"
        class="btn btn-ghost"
        :disabled="busy || current.pending.value"
        @click="load"
      >
        <AppIcon name="refresh" />{{ tr('刷新') }}
      </UiButton>
    </form>
    <p v-if="notice" role="status" class="workspace-notice">{{ notice }}</p>
    <p v-if="current.error.value" role="alert" class="account-error">{{ current.error.value }}</p>
    <p v-if="current.pending.value" role="status">{{ tr('正在读取作品…') }}</p>
    <section v-if="tab === 'mine'" class="workspace-list" :aria-label="tr('本人上传的作品')">
      <article
        v-for="row in mine.data.value?.items"
        :key="row.id"
        v-glass-panel
        class="workspace-panel workspace-record"
      >
        <img v-if="row.coverUrl" :src="row.coverUrl" alt="" loading="lazy" />
        <div class="workspace-copy">
          <RouterLink :to="`/my-chart?id=${row.id}`"
            ><h2>{{ row.title }}</h2></RouterLink
          >
          <p>{{ row.scoreTitle }}</p>
          <div v-if="row.aiCredits?.length">
            <AgentByline :items="row.aiCredits" />
            <UiButton
              type="button"
              size="sm"
              variant="glass"
              :disabled="busy"
              @click="toggleAgents(row)"
            >
              {{ row.showAI ? tr('隐藏 AI 署名') : tr('恢复 AI 署名') }}
            </UiButton>
          </div>
          <div class="workspace-badges">
            <span class="difficulty-pill" :data-difficulty="row.difficulty"
              >{{ row.difficulty.toUpperCase() }} · {{ levelLabel(row) }}</span
            ><span>{{
              row.zone === 'quality'
                ? tr('上架')
                : row.zone === 'abstract'
                  ? tr('抽象区')
                  : tr('未上架')
            }}</span
            ><span
              ><AppIcon :name="row.status === 'published' ? 'eye' : 'lock'" :size="14" />{{
                row.status === 'published' ? tr('公开') : tr('私有作品')
              }}</span
            >
          </div>
          <p v-if="row.sealedUntil" class="section-hint">
            <RouterLink :to="{ path: '/event', query: { id: row.eventId, view: 'join' } }"
              ><AppIcon name="lock" :size="14" />{{
                tr('活动封谱 · {0} 自动公开', row.sealedUntil)
              }}</RouterLink
            >
          </p>
          <p v-if="row.statusLocked" class="section-hint">
            <AppIcon name="lock" :size="14" />{{ tr('管理员已锁定可见性：') }}{{ row.lockReason }}
          </p>
        </div>
        <div class="workspace-actions">
          <RevisionLinks :id="row.id" />
          <UiButton type="button" class="btn btn-outline" :disabled="busy" @click="manage(row.id)">
            <AppIcon name="users" :size="16" />{{ tr('共创管理') }}</UiButton
          ><UiButton
            type="button"
            class="btn btn-ghost"
            :disabled="busy || row.statusLocked || (row.status === 'draft' && !row.canPublish)"
            @click="confirm = row"
          >
            {{ row.status === 'published' ? tr('设为私有') : tr('公开作品') }}
          </UiButton>
        </div>
      </article>
    </section>
    <section v-else class="workspace-list" :aria-label="tr('共创邀请')">
      <article
        v-for="row in invites.data.value?.items"
        :key="row.chartId"
        v-glass-panel
        class="workspace-panel"
      >
        <h2>
          <RouterLink v-if="row.detailUrl" :to="`/my-chart?id=${row.chartId}`">{{
            row.title
          }}</RouterLink
          ><span v-else>{{ row.title ?? tr('私有或已不可用的作品') }}</span>
        </h2>
        <p>{{ row.owner.username ?? tr('上传者不可用') }} · {{ memberLabels[row.status] }}</p>
        <small>{{ row.updatedAt }}</small>
        <div class="workspace-actions">
          <UiButton
            v-if="row.canRespond"
            type="button"
            class="btn btn-primary"
            :disabled="busy"
            @click="respond(row, 'accepted')"
          >
            {{ tr('接受邀请') }}</UiButton
          ><UiButton
            v-if="row.canRespond"
            type="button"
            class="btn btn-outline"
            :disabled="busy"
            @click="respond(row, 'declined')"
          >
            {{ tr('拒绝邀请') }}</UiButton
          ><UiButton
            v-if="row.canLeave && row.status === 'accepted'"
            type="button"
            class="btn btn-ghost"
            :disabled="busy"
            @click="respond(row, 'left')"
          >
            {{ tr('退出共创') }}
          </UiButton>
        </div>
      </article>
    </section>
    <p
      v-if="current.data.value && !current.data.value.total && !current.pending.value"
      v-glass-panel
      class="workspace-panel"
    >
      {{ tr('暂无符合条件的作品或邀请。') }}
    </p>
    <ArtistPagination
      v-if="current.data.value"
      :page="current.data.value.page"
      :pages="current.data.value.pages"
      :pending="current.pending.value || busy"
      :label="tr('作品管理翻页')"
      @navigate="
        page = $event;
        load();
      "
    />
    <section
      v-if="selected"
      v-glass-panel
      class="workspace-panel"
      aria-labelledby="workspace-members-heading"
    >
      <header class="workspace-heading">
        <div>
          <h2 id="workspace-members-heading">
            {{ tr('共创管理 ·') }} {{ members.data.value?.chart?.title ?? tr('正在读取') }}
          </h2>
          <p class="section-hint">
            {{ tr('只有上传者可管理邀请。接受共创不会转移作者身份、上传额度或删除权限。') }}
          </p>
        </div>
        <UiButton
          type="button"
          class="btn btn-ghost"
          :aria-label="tr('关闭共创管理')"
          @click="
            selected = 0;
            members.reset();
            users.reset();
          "
        >
          <AppIcon name="close" />
        </UiButton>
      </header>
      <p v-if="members.error.value" class="account-error" role="alert">{{ members.error.value }}</p>
      <ul class="workspace-members">
        <li v-for="member in members.data.value?.items" :key="member.userId">
          <span
            >{{ member.username }}<small>{{ memberLabels[member.status] }}</small></span
          ><UiButton
            v-if="['pending', 'accepted'].includes(member.status)"
            type="button"
            class="btn btn-ghost"
            :disabled="busy"
            @click="remove(member.userId)"
          >
            {{ tr('撤销') }}
          </UiButton>
        </li>
      </ul>
      <ArtistPagination
        v-if="members.data.value"
        :page="members.data.value.page"
        :pages="members.data.value.pages"
        :pending="members.pending.value || busy"
        :label="tr('共创成员翻页')"
        @navigate="members.load('', $event, 'all', selected)"
      />
      <form class="workspace-search" @submit.prevent="users.load(userSearch, 1, 'all', selected)">
        <label
          >{{ tr('搜索社区成员')
          }}<GlisseControl
            v-if="glass"
            v-model="userSearch"
            kind="search"
            :label="tr('搜索社区成员')"
            :max-length="100"
            :placeholder="tr('输入用户名，不按邮箱搜索')" /><input
            v-else
            v-model="userSearch"
            class="input"
            maxlength="100"
            :placeholder="tr('输入用户名，不按邮箱搜索')" /></label
        ><UiButton
          type="submit"
          class="btn btn-outline"
          :disabled="busy || users.pending.value || !userSearch.trim()"
        >
          <AppIcon name="search" />{{ tr('查找成员') }}
        </UiButton>
      </form>
      <p v-if="users.error.value" class="account-error" role="alert">{{ users.error.value }}</p>
      <ul class="workspace-members">
        <li v-for="candidate in users.data.value?.items" :key="candidate.id">
          <span>{{ candidate.username }}</span
          ><UiButton
            type="button"
            class="btn btn-primary"
            :disabled="busy"
            @click="invite(candidate.id)"
          >
            {{ tr('邀请共创') }}
          </UiButton>
        </li>
      </ul>
      <ArtistPagination
        v-if="users.data.value"
        :page="users.data.value.page"
        :pages="users.data.value.pages"
        :pending="busy || users.pending.value"
        :label="tr('成员搜索翻页')"
        @navigate="users.load(userSearch, $event, 'all', selected)"
      />
    </section>
  </template>
  <GlisseSurface
    v-if="glass"
    kind="dialog"
    :open="!!confirm"
    :dismissible="!busy"
    :close-button="false"
    :title="confirmTitle"
    :description="
      mine.error.value ? confirmDescription + ' ' + mine.error.value : confirmDescription
    "
    @update:open="
      (open) => {
        if (!open && !busy) confirm = null;
      }
    "
  >
    <UiButton type="button" :disabled="busy" @click="confirm = null">{{ tr('取消') }}</UiButton>
    <UiButton type="button" variant="filled" :disabled="busy" :loading="busy" @click="visibility">{{
      tr('确认更改')
    }}</UiButton>
  </GlisseSurface>
  <dialog
    v-else
    ref="dialog"
    class="workspace-confirm"
    aria-labelledby="workspace-visibility-heading"
    @cancel.prevent="!busy && (confirm = null)"
  >
    <template v-if="confirm"
      ><h2 id="workspace-visibility-heading">
        {{ confirmTitle }}
      </h2>
      <p>{{ confirmDescription }}</p>
      <p v-if="mine.error.value" role="alert" class="account-error">{{ mine.error.value }}</p>
      <div class="workspace-actions">
        <UiButton type="button" class="btn btn-ghost" :disabled="busy" @click="confirm = null">{{
          tr('取消')
        }}</UiButton
        ><UiButton type="button" class="btn btn-primary" :disabled="busy" @click="visibility">{{
          tr('确认更改')
        }}</UiButton>
      </div></template
    >
  </dialog>
</template>
<style scoped>
.workspace-tabs,
.workspace-actions,
.workspace-badges,
.workspace-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.workspace-tabs {
  margin-bottom: 20px;
}
.workspace-search {
  display: flex;
  align-items: end;
  gap: 12px;
  flex-wrap: wrap;
  margin: 20px 0;
}
.workspace-search label {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 7px;
  min-width: 0;
}
.workspace-search label:first-child {
  flex: 1;
  min-width: 160px;
}
.workspace-search label:nth-child(2) {
  min-width: 130px;
}
.workspace-search input,
.workspace-search select {
  width: 100%;
}
.workspace-search :deep(.lg-input) {
  max-width: 100%;
}
.workspace-tabs :deep(.glisse-control-host) {
  max-width: 100%;
}
.workspace-list {
  display: grid;
  gap: 14px;
}
.workspace-panel {
  padding: 24px;
  border: 1px solid var(--color-base-300);
  border-radius: 20px;
  background: var(--color-base-100);
  margin-bottom: 16px;
  min-width: 0;
}
.workspace-record {
  display: flex;
  align-items: center;
  gap: 18px;
  margin: 0;
}
.workspace-record > img {
  width: 84px;
  height: 84px;
  object-fit: cover;
  border-radius: 12px;
  flex-shrink: 0;
}
.workspace-copy {
  flex: 1;
  min-width: 0;
}
.workspace-copy h2 {
  overflow-wrap: anywhere;
  font-size: 1.125rem;
}
.workspace-copy > p {
  font-size: 0.875rem;
  opacity: 0.7;
}
.workspace-badges {
  font-size: 0.75rem;
  margin-top: 8px;
}
.workspace-badges > span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.workspace-actions {
  margin-top: 12px;
}
.workspace-heading {
  justify-content: space-between;
}
.workspace-heading h2 {
  font-size: 1.25rem;
}
.workspace-members {
  list-style: none;
  padding: 0;
}
.workspace-members li {
  display: flex;
  flex-wrap: wrap;
  overflow-wrap: anywhere;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid var(--color-base-300);
}
.workspace-members small {
  display: block;
  opacity: 0.6;
}
.workspace-notice {
  padding: 12px 16px;
  background: color-mix(in srgb, var(--color-primary) 10%, var(--color-base-100));
  border-radius: 12px;
}
.workspace-confirm[open] {
  position: fixed;
  inset: 0;
  z-index: 90;
  max-width: min(460px, calc(100vw - 32px));
  margin: auto;
  border: 1px solid var(--color-base-300);
  border-radius: 24px;
  padding: 28px;
  background: var(--color-base-100);
  color: var(--color-base-content);
  box-shadow: 0 12px 80px #0005;
}
.workspace-confirm h2 {
  font-size: 1.375rem;
  margin-bottom: 12px;
}
.workspace-confirm p {
  line-height: 1.75;
}
.workspace-confirm::backdrop {
  background: #0005;
}
@media (max-width: 700px) {
  .workspace-record {
    flex-wrap: wrap;
    align-items: start;
  }
  .workspace-record > .workspace-actions {
    width: 100%;
    margin-top: 0;
  }
  .workspace-panel {
    padding: 18px;
  }
  .workspace-record > img {
    width: 64px;
    height: 64px;
  }
  .workspace-actions .btn {
    min-height: 44px;
  }
  .workspace-search > :is(.btn, .ui-action) {
    flex: 1;
  }
}
</style>
