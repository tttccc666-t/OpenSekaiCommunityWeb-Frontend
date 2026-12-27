<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { ref, watch } from 'vue';
import AgentAvatar from '../../../catalog/AgentAvatar.vue';
import { peerColor, type Peer } from './coordinates';
const props = defineProps<{ peer: Peer; src?: string | null }>();
const failed = ref(false);
watch(
  () => props.src,
  () => {
    failed.value = false;
  },
);
</script>

<template>
  <span class="peer-avatar" :style="{ '--peer': peerColor(peer.id) }" aria-hidden="true">
    <AgentAvatar v-if="peer.agent" :profile="peer.agent.profile" :avatar="peer.agent.avatar" />
    <img
      v-else-if="src && !failed"
      :src="src"
      alt=""
      referrerpolicy="no-referrer"
      draggable="false"
      @error="failed = true"
    />
    <template v-else>{{ Array.from(peer.name.trim())[0] }}</template>
  </span>
</template>

<style scoped>
.peer-avatar {
  position: relative;
  display: inline-grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  flex: none;
  place-items: center;
  box-sizing: border-box;
  width: var(--portrait, 26px);
  height: var(--portrait, 26px);
  font: 700 calc(var(--portrait, 26px) * 0.48) / 1 system-ui;
  color: var(--peer);
  background: #22263a;
  overflow: hidden;
  border-radius: 50%;
}
/* Clip once. Painting the ring above the portrait keeps both circles concentric
   even when a fractional border rounds differently across pixel densities. */
.peer-avatar::after {
  content: '';
  position: absolute;
  inset: 0;
  border: 1.5px solid var(--peer);
  border-radius: inherit;
  pointer-events: none;
}
.peer-avatar > img,
.peer-avatar > .agent-avatar {
  width: 100%;
  height: 100%;
  border-radius: 0;
}
.peer-avatar > img {
  display: block;
  object-fit: cover;
}
</style>
