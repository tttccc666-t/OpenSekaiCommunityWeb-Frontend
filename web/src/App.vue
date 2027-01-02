<script setup lang="ts">
import ReleaseDot from './features/community/ReleaseDot.vue';
import { tr } from './i18n';

import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from './components/AppIcon.vue';
import PublicAvatar from './components/PublicAvatar.vue';
import SelectMenu from './components/SelectMenu.vue';
import WelcomeTour from './features/tour/WelcomeTour.vue';
import FestivalLayer from './features/festival/FestivalLayer.vue';
import { active, more, navigationGroups, tabletQuery } from './lib/navigation';
import TabletRail from './components/TabletRail.vue';
import { surfaceStyle, theme } from './lib/preferences';
import GameNavigation from './features/game/GameNavigation.vue';
import GameTapEffect from './features/game/GameTapEffect.vue';
import GlisseNavigation from './features/glass/GlisseNavigation.vue';
import GlisseBackdrop from './features/glass/GlisseBackdrop.vue';
import { applicationHistoryBase } from './lib/appBase';
import { useAccount } from './features/account/useAccount';
import BanNotice from './features/account/BanNotice.vue';
import PreviewDock from './features/charts/PreviewDock.vue';
import { providePlaybackFocus } from './lib/playbackFocus';
import { providePreview } from './features/charts/previewSession';
providePlaybackFocus();
const audio = providePreview();
const account = useAccount();
const preview = applicationHistoryBase(location.pathname, import.meta.env.BASE_URL) === '/next/';
const accountUser = computed(() => account.session.value?.user);
watch(
  () => accountUser.value?.id,
  (id) => {
    const viewer = audio.track.value?.viewerId;
    if (viewer !== undefined && viewer !== id) audio.close();
  },
  { flush: 'sync' },
);
onMounted(account.refresh);
const opened = ref(false);
const showMore = ref(false);
function isExtra(path: string) {
  return more.some((link) => link.to !== '/settings' && active(link, path));
}
async function toggleMore() {
  showMore.value = !showMore.value;
  if (showMore.value) {
    await nextTick();
    navigation.value?.querySelector('.navigation-extras')?.scrollIntoView?.({ block: 'nearest' });
  }
}
const navigation = ref<HTMLElement>();
const menuButton = ref<HTMLButtonElement>();
const glassNavigationFailed = ref(false);
const glassNavigation = computed(
  () => surfaceStyle.value === 'glass' && !glassNavigationFailed.value,
);
let previousOverflow = '';
const desktopNavigation =
  typeof matchMedia === 'function' ? matchMedia('(min-width: 901px)') : null;
const railMedia = typeof matchMedia === 'function' ? matchMedia(tabletQuery) : null;
const railWidth = ref(railMedia?.matches ?? false);
const tablet = computed(() => railWidth.value && theme.value !== 'game');
function updateRail() {
  railWidth.value = !!railMedia?.matches;
  opened.value = false;
}
function updateNavigation() {
  if (desktopNavigation?.matches && !tablet.value) opened.value = false;
}
onMounted(() => {
  desktopNavigation?.addEventListener('change', updateNavigation);
  railMedia?.addEventListener('change', updateRail);
});
watch(opened, async (value) => {
  if (value) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    await nextTick();
    if (opened.value) navigation.value?.querySelector<HTMLElement>('a,button')?.focus();
  } else {
    document.body.style.overflow = previousOverflow;
    // Restore focus only after Vue has removed inert from the opener's bar.
    await nextTick();
    if (!opened.value) menuButton.value?.focus();
  }
});
onBeforeUnmount(() => {
  desktopNavigation?.removeEventListener('change', updateNavigation);
  railMedia?.removeEventListener('change', updateRail);
  if (opened.value) document.body.style.overflow = previousOverflow;
});
function trapNavigation(event: KeyboardEvent) {
  if (!opened.value || event.key !== 'Tab') return;
  const links = Array.from(
    navigation.value?.querySelectorAll<HTMLElement>('a,button:not(:disabled)') ?? [],
  );
  const first = links[0],
    last = links.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}
function closeNavigation(event: MouseEvent) {
  // A link to the current route does not trigger the route watcher, but it
  // should still dismiss the mobile drawer. Disabled migration labels aren't
  // links and deliberately do not dismiss it.
  if (event.target instanceof Element && event.target.closest('a')) opened.value = false;
}
const route = useRoute();
const reviewing = computed(() => route.path === '/preview' && route.query.replay !== undefined);
const campaign = computed(() => route.path === '/event' || reviewing.value);
watch(
  reviewing,
  (active) => {
    if (active) audio.close();
  },
  { immediate: true },
);
watch(
  () => route.fullPath,
  () => {
    opened.value = false;
  },
);
watch(theme, () => {
  opened.value = false;
});
watch(surfaceStyle, () => {
  opened.value = false;
  glassNavigationFailed.value = false;
});
watch(
  () => route.path,
  (path) => {
    showMore.value = isExtra(path);
  },
  { immediate: true },
);
function refocusSearch() {
  if (route.path === '/' && route.hash === '#catalog-search')
    document.getElementById('catalog-search')?.focus();
}
const groups = computed(() =>
  navigationGroups(!!(accountUser.value?.isAdmin || accountUser.value?.isOwner)),
);
</script>
<template>
  <a class="skip-link" href="#main">{{ tr('跳到主要内容') }}</a>
  <template v-if="!campaign">
    <GlisseBackdrop v-if="surfaceStyle === 'glass'" />
    <GlisseNavigation
      v-if="glassNavigation"
      :game="theme === 'game'"
      :tablet="tablet"
      @error="glassNavigationFailed = true"
    />
    <GameNavigation v-else-if="theme === 'game'" />
    <TabletRail v-else-if="tablet" :authenticated="!!accountUser" :inert="opened || undefined">
      <button
        type="button"
        class="btn btn-ghost btn-square"
        ref="menuButton"
        data-tour-menu
        :aria-label="tr('打开导航')"
        :aria-expanded="opened"
        aria-controls="app-navigation"
        @click="opened = true"
      >
        <AppIcon name="menu" :size="22" />
      </button>
    </TabletRail>
    <div v-else class="mobile-bar" :inert="opened || undefined">
      <button
        class="btn btn-ghost btn-square"
        ref="menuButton"
        data-tour-menu
        :aria-label="tr('打开导航')"
        :aria-expanded="opened"
        aria-controls="app-navigation"
        @click="opened = !opened"
      >
        <AppIcon name="menu" :size="23" />
      </button>
      <RouterLink to="/" class="mobile-brand">Open Sekai <small>Community Web</small></RouterLink>
      <RouterLink
        class="btn btn-ghost btn-square"
        :to="{ path: '/', query: route.path === '/' ? route.query : {}, hash: '#catalog-search' }"
        @click="refocusSearch"
        data-tour-search
        :aria-label="tr('搜索社区')"
        ><AppIcon name="search" :size="22"
      /></RouterLink>
      <RouterLink
        class="mobile-account"
        :to="accountUser ? '/account' : '/login'"
        :aria-label="accountUser ? tr('我的账户') : tr('登录 / 注册')"
      >
        <PublicAvatar
          v-if="accountUser"
          :url="accountUser.avatarUrl || ''"
          :name="accountUser.username"
          :size="34"
        />
        <AppIcon v-else name="user" :size="22" />
      </RouterLink>
    </div>
    <button
      v-if="opened"
      class="drawer-overlay"
      :aria-label="tr('关闭导航')"
      @click="opened = false"
    />
    <aside
      v-if="theme !== 'game' && !glassNavigation"
      ref="navigation"
      id="app-navigation"
      class="app-sidebar"
      :class="{ opened, 'tablet-drawer': tablet }"
      :role="opened ? 'dialog' : undefined"
      :aria-modal="opened ? true : undefined"
      :aria-label="opened ? tr('社区导航') : undefined"
      @keydown="trapNavigation"
      @keydown.esc="opened = false"
      @click="closeNavigation"
    >
      <RouterLink to="/" class="brand"
        ><AppIcon name="music" :size="28" /><span
          ><b>Open Sekai</b><small>Community Web</small></span
        ></RouterLink
      >
      <div class="navigation-sections">
        <nav
          v-for="(group, index) in groups"
          :key="group.label"
          :class="['primary-navigation', 'secondary-navigation', 'navigation-extras'][index]"
          :aria-label="index === 0 ? tr('主导航') : group.label"
        >
          <button
            v-if="index === 2"
            class="navigation-link navigation-expand"
            type="button"
            :aria-expanded="showMore"
            @click="toggleMore"
          >
            <AppIcon name="more" />{{ tr('更多') }}<AppIcon name="arrow" :size="16" />
          </button>
          <RouterLink
            v-for="link in group.entries"
            v-show="showMore || !isExtra(link.to)"
            :key="link.to"
            class="navigation-link"
            :to="link.to"
            :class="{ selected: active(link, route.path) }"
            ><AppIcon :name="link.icon" />{{ link.label
            }}<ReleaseDot v-if="link.to === '/announcements'"
          /></RouterLink>
        </nav>
      </div>
      <RouterLink
        :to="accountUser ? '/account' : '/login'"
        class="navigation-link account-entry"
        exact-active-class="selected"
      >
        <PublicAvatar
          v-if="accountUser"
          :url="accountUser.avatarUrl || ''"
          :name="accountUser.username"
          :size="26"
        /><AppIcon v-else name="user" /><span class="account-entry-copy">{{
          accountUser ? tr('我的账户') : tr('登录 / 注册')
        }}</span>
      </RouterLink>
    </aside>
    <nav
      v-if="theme !== 'game' && !glassNavigation && !tablet"
      class="mobile-navigation"
      :aria-label="tr('快捷导航')"
      :inert="opened || undefined"
    >
      <RouterLink to="/" exact-active-class="selected"
        ><AppIcon name="home" /><span>{{ tr('广场') }}</span></RouterLink
      >
      <RouterLink
        to="/artists"
        :class="{ selected: route.path === '/artists' || route.path === '/artist' }"
        ><AppIcon name="users" /><span>{{ tr('谱师') }}</span></RouterLink
      >
      <RouterLink to="/upload" class="mobile-publish" exact-active-class="selected"
        ><AppIcon name="add-square" /><span>{{ tr('发布') }}</span></RouterLink
      >
      <RouterLink to="/inbox" exact-active-class="selected"
        ><AppIcon name="bell" /><span>{{ tr('消息') }}</span></RouterLink
      >
      <RouterLink
        :to="accountUser ? '/account' : '/login'"
        :class="{ selected: ['/account', '/login'].includes(route.path) }"
        ><AppIcon name="user" /><span>{{ tr('我的') }}</span></RouterLink
      >
    </nav>
  </template>
  <div
    :class="
      campaign
        ? reviewing
          ? 'replay-site'
          : 'event-site'
        : { 'app-main': true, 'game-main': theme === 'game', 'tablet-layout': tablet }
    "
    :data-theme="campaign ? 'ojsk-dark' : undefined"
    :inert="opened || undefined"
  >
    <p v-if="!campaign && glassNavigationFailed" class="inline-error" role="status">
      {{ tr('液态玻璃导航未能加载，已保留标准导航。可在设置中重新选择材质后重试。') }}
    </p>
    <p v-if="!campaign && preview" class="migration-notice" role="status">
      <AppIcon name="info" :size="16" />
      {{ tr('重构预览 · 新旧数据互通，功能正在分批迁移。发现问题请保留操作步骤与错误提示。') }}
    </p>
    <main id="main" tabindex="-1">
      <BanNotice
        v-if="account.ban?.value && route.matched.length && !campaign && route.path !== '/login'"
        context="session"
        :until="account.ban.value.until"
        @dismiss="account.dismissBan"
      />
      <RouterView v-slot="{ Component, route: currentRoute }">
        <Transition name="page" mode="out-in">
          <div :key="currentRoute.path" class="page-content"><component :is="Component" /></div>
        </Transition>
      </RouterView>
    </main>
    <footer v-if="!campaign" class="site-footer">
      <span>OpenSekai Community Web</span
      ><span>{{ tr('本站与 OpenSekai 无合作、附属或官方关联，仅为玩家自制谱资源站。') }}</span>
    </footer>
  </div>
  <PreviewDock
    v-if="!reviewing"
    :class="{ 'on-campaign': campaign }"
    :tablet="!campaign && tablet"
    :inert="opened || undefined"
  />
  <SelectMenu />
  <GameTapEffect v-if="!campaign && theme === 'game'" />
  <WelcomeTour v-if="!campaign" />
  <FestivalLayer :navigation-open="opened" />
</template>
<style>
html:has(.event-site) {
  scroll-padding-top: 0;
}
.event-site[data-theme] {
  position: relative;
  --event-night: #0e132c;
  --color-base-100: #191f3b;
  --color-base-200: var(--event-night);
  --color-base-300: #424865;
  --color-primary: #c9b6ff;
  --color-primary-content: #1c1339;
  --surface-border: rgb(213 219 255 / 20%);
  --panel-glass: rgb(42 46 84 / 48%);
  --lg-fill: var(--color-primary);
  --lg-foreground: var(--color-base-content);
  min-height: 100dvh;
  color: var(--color-base-content);
  background: var(--event-night);
  padding-bottom: calc(48px + var(--preview-space, 0px) + env(safe-area-inset-bottom));
}
.event-site main#main {
  max-width: none;
}
.replay-site {
  position: relative;
  background: #10101c;
  min-height: 100dvh;
  color: #f8f6ff;
}
.replay-site main#main {
  max-width: none;
  padding: 0;
  margin: 0;
}
</style>
