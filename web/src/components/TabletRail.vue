<script setup lang="ts">
import { tr } from '../i18n';

import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { vGlassPanel } from '../features/glass/glassPanel';
import { active, tabletShortcuts } from '../lib/navigation';
import AppIcon from './AppIcon.vue';

const props = defineProps<{ authenticated: boolean }>();
const route = useRoute();
const shortcuts = computed(() => tabletShortcuts(props.authenticated));
</script>
<template>
  <nav class="tablet-rail" :aria-label="tr('平板快捷导航')">
    <div class="rail-menu"><slot /></div>
    <div v-glass-panel class="rail-panel">
      <div class="rail-scroll">
        <div v-for="(entries, group) in shortcuts" :key="group" :class="group" class="rail-group">
          <RouterLink
            v-for="link in entries"
            :key="link.to"
            :to="link.to"
            :class="{ selected: active(link, route.path) }"
            :aria-current="active(link, route.path) ? 'page' : undefined"
          >
            <AppIcon :name="link.icon" :size="22" />
            <span>{{ link.label }}</span>
          </RouterLink>
        </div>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.tablet-rail {
  position: fixed;
  inset: 0 auto 0 env(safe-area-inset-left);
  z-index: 20;
  width: var(--rail-width);
  height: 100dvh;
  display: flex;
  flex-direction: column;
  padding-top: env(safe-area-inset-top);
  background: var(--color-base-100);
  border-right: 1px solid var(--surface-border);
}
.rail-menu {
  display: grid;
  place-items: center;
  flex: none;
  min-height: 56px;
  padding: clamp(6px, 1.5dvh, 18px) 0;
}
.rail-panel {
  display: flex;
  flex: 1;
  min-height: 0;
}
.rail-scroll {
  display: flex;
  flex-direction: column;
  width: 100%;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scrollbar-width: none;
  padding: 6px 8px max(10px, env(safe-area-inset-bottom));
}
.rail-group {
  display: grid;
  gap: clamp(2px, 0.4dvh, 6px);
}
.rail-group.create::before {
  content: '';
  margin: clamp(5px, 1dvh, 12px) 8px;
  border-top: 1px solid var(--surface-border);
}
.rail-group.personal {
  margin-top: auto;
  padding-top: 8px;
}
.rail-group a {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: clamp(3px, 0.55dvh, 7px);
  min-height: clamp(54px, 7dvh, 74px);
  border-radius: var(--radius-control);
  font-size: min(0.875rem, 15px);
  font-weight: 550;
  line-height: 1.35;
  transition: background var(--motion-fast);
}
.rail-group a .app-icon {
  color: var(--color-primary);
}
.rail-group a:focus-visible {
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
}
@media (hover: hover) {
  .rail-group a:hover {
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  }
}
.rail-group a.selected {
  background: var(--color-secondary);
  color: var(--color-secondary-content);
  font-weight: 700;
}
.rail-group a.selected .app-icon {
  color: inherit;
}
html[data-surface='glass'] .tablet-rail {
  background: transparent;
  border: 0;
  padding: max(6px, env(safe-area-inset-top)) 0 max(8px, env(safe-area-inset-bottom)) 8px;
}
html[data-surface='glass'] .rail-panel {
  border-radius: var(--radius-floating);
  background: var(--color-base-100);
}
html[data-surface='glass'] .rail-scroll {
  padding: 10px 6px;
  border-radius: inherit;
}
html[data-surface='glass'] .rail-group a.selected {
  background: color-mix(in srgb, var(--color-primary) 24%, transparent);
  color: var(--color-base-content);
}
</style>
