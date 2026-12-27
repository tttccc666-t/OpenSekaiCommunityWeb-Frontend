<script setup lang="ts">
import ReleaseDot from '../community/ReleaseDot.vue';
import { tr } from '../../i18n';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import { active, adminEntry, community, creation, more } from '../../lib/navigation';
import { useAccount } from '../account/useAccount';

const account = useAccount();
const route = useRoute();
const menu = ref<HTMLDialogElement>();
const scrolled = ref(false);
const tabs = community.slice(0, 4);
const user = computed(() => account.session.value?.user);
const tiles = computed(() => [
  user.value
    ? {
        to: '/account',
        get label() {
          return tr('我的账户');
        },
        icon: 'user',
      }
    : {
        to: '/login',
        get label() {
          return tr('登录社区');
        },
        icon: 'login',
      },
  ...creation,
  ...community.slice(tabs.length),
  ...more.filter((link) => link.to !== '/settings'),
  ...(user.value?.isAdmin || user.value?.isOwner ? [adminEntry] : []),
]);

function syncScroll() {
  scrolled.value = window.scrollY > 8;
}
function close() {
  if (menu.value?.open) menu.value.close();
}
onMounted(() => {
  syncScroll();
  window.addEventListener('scroll', syncScroll, { passive: true });
});
onBeforeUnmount(() => window.removeEventListener('scroll', syncScroll));
watch(() => route.fullPath, close);
</script>
<template>
  <header class="game-navigation" :class="{ scrolled }">
    <RouterLink
      class="game-brand"
      to="/"
      :aria-label="tr('Open Sekai Community Web 首页')"
      :title="tr('Open Sekai Community Web 首页')"
    >
      <AppIcon name="music" />
    </RouterLink>
    <nav :aria-label="tr('主导航')">
      <RouterLink
        v-for="link in tabs"
        :key="link.to"
        :to="link.to"
        :aria-label="link.label"
        :class="{ active: active(link, route.path) }"
      >
        <AppIcon class="compact-tab-icon" :name="link.icon" />
        <span class="game-tab-label">{{ link.label }}</span
        ><ReleaseDot v-if="link.to === '/announcements'" />
        <span v-if="link.to === '/'" class="game-tab-short">{{ tr('广场') }}</span>
      </RouterLink>
    </nav>
    <RouterLink to="/settings" class="game-settings" :aria-label="tr('网站设置')">
      <AppIcon name="settings" /><span>{{ tr('设置') }}</span>
    </RouterLink>
    <button
      type="button"
      class="game-menu-toggle"
      :aria-label="tr('更多社区入口')"
      aria-haspopup="dialog"
      @click="menu?.showModal()"
    >
      <AppIcon name="menu" />
    </button>
  </header>
  <dialog ref="menu" class="game-menu" :aria-label="tr('更多社区入口')" @click.self="close">
    <div>
      <header>
        <h2>{{ tr('更多社区入口') }}</h2>
        <button type="button" :aria-label="tr('关闭菜单')" @click="close">
          <AppIcon name="close" :size="32" />
        </button>
      </header>
      <nav :aria-label="tr('更多社区入口')">
        <RouterLink
          v-for="tile in tiles"
          :key="tile.to"
          :to="tile.to"
          :class="{
            wide: tile.to === adminEntry.to || tile.to === '/tools',
            current: active(tile, route.path),
          }"
          @click="close"
        >
          <span
            >{{ tile.to === '/following' ? tr('关注的谱师') : tile.label
            }}<ReleaseDot v-if="tile.to === '/announcements'"
          /></span>
          <b v-if="tile.to === '/account' || tile.to === '/login'" aria-hidden="true">{{
            user ? 'PROFILE' : 'LOGIN'
          }}</b>
          <b v-else-if="tile.to === '/upload'" aria-hidden="true">UPLOAD</b>
          <AppIcon :name="tile.icon" />
        </RouterLink>
      </nav>
    </div>
  </dialog>
</template>
<style scoped>
.game-navigation {
  --disc: clamp(44px, calc(var(--game-nav-height, 74px) * 0.635), 60px);
  --edge: max(1.25vw, calc((100vw - 1440px) / 2 + 18px));
  position: sticky;
  top: 0;
  z-index: 35;
  display: flex;
  align-items: center;
  gap: clamp(8px, 2.08vw, 30px);
  height: calc(var(--game-nav-height, 74px) + env(safe-area-inset-top));
  padding: env(safe-area-inset-top) max(var(--edge), env(safe-area-inset-right)) 0
    max(var(--edge), env(safe-area-inset-left));
  background: linear-gradient(#1b183e52, transparent);
  transition: background-color 0.2s ease;
}
.game-navigation.scrolled {
  background-color: #27243fe8;
  backdrop-filter: blur(16px);
}
.game-brand,
.game-menu-toggle,
.game-settings {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--disc);
  height: var(--disc);
  border-radius: 999px;
  background: #fcfcff;
  color: #302d4b;
  box-shadow: 0 2px 4px #19162a22;
  transition:
    transform 0.15s,
    filter 0.15s;
}
.game-settings {
  width: auto;
  height: max(44px, calc(var(--disc) * 0.8));
  margin-left: auto;
  gap: 0.55em;
  padding-inline: clamp(20px, 3vw, 44px);
  font-size: clamp(1rem, 1.55vw, 1.375rem);
  font-weight: 900;
}
.game-navigation .app-icon {
  width: calc(var(--disc) * 0.5);
  height: calc(var(--disc) * 0.5);
  stroke-width: 2.75;
}
.game-menu-toggle .app-icon {
  stroke-linecap: square;
  stroke-width: 3.3;
}
.game-navigation > nav {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  flex: 1;
  max-width: 639px;
  gap: min(0.625vw, 9px);
  min-width: 0;
}
.game-navigation > nav a {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: max(44px, calc(var(--disc) * 0.84));
  position: relative;
  padding-bottom: 3px;
  font-size: clamp(1rem, 1.55vw, 1.375rem);
  line-height: 1.15;
  font-weight: 900;
  white-space: nowrap;
  color: #dcd9ecbd;
  transition: color 0.2s;
}
.game-navigation > nav a::after {
  content: '';
  position: absolute;
  bottom: 0;
  inset-inline: 4%;
  height: clamp(3px, 0.42vw, 6px);
  background: var(--color-primary);
  transform: scaleX(0);
  transition: transform 0.18s ease-out;
}
.game-navigation > nav :is(.compact-tab-icon, .game-tab-short) {
  display: none;
}
@media (max-width: 860px) {
  :root:not(:lang(zh), :lang(ja), :lang(ko)) .game-navigation > nav .compact-tab-icon {
    display: block;
    width: 22px;
    height: 22px;
  }
  :root:not(:lang(zh), :lang(ja), :lang(ko)) .game-navigation > nav .game-tab-label {
    display: none;
  }
}
.game-navigation > nav a:is(.active, :hover, :focus-visible) {
  color: #fff;
}
.game-navigation > nav a.active::after {
  transform: scaleX(1);
}
.game-navigation :is(button, a):active,
.game-menu a:active {
  transform: scale(0.96);
  filter: brightness(0.91);
}
@media (max-width: 740px) {
  .game-settings {
    width: var(--disc);
    height: var(--disc);
    padding: 0;
  }
  .game-settings span {
    display: none;
  }
}
@media (max-width: 560px) {
  .game-navigation {
    gap: 4px;
    --edge: 8px;
    --disc: clamp(40px, 12vw, 44px);
  }
  .game-navigation > nav a {
    font-size: clamp(0.81rem, 3.8vw, 1rem);
  }
  .game-navigation > nav a:first-child .game-tab-label {
    display: none;
  }
  :root:is(:lang(zh), :lang(ja), :lang(ko)) .game-navigation > nav .game-tab-short {
    display: inline;
  }
}
:global(body:has(.game-menu[open])) {
  overflow: hidden;
}
.game-menu {
  --ink: #32314f;
  margin: 0 0 0 auto;
  padding: 0;
  border: 0;
  width: min(678px, 100%);
  height: 100dvh;
  max-width: none;
  max-height: none;
  overflow: auto;
  overscroll-behavior: contain;
  background: rgb(49 47 82 / 84%);
  color: white;
  backdrop-filter: blur(14px);
}
.game-menu[open] {
  animation: game-menu-in 0.22s cubic-bezier(0.19, 1, 0.22, 1);
}
.game-menu::backdrop {
  background: #16132e55;
}
.game-menu > div {
  min-height: 100%;
  padding: max(14px, env(safe-area-inset-top)) max(18px, env(safe-area-inset-right))
    max(24px, env(safe-area-inset-bottom)) max(18px, env(safe-area-inset-left));
}
.game-menu header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.game-menu h2 {
  padding-left: clamp(0px, 4vw - 12px, 30px);
  font-size: 1.3125rem;
  font-weight: 900;
}
.game-menu header button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
}
.game-menu header .app-icon {
  stroke-width: 3;
}
.game-menu nav {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: clamp(10px, 2.5vw, 18px);
  max-width: 582px;
  margin: clamp(16px, 20dvh - 78px, 116px) auto 0;
}
.game-menu nav a {
  position: relative;
  min-height: clamp(100px, 14dvh, 126px);
  padding: 10px;
  overflow: hidden;
  border-radius: 16px;
  color: var(--ink);
  background: #dedde7;
  transition:
    filter 0.1s,
    transform 0.1s;
}
.game-menu nav a:nth-child(-n + 2) {
  grid-column: span 2;
  color: #ea358c;
}
.game-menu nav .wide {
  grid-column: 1 / -1;
  min-height: 76px;
}
.game-menu nav span {
  display: block;
  position: relative;
  z-index: 1;
  width: fit-content;
  max-width: 100%;
  padding: 1px 5px 3px;
  background: var(--ink);
  color: white;
  font-size: clamp(0.9375rem, 2.75vw, 1.1875rem);
  font-weight: 900;
  line-height: 1.18;
}
.game-menu nav b {
  position: absolute;
  bottom: -4px;
  left: -2px;
  color: transparent;
  -webkit-text-stroke: 1px white;
  font:
    900 clamp(24px, 5vw, 36px) / 1 Arial,
    sans-serif;
  letter-spacing: -0.04em;
}
.game-menu nav .app-icon {
  position: absolute;
  right: 10px;
  bottom: 8px;
  width: 56px;
  height: 56px;
  stroke-width: 2.3;
  filter: drop-shadow(1px 2px 0 #3c37501f);
}
.game-menu nav b + .app-icon {
  width: 68px;
  height: 68px;
}
.game-menu nav a:is(:hover, .current) {
  background: white;
}
.game-menu nav a.current {
  box-shadow: inset 0 0 0 4px var(--color-primary);
}
@media (max-width: 600px) {
  .game-menu nav {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 18px;
  }
  .game-menu nav a:nth-child(-n + 2) {
    grid-column: auto;
  }
  .game-menu nav a {
    min-height: clamp(92px, 13dvh, 118px);
    border-radius: 12px;
  }
  .game-menu nav a .app-icon {
    width: 46px;
    height: 46px;
  }
}
@keyframes game-menu-in {
  from {
    opacity: 0;
    transform: translateX(100%);
  }
}
</style>
