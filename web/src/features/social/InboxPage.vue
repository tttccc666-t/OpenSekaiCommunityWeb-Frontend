<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiButton from '../../components/UiButton.vue';
import UiLink from '../../components/UiLink.vue';

import { computed, nextTick, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import ArtistPagination from '../artists/ArtistPagination.vue';
import { useAccount } from '../account/useAccount';
import { socialRoute, type InboxItem } from './contract';
import { useInbox } from './useSocial';
import NotificationChannels from '../notification-channels/NotificationChannels.vue';

const account = useAccount();
const inbox = useInbox();
const route = useRoute();
const router = useRouter();
const filter = computed(() => (route.query.filter === 'unread' ? 'unread' : 'all'));
const page = computed(() => {
  const value = Number(route.query.page ?? 1);
  return Number.isSafeInteger(value) && value >= 1 ? value : 1;
});
const locked = computed(() => inbox.pending.value || inbox.busy.value);
const refreshingIdentity = ref(false);
async function refreshIdentity() {
  refreshingIdentity.value = true;
  await account.refresh();
  refreshingIdentity.value = false;
}
function navigate(target: number, nextFilter: 'all' | 'unread' = filter.value) {
  void router.push({
    path: '/inbox',
    query: {
      ...(target > 1 ? { page: target } : {}),
      ...(nextFilter === 'unread' ? { filter: 'unread' } : {}),
    },
  });
}
function icon(type: string) {
  if (type === 'chart_revision') return 'history';
  if (['like', 'follow'].includes(type)) return 'heart';
  if (['listing', 'listing_result', 'chart_listing', 'verification'].includes(type))
    return 'shield';
  if (['comment', 'reply'].includes(type)) return 'mail';
  return 'bell';
}
function date(value: string) {
  return value.replace('T', ' ').slice(0, 16);
}
async function open(item: InboxItem) {
  const target = socialRoute(item.url);
  if (!target || locked.value) return;
  if (!item.isRead && !(await inbox.read(item.id))) return;
  void router.push(target);
}
watch(
  () => [
    account.session.value?.user?.id ?? null,
    account.session.value?.csrf,
    page.value,
    filter.value,
  ],
  () => {
    if (account.session.value?.user) void inbox.load(page.value, filter.value);
  },
  { immediate: true },
);
if (!account.session.value && !account.pending.value) void refreshIdentity();
watch(
  [() => route.hash, () => account.session.value?.user?.id],
  async ([hash, user]) => {
    if (hash !== '#notification-channel-heading' || !user) return;
    await nextTick();
    if (route.path === '/inbox' && route.hash === hash)
      document.getElementById('notification-channel-heading')?.scrollIntoView?.({ block: 'start' });
  },
  { immediate: true, flush: 'post' },
);
</script>
<template>
  <section class="inbox-page" aria-labelledby="inbox-heading">
    <header class="inbox-header">
      <div class="inbox-title">
        <span class="inbox-title-icon"><AppIcon name="bell" :size="25" /></span>
        <div>
          <h1 id="inbox-heading">{{ tr('站内消息') }}</h1>
          <p>{{ tr('每一次回应，都在这里相遇。') }}</p>
        </div>
      </div>
      <span v-if="inbox.result.value" class="inbox-unread"
        >{{ inbox.result.value.unreadCount }} {{ tr('条未读') }}</span
      >
    </header>
    <div v-if="account.pending.value || refreshingIdentity" class="inbox-empty" role="status">
      <span class="loading loading-spinner" />
      <p>{{ tr('正在确认登录状态…') }}</p>
    </div>
    <div v-else-if="!account.session.value?.user" class="inbox-empty">
      <AppIcon name="mail" :size="38" />
      <h2>{{ tr('登录后接收社区动态') }}</h2>
      <p>{{ tr('谱面评论、点赞和审核结果会送达你的消息箱。') }}</p>
      <UiLink
        variant="filled"
        class="btn btn-primary"
        :to="{ path: '/login', query: { return: '/inbox' } }"
        ><AppIcon name="login" :size="17" />{{ tr('登录社区') }}</UiLink
      >
      <UiButton v-if="account.error.value" class="btn btn-ghost" @click="refreshIdentity">
        {{ tr('重新检查登录状态') }}
      </UiButton>
    </div>
    <template v-else>
      <div class="inbox-toolbar">
        <nav class="inbox-filters" :aria-label="tr('消息筛选')">
          <UiButton
            :class="{ selected: filter === 'all' }"
            :variant="filter === 'all' ? 'filled' : 'glass'"
            :aria-pressed="filter === 'all'"
            :disabled="locked"
            @click="navigate(1, 'all')"
          >
            {{ tr('全部消息') }}</UiButton
          ><UiButton
            :class="{ selected: filter === 'unread' }"
            :variant="filter === 'unread' ? 'filled' : 'glass'"
            :aria-pressed="filter === 'unread'"
            :disabled="locked"
            @click="navigate(1, 'unread')"
          >
            {{ tr('只看未读') }}
          </UiButton>
        </nav>
        <div class="inbox-actions">
          <UiButton
            class="btn btn-ghost"
            :disabled="locked"
            :aria-label="tr('刷新消息')"
            @click="inbox.load(page, filter)"
          >
            <AppIcon name="clock" :size="17" /><span>{{ tr('刷新') }}</span></UiButton
          ><UiButton
            class="btn btn-outline"
            :disabled="locked || !inbox.result.value?.unreadCount"
            @click="inbox.read()"
          >
            <AppIcon name="check" :size="17" />{{ tr('全部已读') }}
          </UiButton>
        </div>
      </div>
      <p v-if="inbox.error.value" class="inbox-error" role="alert">{{ inbox.error.value }}</p>
      <p v-if="inbox.notice.value" class="inbox-notice" role="status">{{ inbox.notice.value }}</p>
      <div v-if="inbox.pending.value && !inbox.result.value" class="inbox-empty" role="status">
        <span class="loading loading-spinner" />
        <p>{{ tr('正在打开消息箱…') }}</p>
      </div>
      <div v-else-if="inbox.result.value?.items.length === 0" class="inbox-empty">
        <span class="inbox-empty-icon"><AppIcon name="mail" :size="32" /></span>
        <h2>{{ filter === 'unread' ? tr('暂时没有未读消息') : tr('消息箱还是空的') }}</h2>
        <p>
          {{
            filter === 'unread'
              ? tr('新消息送达时，会出现在这里。')
              : tr('发布谱面、参与交流，和社区建立新的连接。')
          }}
        </p>
        <UiLink class="btn btn-outline" to="/">{{ tr('去谱面广场') }}</UiLink>
      </div>
      <ol v-else class="inbox-list" :aria-busy="locked">
        <li
          v-for="item in inbox.result.value?.items"
          :key="item.id"
          v-glass-panel
          class="inbox-message"
          :class="{ unread: !item.isRead }"
        >
          <span class="inbox-message-icon"><AppIcon :name="icon(item.type)" :size="20" /></span>
          <div class="inbox-message-content">
            <div class="inbox-message-heading">
              <h2>
                <button
                  v-if="item.type === 'chart_revision' && item.url"
                  class="revision-title"
                  :disabled="locked"
                  @click="open(item)"
                >
                  {{ item.title }}
                </button>
                <template v-else>{{ item.title || tr('社区消息') }}</template>
              </h2>
              <span v-if="!item.isRead" class="inbox-new">{{ tr('未读') }}</span>
            </div>
            <p v-if="item.body" class="inbox-body">{{ item.body }}</p>
            <div class="inbox-message-footer">
              <time>{{ date(item.createdAt) }}</time>
              <div class="inbox-message-actions">
                <UiButton
                  v-if="!item.isRead"
                  class="btn btn-ghost"
                  :disabled="locked"
                  @click="inbox.read(item.id)"
                >
                  <AppIcon name="check" :size="15" />{{ tr('标为已读') }}</UiButton
                ><UiButton
                  v-if="item.url"
                  class="btn btn-ghost inbox-open"
                  :disabled="locked"
                  @click="open(item)"
                >
                  {{ item.type === 'chart_revision' ? tr('查看差异') : tr('查看详情')
                  }}<AppIcon name="arrow" :size="15" />
                </UiButton>
              </div>
            </div>
          </div>
        </li>
      </ol>
      <ArtistPagination
        v-if="inbox.result.value"
        :page="inbox.result.value.page"
        :pages="inbox.result.value.pages"
        :pending="locked"
        :label="tr('站内消息分页')"
        @navigate="navigate"
      />
    </template>
  </section>
  <NotificationChannels />
</template>
<style scoped>
.revision-title {
  font: inherit;
  cursor: pointer;
  text-align: start;
  overflow-wrap: anywhere;
  color: inherit;
}
.revision-title:hover,
.revision-title:focus-visible {
  color: var(--color-primary);
  text-decoration: underline;
}
.inbox-page {
  max-width: 960px;
  margin: 28px auto 64px;
  min-width: 0;
}
.inbox-header,
.inbox-title,
.inbox-toolbar,
.inbox-actions,
.inbox-message-heading,
.inbox-message-footer,
.inbox-message-actions {
  display: flex;
  align-items: center;
}
.inbox-header {
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 30px;
}
.inbox-title {
  gap: 16px;
  min-width: 0;
}
.inbox-title-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 54px;
  aspect-ratio: 1;
  border-radius: 18px;
  color: var(--color-primary);
  background: var(--color-secondary);
}
.inbox-title h1 {
  font-size: clamp(1.5rem, 3vw, 2rem);
  letter-spacing: -0.04em;
  line-height: 1.5;
}
.inbox-title p,
.inbox-message-footer time {
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
  font-size: 0.75rem;
}
.inbox-title p {
  margin-top: 5px;
}
.inbox-unread {
  padding: 8px 12px;
  border: 1px solid var(--color-base-300);
  border-radius: 20px;
  color: var(--color-primary);
  font-size: 0.75rem;
  white-space: nowrap;
}
.inbox-toolbar {
  flex-wrap: wrap;
  gap: 12px;
  justify-content: space-between;
  margin-bottom: 18px;
}
.inbox-filters {
  display: flex;
  padding: 4px;
  border-radius: 12px;
  background: var(--color-base-200);
  gap: 4px;
}
.inbox-filters button:not(.lg-button) {
  border: 0;
  padding: 11px 18px;
  min-height: 44px;
  background: transparent;
  border-radius: 9px;
  color: inherit;
  font-size: 0.75rem;
  cursor: pointer;
  transition:
    background 0.2s,
    color 0.2s;
}
.inbox-filters button:not(.lg-button).selected {
  color: var(--color-primary);
  background: var(--color-base-100);
  box-shadow: 0 2px 8px #00000007;
}
.inbox-actions {
  gap: 6px;
}
.inbox-actions .btn,
.inbox-message-actions .btn {
  min-height: 40px;
  height: auto;
  font-size: 0.75rem;
}
.inbox-list {
  display: grid;
  list-style: none;
  padding: 0;
  gap: 10px;
}
.inbox-message {
  display: flex;
  gap: 16px;
  border-radius: 16px;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  padding: 20px;
  min-width: 0;
  transition:
    background 0.2s,
    border-color 0.2s;
  animation: inbox-enter 0.24s ease-out both;
}
.inbox-message.unread {
  border-color: color-mix(in srgb, var(--color-primary) 20%, var(--color-base-300));
  background: color-mix(in srgb, var(--color-primary) 3%, var(--color-base-100));
}
.inbox-message-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 13px;
  flex-shrink: 0;
  color: var(--color-primary);
  background: var(--color-secondary);
}
.inbox-message-content {
  flex: 1;
  min-width: 0;
}
.inbox-message-heading {
  flex-wrap: wrap;
  gap: 8px;
}
.inbox-message h2 {
  font-size: 0.875rem;
  line-height: 1.7;
  font-weight: 650;
  overflow-wrap: anywhere;
}
.inbox-new {
  flex-shrink: 0;
  border-radius: 5px;
  background: var(--color-secondary);
  color: var(--color-primary);
  padding: 2px 6px;
  font-size: 0.625rem;
}
.inbox-body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.8125rem;
  line-height: 1.85;
  color: color-mix(in srgb, var(--color-base-content) 75%, transparent);
  margin-top: 8px;
}
.inbox-message-footer {
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 10px;
}
.inbox-message-actions {
  gap: 2px;
  flex-wrap: wrap;
}
.inbox-open {
  color: var(--color-primary);
}
.inbox-empty {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 14px;
  padding: 64px 20px;
  border: 1px dashed var(--color-base-300);
  border-radius: 20px;
}
.inbox-empty h2 {
  font-size: 1.125rem;
}
.inbox-empty p {
  max-width: 370px;
  font-size: 0.8125rem;
  line-height: 1.8;
  color: color-mix(in srgb, var(--color-base-content) 60%, transparent);
}
.inbox-empty-icon {
  color: var(--color-primary);
}
.inbox-error,
.inbox-notice {
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
  padding: 12px 16px;
  border-radius: 12px;
  margin-bottom: 14px;
}
.inbox-error {
  background: color-mix(in srgb, #d65353 10%, transparent);
}
.inbox-notice {
  background: var(--color-secondary);
  color: var(--color-primary);
}
@keyframes inbox-enter {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (max-width: 600px) {
  .inbox-page {
    margin-top: 12px;
  }
  .inbox-header {
    align-items: flex-start;
    margin-bottom: 24px;
  }
  .inbox-title {
    gap: 10px;
  }
  .inbox-title-icon {
    width: 44px;
    border-radius: 14px;
  }
  .inbox-title p {
    font-size: 0.6875rem;
  }
  .inbox-unread {
    padding: 6px 9px;
    font-size: 0.625rem;
    margin-top: 5px;
  }
  .inbox-toolbar {
    gap: 10px;
  }
  .inbox-filters {
    flex: 1;
  }
  .inbox-filters button:not(.lg-button) {
    flex: 1;
    padding-inline: 10px;
  }
  .inbox-actions {
    margin-left: auto;
  }
  .inbox-message {
    padding: 15px 12px;
    gap: 10px;
    border-radius: 13px;
  }
  .inbox-message-icon {
    width: 32px;
    height: 32px;
    border-radius: 10px;
  }
  .inbox-message h2 {
    font-size: 0.8125rem;
  }
  .inbox-message-footer {
    margin-top: 12px;
  }
  .inbox-message-actions {
    margin-left: auto;
  }
  .inbox-message-actions .btn {
    padding-inline: 6px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .inbox-message {
    animation: none;
    transition: none;
  }
  .inbox-filters button:not(.lg-button) {
    transition: none;
  }
}
</style>
