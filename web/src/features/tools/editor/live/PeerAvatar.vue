<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { ref, watch } from 'vue';
import { peerColor, type Peer } from './coordinates';
const props = defineProps<{ peer: Peer; src?: string | null }>();
const failed = ref(false);
import AgentAvatar from '../../../catalog/AgentAvatar.vue';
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
  display: inline-grid;
  flex: none;
  place-items: center;
  box-sizing: border-box;
  width: var(--portrait, 26px);
  height: var(--portrait, 26px);
  font: 700 calc(var(--portrait, 26px) * 0.48) / 1 system-ui;
  color: var(--peer);
  background: #22263a;
  overflow: hidden;
  border: 1.5px solid var(--peer);
  border-radius: 50%;
}
.peer-avatar > img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
