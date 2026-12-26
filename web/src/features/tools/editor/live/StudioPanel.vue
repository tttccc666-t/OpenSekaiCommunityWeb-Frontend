<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, watch } from 'vue';
import { tr } from '../../../../i18n';
import type { Collaboration } from './useCollaboration';
import type { AgentScope } from './coordinates';
import AgentAvatar from '../../../catalog/AgentAvatar.vue';
import IdentitySettings from './AgentIdentity.vue';

const props = defineProps<{ live: Collaboration }>();
const { studio, members, pending } = props.live;
const { offer, waiting, notice } = studio;
const agents = computed(() => members.value.filter((p) => p.agent));
const code = ref('');
const choices: Record<AgentScope, string> = {
  edit: '编辑谱面',
  audio: '自动踩音',
  rating: '定数与手序',
  chat: '入房后聊天',
  publish: '发布预检',
};
const scopes = ref<AgentScope[]>([]);
watch(offer, (value) => {
  scopes.value = ['edit'];
  if (!value) code.value = '';
});
function cancel() {
  offer.value = undefined;
  notice.value = '';
  studio.code.value = '';
}
</script>

<template>
  <details class="studio-panel">
    <summary>
      {{ tr('AI 协作') }}
      <small>{{ agents.length ? agents.length + ' / 4' : tr('连接 MCP') }}</small>
    </summary>
    <template v-if="!offer">
      <form @submit.prevent="studio.lookup(code)">
        <input
          v-model.trim="code"
          maxlength="14"
          :aria-label="tr('AI 配对码')"
          :placeholder="tr('AI 提供的配对码')"
          :disabled="waiting"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
        />
        <button type="submit" :disabled="waiting || !code">{{ tr('核对') }}</button>
      </form>
      <small
        >{{ tr('只输入自己请求的配对码。') }}
        <a href="https://mcp.opensekai.com/" target="_blank" rel="noopener noreferrer"
          >{{ tr('接入指南') }} ↗</a
        ></small
      >
    </template>
    <template v-else>
      <strong
        ><AgentAvatar :profile="offer.agent.profile" :avatar="offer.agent.avatar" />
        <bdi>{{ offer.name }}</bdi> <bdi>{{ offer.agent.model }}</bdi></strong
      >
      <small>{{
        tr(
          '名称和模型由客户端声明，请核对配对码。连接后可读取谱面、选区和视角，最长 2 小时，当前连接断开即失效。',
        )
      }}</small>
      <div class="scopes">
        <label v-for="(label, value) in choices" :key="value">
          <input v-model="scopes" type="checkbox" :value="value" :disabled="waiting" />{{
            tr(label)
          }}
        </label>
      </div>
      <small>{{ tr('连接后加入 AI 署名，发布时可关闭。名称与头像可由双方调整。') }}</small>
      <small v-if="scopes.includes('audio')">{{ tr('只分享节拍分析结果，不发送音频。') }}</small>
      <small v-if="scopes.includes('publish')">{{
        tr('仅检查材料并请求你打开发布草稿，不会代你提交。')
      }}</small>
      <div class="buttons">
        <button :disabled="waiting" @click="cancel">{{ tr('取消') }}</button>
        <button class="allow" :disabled="pending || waiting" @click="studio.grant(scopes)">
          {{ scopes.length ? tr('确认连接') : tr('只读连接') }} · {{ code }}
        </button>
      </div>
    </template>
    <small v-if="notice" role="status">{{ notice }}</small>
    <div v-for="peer in agents" :key="peer.id" class="agent">
      <strong
        ><AgentAvatar v-if="peer.agent" :profile="peer.agent.profile" :avatar="peer.agent.avatar" />
        <bdi>{{ peer.name }}</bdi> <bdi>{{ peer.agent?.model }}</bdi></strong
      >
      <small>{{
        [tr('读取谱面'), ...(peer.agent?.permissions ?? []).map((key) => tr(choices[key]))].join(
          ' · ',
        )
      }}</small>
      <IdentitySettings
        v-if="peer.agent && !offer"
        :agent="peer.agent"
        :busy="waiting"
        @save="studio.profile(peer.id, $event)"
      />
      <div class="buttons">
        <button v-if="peer.agent?.changeId" :disabled="pending" @click="studio.undo(peer)">
          {{ tr('撤销上批改动') }}
        </button>
        <button class="disconnect" @click="studio.revoke(peer.id)">{{ tr('断开 AI') }}</button>
      </div>
    </div>
  </details>
</template>

<style scoped>
.studio-panel {
  flex: none;
  padding: 9px 11px;
  border: 1px solid #555980;
  background: linear-gradient(135deg, #343356, #252940);
  border-radius: 12px;
  font: 13px/1.5 system-ui;
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
  font-weight: 650;
  color: #eeeaff;
}
summary small {
  float: right;
}
small,
strong {
  display: block;
}
small {
  color: #c4c8e1;
  font-size: 12px;
}
a {
  color: #b6efff;
  text-decoration: underline;
}
.studio-panel[open] > :not(summary),
.agent .buttons {
  margin-top: 8px;
}
form,
.buttons,
.scopes,
label {
  display: flex;
  align-items: center;
  gap: 6px;
}
.scopes {
  flex-wrap: wrap;
  column-gap: 12px;
}
label {
  cursor: pointer;
  min-height: 28px;
}
.pulse-editor .studio-panel input[type='checkbox'] {
  appearance: auto;
  accent-color: #b2a7ff;
  width: 16px;
  height: 16px;
  padding: 0;
  margin: 0;
}
.pulse-editor .studio-panel form input {
  flex: 1;
  min-width: 0;
  width: 0;
  height: 36px;
  padding: 6px 9px;
  background: #191c2c;
  color: white;
  border-radius: 7px;
  border: 1px solid #666b89;
}
.pulse-editor .studio-panel button {
  font: 600 12px/1.4 system-ui;
  min-height: 34px;
  padding: 5px 10px;
  border-radius: 8px;
  color: #eeefff;
  background: #585d84;
}
.pulse-editor .studio-panel .allow {
  background: #b7afff;
  color: #1a1734;
}
.pulse-editor .studio-panel .disconnect {
  color: #ffccd5;
  background: #66394b;
  margin-left: auto;
}
.agent {
  border-top: 1px solid #ffffff24;
  padding-top: 8px;
}
</style>
