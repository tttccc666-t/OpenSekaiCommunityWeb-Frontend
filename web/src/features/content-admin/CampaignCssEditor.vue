<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, useId } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { cssBytes, cssLimit, parseCampaignCss } from '../community/campaignCss';
const value = defineModel<string>();
const id = useId();
const size = computed(() => cssBytes(value.value ?? ''));
const sheet = computed(() => parseCampaignCss(value.value));
const sample = `.section-1 {
  background: linear-gradient(132deg, #141938, #452852);
  color: #fff7eb;
}
.section-1 .heading {
  color: #ffda98;
  font-family: serif;
  letter-spacing: 0.08em;
}
@media (max-width: 640px) {
  .heading { font-size: 28px; }
}`;
</script>
<template>
  <details class="sheet">
    <summary>
      <span class="row">
        <AppIcon name="layers" :size="17" />{{ tr('自定义 CSS') }}
        <small :class="{ error: sheet.error }">
          {{
            sheet.error
              ? tr('待修正')
              : sheet.rules.length
                ? sheet.rules.length + ' ' + tr('条规则')
                : tr('可选')
          }}
        </small>
      </span>
    </summary>
    <div class="workspace">
      <p>{{ tr('样式表优先于基础排版。修改后可在下方预览，清空即可恢复。') }}</p>
      <div class="row">
        <label :for="id">{{ tr('宣传页样式表') }}</label>
        <button v-if="!value?.trim()" type="button" @click="value = sample">
          {{ tr('填入示例') }}
        </button>
        <small>{{ size }} / {{ cssLimit }} B</small>
      </div>
      <textarea
        class="textarea code"
        :id="id"
        :value="value"
        @input="value = ($event.target as HTMLTextAreaElement).value"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        autocorrect="off"
        rows="9"
        :placeholder="sample"
        :aria-describedby="id + '-help'"
        :aria-invalid="!!sheet.error"
      />
      <p v-if="sheet.error" class="error" role="alert">{{ sheet.error }}</p>
      <p :id="id + '-help'">
        {{ tr('首屏') }} <code>.hero</code>{{ tr('、文字标题') }} <code>.title</code
        >{{ tr('、宣传语') }} <code>.tagline</code>{{ tr('、段落') }} <code>.section</code
        >{{ tr('。用') }} <code>.section-2 .heading</code> {{ tr('指定第 2 段标题，正文用') }}
        <code>.body</code>{{ tr('，插图用') }} <code>.illustration</code>。
      </p>
      <p>
        {{ tr('支持配色、渐变、字体、边框、阴影、内边距和') }}
        <code>@media (max-width: 640px)</code>{{ tr('。不支持外链、定位和脚本。') }}
      </p>
    </div>
  </details>
</template>
<style scoped>
.sheet summary {
  cursor: pointer;
  padding-block: 13px;
  font-weight: 600;
}
.row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  vertical-align: middle;
  width: calc(100% - 24px);
}
.row small {
  margin-inline-start: auto;
  font-weight: 500;
  color: color-mix(in srgb, var(--color-base-content) 70%, transparent);
}
.row button {
  cursor: pointer;
  color: var(--color-primary);
  font-weight: 600;
  min-height: 36px;
}
.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  padding-bottom: 16px;
}
.workspace .row {
  width: 100%;
}
.workspace p {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.workspace code {
  color: var(--color-primary);
}
.sheet .error {
  color: var(--color-error);
}
.workspace .code {
  font:
    0.9rem/1.65 ui-monospace,
    Consolas,
    monospace;
  resize: vertical;
  min-height: 12rem;
  width: 100%;
  padding: 14px;
  tab-size: 2;
}
@media (pointer: coarse) {
  .workspace .code {
    font-size: 1rem;
  }
}
</style>
