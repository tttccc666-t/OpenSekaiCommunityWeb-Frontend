<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from './components/AppIcon.vue';
import SelectMenu from './components/SelectMenu.vue';
import WelcomeTour from './features/tour/WelcomeTour.vue';
import { active, navigationGroups, tabletQuery } from './lib/navigation';
import TabletRail from './components/TabletRail.vue';
import { surfaceStyle, theme } from './lib/preferences';
import GameNavigation from './features/game/GameNavigation.vue';
import GameTapEffect from './features/game/GameTapEffect.vue';
import GlisseNavigation from './features/glass/GlisseNavigation.vue';
import GlisseBackdrop from './features/glass/GlisseBackdrop.vue';
import { applicationHistoryBase } from './lib/appBase';
import { useAccount } from './features/account/useAccount';
const account = useAccount();
const preview = applicationHistoryBase(location.pathname, import.meta.env.BASE_URL) === '/next/';
const accountUser = computed(() => account.session.value?.user);
onMounted(account.refresh);
const opened = ref(false);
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
const groups = computed(() =>
  navigationGroups(!!(accountUser.value?.isAdmin || accountUser.value?.isOwner)),
);
</script>
<template>
  <GlisseBackdrop v-if="surfaceStyle === 'glass'" />
  <a class="skip-link" href="#main">跳到主要内容</a>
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
      aria-label="打开导航"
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
      aria-label="打开导航"
      :aria-expanded="opened"
      aria-controls="app-navigation"
      @click="opened = !opened"
    >
      <AppIcon name="menu" />
    </button>
    <RouterLink to="/" class="mobile-brand">Open Sekai <small>Community Web</small></RouterLink>
    <RouterLink class="btn btn-ghost btn-square" to="/#catalog-search" aria-label="搜索社区"
      ><AppIcon name="search"
    /></RouterLink>
  </div>
  <button v-if="opened" class="drawer-overlay" aria-label="关闭导航" @click="opened = false" />
  <aside
    v-if="theme !== 'game' && !glassNavigation"
    ref="navigation"
    id="app-navigation"
    class="app-sidebar"
    :class="{ opened, 'tablet-drawer': tablet }"
    :role="opened ? 'dialog' : undefined"
    :aria-modal="opened ? true : undefined"
    :aria-label="opened ? '社区导航' : undefined"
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
        :class="index === 0 ? 'primary-navigation' : 'secondary-navigation'"
        :aria-label="index === 0 ? '主导航' : group.label"
      >
        <h2>{{ group.label }}</h2>
        <RouterLink
          v-for="link in group.entries"
          :key="link.to"
          class="navigation-link"
          :to="link.to"
          :class="{ selected: active(link, route.path) }"
          ><AppIcon :name="link.icon" />{{ link.label }}</RouterLink
        >
      </nav>
    </div>
    <RouterLink
      :to="accountUser ? '/account' : '/login'"
      class="navigation-link account-entry"
      exact-active-class="selected"
    >
      <AppIcon :name="accountUser ? 'user' : 'login'" /><span class="account-entry-copy">{{
        accountUser ? '我的账户' : '登录社区'
      }}</span>
    </RouterLink>
  </aside>
  <nav
    v-if="theme !== 'game' && !glassNavigation && !tablet"
    class="mobile-navigation"
    aria-label="快捷导航"
    :inert="opened || undefined"
  >
    <RouterLink to="/" exact-active-class="selected"
      ><AppIcon name="grid" /><span>广场</span></RouterLink
    >
    <RouterLink
      to="/artists"
      :class="{ selected: route.path === '/artists' || route.path === '/artist' }"
      ><AppIcon name="users" /><span>谱师</span></RouterLink
    >
    <RouterLink to="/upload" class="mobile-publish" exact-active-class="selected"
      ><AppIcon name="plus" /><span>发布</span></RouterLink
    >
    <RouterLink to="/inbox" exact-active-class="selected"
      ><AppIcon name="mail" /><span>消息</span></RouterLink
    >
    <RouterLink
      :to="accountUser ? '/account' : '/login'"
      :class="{ selected: ['/account', '/login'].includes(route.path) }"
      ><AppIcon name="user" /><span>我的</span></RouterLink
    >
  </nav>
  <div
    class="app-main"
    :class="{ 'game-main': theme === 'game', 'tablet-layout': tablet }"
    :inert="opened || undefined"
  >
    <p v-if="glassNavigationFailed" class="inline-error" role="status">
      液态玻璃导航未能加载，已保留标准导航。可在设置中重新选择材质后重试。
    </p>
    <p v-if="preview" class="migration-notice" role="status">
      <AppIcon name="info" :size="16" />
      重构预览 · 新旧数据互通，功能正在分批迁移。发现问题请保留操作步骤与错误提示。
    </p>
    <main id="main" tabindex="-1">
      <RouterView v-slot="{ Component, route: currentRoute }">
        <Transition name="page" mode="out-in">
          <div :key="currentRoute.path" class="page-content"><component :is="Component" /></div>
        </Transition>
      </RouterView>
    </main>
    <footer class="site-footer">
      <span>OpenSekai Community Web</span
      ><span>本站与 OpenSekai 无合作、附属或官方关联，仅为玩家自制谱资源站。</span>
    </footer>
  </div>
  <SelectMenu />
  <GameTapEffect v-if="theme === 'game'" />
  <WelcomeTour />
</template>
