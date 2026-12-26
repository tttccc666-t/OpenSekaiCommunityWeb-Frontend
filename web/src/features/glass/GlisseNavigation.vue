<script setup lang="ts">
import { tr, language } from '../../i18n';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import TabletRail from '../../components/TabletRail.vue';
import { theme } from '../../lib/preferences';
import { useAccount } from '../account/useAccount';
import type { NavigationHandle, NavigationState } from './navigationRuntime';

const props = defineProps<{ game?: boolean; tablet?: boolean }>();
const emit = defineEmits<{ error: [reason: unknown] }>();
const route = useRoute();
const router = useRouter();
const account = useAccount();
const host = ref<HTMLElement>();
const railTrigger = ref<HTMLElement>();
const ready = ref(false);
const darkMedia =
  typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
const systemDark = ref(darkMedia?.matches ?? false);
let disposed = false;
let runtime: NavigationHandle | undefined;
const state = computed<NavigationState>(() => ({
  path: route.path,
  fullPath: route.fullPath,
  game: !!props.game,
  railTrigger: props.tablet ? railTrigger.value : undefined,
  theme:
    props.game || theme.value === 'dark' || (theme.value === 'system' && systemDark.value)
      ? 'dark'
      : 'light',
  authenticated: !!account.session.value?.user,
  admin: !!(account.session.value?.user?.isAdmin || account.session.value?.user?.isOwner),
  href: (to) => router.resolve(destination(to)).href,
  navigate: (to) => {
    if (to === '/#catalog-search' && route.path === '/' && route.hash === '#catalog-search') {
      document.getElementById('catalog-search')?.focus();
    } else {
      void router.push(destination(to));
    }
  },
}));
function destination(to: string) {
  return to === '/#catalog-search' && route.path === '/'
    ? { path: '/', query: route.query, hash: '#catalog-search' }
    : to;
}
function syncSystem(event: MediaQueryListEvent) {
  systemDark.value = event.matches;
}
onMounted(async () => {
  darkMedia?.addEventListener('change', syncSystem);
  try {
    const module = await import('./navigationRuntime');
    if (disposed || !host.value) return;
    runtime = module.mountNavigation(host.value, state.value, (reason) => emit('error', reason));
    ready.value = true;
  } catch (reason) {
    if (!disposed) emit('error', reason);
  }
});
// The React bridge cannot subscribe to Vue's message ref on its own.
watch([state, language], ([next]) => runtime?.update({ ...next }));
onBeforeUnmount(() => {
  disposed = true;
  darkMedia?.removeEventListener('change', syncSystem);
  runtime?.destroy();
});
</script>
<template>
  <div class="glisse-navigation-shell" :class="{ 'is-game': game, 'is-tablet': tablet }">
    <TabletRail v-if="tablet" :authenticated="state.authenticated">
      <div ref="railTrigger" class="glisse-navigation-host" />
    </TabletRail>
    <div ref="host" class="glisse-navigation-host" />
    <nav
      v-if="!ready && !tablet"
      class="glisse-navigation-fallback"
      :aria-label="tr('社区导航正在加载')"
    >
      <RouterLink to="/">{{ tr('谱面广场') }}</RouterLink
      ><RouterLink to="/artists">{{ tr('谱师') }}</RouterLink>
      <RouterLink to="/upload">{{ tr('发布谱面') }}</RouterLink
      ><RouterLink to="/inbox">{{ tr('消息') }}</RouterLink>
      <RouterLink to="/settings">{{ tr('设置') }}</RouterLink>
      <RouterLink :to="state.authenticated ? '/account' : '/login'">{{
        state.authenticated ? tr('我的账户') : tr('登录社区')
      }}</RouterLink>
    </nav>
  </div>
</template>
<style scoped>
.glisse-navigation-shell {
  --nav-top: max(12px, env(safe-area-inset-top, 0px));
  --nav-left: max(16px, env(safe-area-inset-left, 0px));
  --nav-right: max(16px, env(safe-area-inset-right, 0px));
  height: 0;
}
.glisse-navigation-host {
  font-family: Inter, 'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif;
}
.glisse-navigation-host :deep(.glisse-navigation-provider) {
  position: fixed;
  inset: 0;
  /* Keep the controls themselves clear of the edge tint as content scrolls. */
  z-index: 10;
  min-height: 100dvh;
  pointer-events: none;
}
.glisse-navigation-host :deep(.glisse-navigation-inset) {
  pointer-events: none;
}
.glisse-navigation-host :deep(.glisse-navigation-sidebar-header) {
  flex-direction: row;
  align-items: center;
}
.glisse-navigation-host :deep(.glisse-navigation-brand) {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
  gap: 8px;
}
.glisse-navigation-host :deep(.glisse-navigation-brand > svg) {
  width: 1.35rem;
  flex: none;
}
.glisse-navigation-host :deep(.glisse-navigation-scroll) {
  min-height: 0;
}
.glisse-navigation-host
  :deep(.glisse-navigation-responsive-tabs > .lg-tab-labels:not(.lg-tab-lensed)) {
  flex: 1;
  min-width: 0;
}
.glisse-navigation-host :deep(.glisse-navigation-responsive-tabs .lg-tab),
.glisse-navigation-host :deep(.glisse-navigation-responsive-tabs .lg-tab-copy) {
  flex: 1;
  min-width: 0;
  width: auto;
}
.glisse-navigation-host :deep(.glisse-navigation-responsive-tabs > .lg-tab-lensed) {
  right: 4px;
}
.glisse-navigation-host :deep(.glisse-navigation-responsive-tabs .lg-tab-row) {
  width: var(--navigation-tab-content-width);
}
.glisse-navigation-host :deep(.glisse-navigation-responsive-tabs > .lg-tab-lens),
.glisse-navigation-host :deep(.glisse-navigation-responsive-tabs > .lg-tab-tint) {
  width: calc(var(--navigation-tab-content-width) / var(--navigation-tab-count));
}
.glisse-navigation-host :deep(.glisse-navigation-title) {
  min-width: 0;
  padding: 5px 10px;
  border-radius: 999px;
}
.glisse-navigation-host :deep(.glisse-navigation-topbar),
.glisse-navigation-host :deep(.glisse-navigation-tabs) {
  display: none;
}
.glisse-navigation-host :deep(.glisse-navigation-game-header) {
  position: fixed;
  inset: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: max(16px, var(--nav-top)) max(24px, var(--nav-right)) 16px max(24px, var(--nav-left));
  pointer-events: auto;
}
.glisse-navigation-host :deep(.glisse-navigation-game-header > .lg-toolbar) {
  flex: 1;
}
.glisse-navigation-shell.is-game {
  height: var(--game-bar);
}
.glisse-navigation-fallback {
  position: fixed;
  inset: 16px auto 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 192px;
  padding: 14px;
  pointer-events: auto;
}
@media (max-width: 900px) {
  .glisse-navigation-shell:not(.is-tablet, .is-game) {
    height: calc(60px + var(--nav-top));
  }
  .glisse-navigation-host :deep(.glisse-navigation-topbar) {
    position: fixed;
    inset: 0 0 auto;
    display: block;
    padding: var(--nav-top) var(--nav-right) 12px var(--nav-left);
    pointer-events: auto;
  }
  .glisse-navigation-host :deep(.glisse-navigation-tabs) {
    position: fixed;
    inset: auto 0 0;
    display: flex;
    justify-content: center;
    padding: 8px var(--nav-right) max(8px, env(safe-area-inset-bottom)) var(--nav-left);
    pointer-events: none;
  }
  .glisse-navigation-host :deep(.glisse-navigation-tabs > .lg-tab-bar) {
    pointer-events: auto;
  }
  .glisse-navigation-host :deep(.glisse-navigation-game-header) {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    padding: var(--nav-top) var(--nav-right) 12px var(--nav-left);
  }
  .glisse-navigation-host :deep(.glisse-navigation-game-tabs) {
    align-self: center;
  }
  .glisse-navigation-fallback {
    inset: var(--nav-top) var(--nav-right) auto var(--nav-left);
    width: auto;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 10px;
    padding: 0;
  }
}
</style>
