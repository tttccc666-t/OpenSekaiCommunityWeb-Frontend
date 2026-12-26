<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
// Brand marks: @lobehub/icons-static-svg 1.107.0 (MIT, LobeHub).
// For identification only. No remote requests and no HTML injected into the page.
import { computed } from 'vue';
import { agentThumbnail } from './agentCredits';
import codexLogo from '@lobehub/icons-static-svg/icons/codex-color.svg?url';
import claudeLogo from '@lobehub/icons-static-svg/icons/claude-color.svg?url';
import cursorLogo from '@lobehub/icons-static-svg/icons/cursor.svg?url';
import antigravityLogo from '@lobehub/icons-static-svg/icons/antigravity-color.svg?url';
import openclawLogo from '@lobehub/icons-static-svg/icons/openclaw-color.svg?url';
import deepseekLogo from '@lobehub/icons-static-svg/icons/deepseek-color.svg?url';
import grokLogo from '@lobehub/icons-static-svg/icons/grok.svg?url';
import metaLogo from '@lobehub/icons-static-svg/icons/metaai-color.svg?url';
import doubaoLogo from '@lobehub/icons-static-svg/icons/doubao-color.svg?url';
import workbuddyLogo from '@lobehub/icons-static-svg/icons/workbuddy-color.svg?url';
import geminiLogo from '@lobehub/icons-static-svg/icons/gemini-color.svg?url';
import copilotLogo from '@lobehub/icons-static-svg/icons/githubcopilot.svg?url';
const logos = new Map<string, string>([
  ['codex', codexLogo],
  ['claude', claudeLogo],
  ['cursor', cursorLogo],
  ['antigravity', antigravityLogo],
  ['openclaw', openclawLogo],
  ['deepseek', deepseekLogo],
  ['grok', grokLogo],
  ['meta', metaLogo],
  ['doubao', doubaoLogo],
  ['workbuddy', workbuddyLogo],
  ['gemini', geminiLogo],
  ['copilot', copilotLogo],
]);
const props = defineProps<{ profile: string; avatar?: string }>();
const source = computed(() =>
  agentThumbnail(props.avatar) ? props.avatar : logos.get(props.profile),
);
</script>
<template>
  <span class="agent-avatar" aria-hidden="true">
    <img
      v-if="source"
      :src="source"
      alt=""
      draggable="false"
      :class="{ custom: agentThumbnail(avatar) }"
    />
    <span v-else>{{ profile === 'custom' ? '{ }' : 'AI' }}</span>
  </span>
</template>
<style scoped>
.agent-avatar {
  display: inline-grid;
  place-items: center;
  width: var(--portrait, 26px);
  height: var(--portrait, 26px);
  box-sizing: border-box;
  flex: none;
  border-radius: 50%;
  background: white;
  overflow: hidden;
  vertical-align: middle;
  color: #443480;
  font: 800 calc(var(--portrait, 26px) * 0.43) / 1 system-ui;
}
.agent-avatar img {
  display: block;
  object-fit: contain;
  width: 74%;
  height: 74%;
  border-radius: 0;
}
.agent-avatar img.custom {
  width: 100%;
  height: 100%;
}
</style>
