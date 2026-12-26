<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed } from 'vue';
import AgentAvatar from './AgentAvatar.vue';
import type { AgentCredit } from './agentCredits';
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  items?: readonly AgentCredit[];
  compact?: boolean;
  iconOnly?: boolean;
}>();
const names = computed(() => props.items?.map((v) => v.name).join('、'));
</script>
<template>
  <span
    v-if="items?.length"
    class="ai-byline"
    :class="{ small: compact, icon: iconOnly }"
    :aria-label="'AI · ' + names"
    :title="'AI · ' + names"
  >
    <span
      v-for="row in items.slice(0, compact ? 1 : items.length)"
      :key="row.profile + ':' + row.name"
      class="ai-person"
    >
      <AgentAvatar :profile="row.profile" :avatar="row.avatar" />
      <bdi v-if="!iconOnly">{{ row.name }}</bdi>
      <small>AI</small>
    </span>
    <span v-if="compact && items.length > 1 && !iconOnly">+{{ items.length - 1 }}</span>
  </span>
</template>
<style scoped>
.ai-byline,
.ai-person {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  gap: 0.38rem;
  vertical-align: middle;
}
.ai-byline {
  --portrait: 32px;
  gap: 0.5rem 0.7rem;
  flex-wrap: wrap;
  font-size: 0.96rem;
}
.ai-person bdi {
  overflow-wrap: anywhere;
  font-weight: 600;
}
.ai-person small {
  padding: 0.15em 0.36em;
  font: 750 0.68rem/1.25 system-ui;
  letter-spacing: 0.035em;
  background: color-mix(in srgb, currentColor 12%, transparent);
  border-radius: 0.38em;
}
.small {
  --portrait: 24px;
  font-size: 0.83rem;
  gap: 0.3rem;
  flex-wrap: nowrap;
}
.small bdi {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.icon {
  position: relative;
  flex: none;
}
.icon small {
  position: absolute;
  bottom: -0.24rem;
  right: -0.25rem;
  background: #5042a0;
  color: #fff;
  font-size: 0.55rem;
}
</style>
