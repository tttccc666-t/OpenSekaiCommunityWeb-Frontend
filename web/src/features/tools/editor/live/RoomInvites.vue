<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, nextTick, ref, watch } from 'vue';
import { tr } from '../../../../i18n';
import Icon from '../EditorIcon.vue';
import type { Collaboration } from './useCollaboration';
import { invitationUrl } from './invitation';

const props = defineProps<{ live: Collaboration; tools: string; source?: number }>();
const { watchCode, host, code, members, changingInvite, sessionId, changeInvite } = props.live;
const watchTab = ref(false);
const token = computed(() =>
  watchTab.value ? watchCode.value : props.source ? sessionId.value : code.value,
);
const link = computed(() => invitationUrl(props.tools, token.value ?? '', props.source));
const field = ref<HTMLInputElement>();
const selected = ref<'code' | 'link'>();
const fallback = ref(false);
watch([token, watchTab], () => {
  selected.value = undefined;
  fallback.value = false;
});
async function copy(which: 'link' | 'code') {
  const content = which === 'link' ? link.value : token.value;
  if (!content) return;
  const active = token.value;
  try {
    await navigator.clipboard.writeText(content);
    if (active !== token.value) return;
    selected.value = which;
    fallback.value = false;
  } catch {
    if (active !== token.value) return;
    selected.value = which;
    fallback.value = true;
    await nextTick();
    field.value?.focus();
    field.value?.select();
  }
}
function revoke() {
  if (
    members.value.some((m) => m.viewer) &&
    !window.confirm(tr('关闭后所有观众将退出，原观看码和链接失效。确定关闭？'))
  )
    return;
  changeInvite(false);
}
</script>
<template>
  <section class="invite-types" :aria-label="tr('邀请成员')">
    <div
      v-if="host && watchCode !== undefined"
      class="modes"
      role="group"
      :aria-label="tr('邀请方式')"
    >
      <button :aria-pressed="!watchTab" @click="watchTab = false">
        <Icon name="collaborate" />{{ tr('共同编辑') }}
      </button>
      <button :aria-pressed="watchTab" @click="watchTab = true">
        <Icon name="observe" />{{ tr('仅观看') }}
      </button>
    </div>
    <template v-if="watchTab">
      <p>{{ tr('观众可跟随和聊天，不显示光标，不能改谱或参与联合投稿。') }}</p>
      <small v-if="source">{{ tr('作者在线时才能观看。') }}</small>
      <button
        v-if="!watchCode"
        class="enable"
        :disabled="changingInvite"
        @click="changeInvite(true)"
      >
        <Icon name="plus" />{{ tr('生成观看码') }}
      </button>
    </template>
    <p v-else-if="source">{{ tr('仅作者与已接受邀请的共创谱师可用，房间结束后链接失效。') }}</p>
    <p v-else>{{ tr('持编辑码或链接的登录用户可修改谱面，请谨慎分享。') }}</p>
    <template v-if="link">
      <div class="copy-line">
        <input
          ref="field"
          :aria-label="watchTab ? tr('观看码') : source ? tr('邀请链接') : tr('当前房间码')"
          readonly
          :value="(source && !watchTab) || (fallback && selected === 'link') ? link : token"
          @focus="field?.select()"
        />
        <button v-if="watchTab || !source" @click="copy('code')">
          <Icon :name="selected === 'code' && !fallback ? 'check' : 'copy'" />
          {{
            selected === 'code' && !fallback
              ? tr('已复制')
              : watchTab
                ? tr('复制观看码')
                : tr('复制房间码')
          }}
        </button>
      </div>
      <div class="actions">
        <button class="enable" @click="copy('link')">
          <Icon :name="selected === 'link' && !fallback ? 'check' : 'copy'" />{{
            selected === 'link' && !fallback
              ? tr('已复制')
              : watchTab
                ? tr('复制观看链接')
                : tr('复制邀请链接')
          }}
        </button>
        <button v-if="watchTab" class="revoke" :disabled="changingInvite" @click="revoke">
          {{ tr('关闭观看') }}
        </button>
      </div>
      <small v-if="fallback" role="status">{{
        selected === 'link' ? tr('邀请链接已选中，请手动复制。') : tr('房间码已选中，请手动复制。')
      }}</small>
      <small v-if="code && host && !watchTab"
        >{{ tr('仅分享给信任的人。已选共创：') }}{{ live.coauthors.value.length
        }}{{ tr('人，发布时可调整。') }}</small
      >
    </template>
  </section>
</template>
<style scoped>
.invite-types {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  flex: none;
  min-width: 0;
}
.modes,
.copy-line,
.actions {
  display: flex;
  align-items: stretch;
  gap: 8px;
}
.invite-types .modes {
  gap: 3px;
  padding: 3px;
  border-radius: 9px;
  background: var(--well);
}
.invite-types button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1px solid var(--stroke);
  background: var(--cell);
  color: var(--ink);
  font-size: 13px;
  font-weight: 600;
}
.invite-types .modes button {
  flex: 1;
  border-color: transparent;
  background: none;
  color: var(--muted);
}
.invite-types button {
  min-width: 0;
  white-space: normal;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.invite-types .actions {
  flex-wrap: wrap;
}
.invite-types .actions .enable {
  flex: 1 1 max-content;
}
.invite-types .actions .revoke {
  flex: 1 0 auto;
  max-width: 100%;
}
.invite-types .copy-line button {
  max-width: 58%;
}
@media (max-width: 380px) {
  .invite-types .modes button {
    padding-inline: 5px;
  }
  .invite-types .modes svg {
    display: none;
  }
}
.invite-types .modes button[aria-pressed='true'] {
  color: var(--focus);
  background: var(--cell);
  box-shadow: 0 1px 3px #10131d54;
}
.invite-types svg {
  width: 16px;
  height: 16px;
  flex: none;
}
.invite-types button.enable {
  flex: 1;
  background: var(--focus);
  border-color: transparent;
  color: #0c2c2d;
}
.invite-types button.revoke {
  color: #ffc1bf;
}
.invite-types button:not(:disabled):hover {
  filter: brightness(1.12);
}
.invite-types button:disabled {
  opacity: 0.6;
}
.invite-types .copy-line input {
  flex: 1;
  width: 0;
  min-width: 0;
  font:
    13px/1.4 ui-monospace,
    monospace;
  padding: 7px 9px;
  color: var(--ink);
  border: 1px solid var(--stroke);
  background: var(--well);
  border-radius: 7px;
}
.invite-types :is(p, small) {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.55;
}
@media (pointer: coarse) {
  .invite-types button {
    min-height: 42px;
  }
  .invite-types .copy-line input {
    font-size: 16px;
  }
}
</style>
