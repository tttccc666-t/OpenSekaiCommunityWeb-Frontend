<script setup lang="ts">
import { tr } from '../../i18n';
import { computed, ref, useId } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { cssBytes, cssLimit, parseCampaignCss } from '../community/campaignCss';

const value = defineModel<string>();
const id = useId();
const input = ref<HTMLTextAreaElement>();
const size = computed(() => cssBytes(value.value ?? ''));
const sheet = computed(() => parseCampaignCss(value.value));
const restored = ref('');
function toggleClear() {
  if (value.value) {
    restored.value = value.value;
    value.value = '';
  } else {
    value.value = restored.value;
    restored.value = '';
  }
}
function gotoError() {
  const node = input.value;
  if (!node) return;
  const lines = node.value.split('\n');
  const start =
    sheet.value.line > 1 ? lines.slice(0, sheet.value.line - 1).join('\n').length + 1 : 0;
  node.focus();
  node.setSelectionRange(start, start + (lines[sheet.value.line - 1]?.length ?? 0));
  node.scrollTop = Math.max(
    0,
    (sheet.value.line - 3) * parseFloat(getComputedStyle(node).lineHeight),
  );
}
const sample = `.poster {
  --foil: color-mix(in oklab, var(--accent), white 36%);
  counter-reset: chapter;
}
.hero .artwork { object-position: 62% 36%; }
.title { font-family: "Songti SC", serif; }
.dates { color: var(--foil); }
.join {
  border-radius: 99px;
  transition: transform .22s ease;
}
.join:hover { transform: translateY(-3px); }

.section {
  counter-increment: chapter;
  background: #10152b;
  color: #f8f5ee;
  text-align: left;
}
.section:nth-child(even) { background: #191f37; }
.section::before {
  content: counter(chapter, decimal-leading-zero);
  position: absolute;
  inset: -0.28em 3% auto auto;
  font: italic 32cqi/1 Georgia, serif;
  background: none;
  color: var(--foil);
  opacity: .08;
  mask: none;
}
.heading { color: var(--foil); font-family: serif; letter-spacing: .05em; }
.ornament { display: none; }
.heading-text::before, .heading-text::after { content: none; }
@container poster (width >= 720px) {
  .verse .inner {
    grid-template-columns: 2fr 3fr;
    gap: 3rem;
    align-items: center;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .section::before { animation: float 7s ease-in-out infinite alternate; }
}
@keyframes float { to { transform: translateY(.1em); } }`;
</script>
<template>
  <details class="sheet">
    <summary>
      <span class="row">
        <AppIcon name="layers" :size="17" />{{ tr('自定义 CSS') }}
        <small :class="{ error: sheet.error }">
          {{
            sheet.error ? tr('待修正') : sheet.count ? sheet.count + ' ' + tr('条规则') : tr('可选')
          }}
        </small>
      </span>
    </summary>
    <div class="workspace">
      <div class="row tools">
        <label :for="id">{{ tr('宣传页样式表') }}</label>
        <UiButton
          v-if="!value?.trim()"
          type="button"
          class="btn btn-sm btn-ghost"
          size="md"
          @click="value = sample"
          >{{ tr('填入示例') }}</UiButton
        >
        <UiButton
          v-if="value || restored"
          type="button"
          class="btn btn-sm btn-ghost"
          size="md"
          @click="toggleClear"
          >{{ value ? tr('清空样式') : tr('撤销清空') }}</UiButton
        >
      </div>
      <div class="source">
        <textarea
          ref="input"
          class="code"
          :id="id"
          :value="value"
          @input="value = ($event.target as HTMLTextAreaElement).value"
          spellcheck="false"
          autocapitalize="off"
          autocomplete="off"
          autocorrect="off"
          wrap="soft"
          dir="ltr"
          rows="12"
          :placeholder="sample"
          :aria-describedby="id + (sheet.error ? '-error' : '-help')"
          :aria-invalid="!!sheet.error"
        />
        <div class="row meter">
          <span>CSS</span>
          <small :class="{ error: size > cssLimit }"
            >{{ (size / 1024).toFixed(1) }} / {{ cssLimit / 1024 }} KiB</small
          >
        </div>
      </div>
      <div v-if="sheet.error" class="error" role="alert" :id="id + '-error'">
        <UiButton type="button" size="md" class="btn btn-sm btn-ghost" @click="gotoError">{{
          tr('第 {0} 行', sheet.line)
        }}</UiButton>
        {{ sheet.error }}
      </div>
      <p :id="id + '-help'">
        {{ tr('原生 CSS 只作用于宣传区。可写嵌套、伪元素、定位和动画，图片直接用下方变量。') }}
      </p>
      <dl>
        <dt>{{ tr('首屏') }}</dt>
        <dd>
          .poster &nbsp;.hero &nbsp;.artwork &nbsp;.title &nbsp;.logo &nbsp;.tagline &nbsp;.dates
          &nbsp;.join
        </dd>
        <dt>{{ tr('段落') }}</dt>
        <dd>.story &nbsp;.section-1 &nbsp;.inner &nbsp;.heading &nbsp;.body &nbsp;.illustration</dd>
        <dt>{{ tr('图片') }}</dt>
        <dd>var(--banner-image) &nbsp;var(--logo-image)</dd>
        <dt>{{ tr('窄屏') }}</dt>
        <dd>@container poster (width &lt; 640px) { … }</dd>
      </dl>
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
.sheet .error {
  color: var(--color-error);
  font-size: 0.88rem;
  overflow-wrap: anywhere;
}
.tools label {
  font-weight: 600;
  margin-inline-end: auto;
}
.source {
  overflow: hidden;
  border-radius: 12px;
  background: #16192a;
  color: #dae5ff;
  border: 1px solid #fff2;
}
.source:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.workspace .code {
  display: block;
  font:
    0.88rem/1.7 ui-monospace,
    Consolas,
    monospace;
  resize: vertical;
  min-height: 13rem;
  width: 100%;
  min-width: 0;
  padding: 14px;
  tab-size: 2;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: inherit;
  outline: none;
  background: transparent;
  border: 0;
  scrollbar-color: #687093 transparent;
}
.code::placeholder {
  color: #969eb9;
}
.meter {
  background: #ffffff0a;
  padding: 6px 12px;
  font:
    600 0.75rem/1.5 ui-monospace,
    monospace;
}
.meter small {
  font-size: inherit;
  color: #c3cceb;
}
.meter .error {
  color: #ffb6aa;
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 12px;
  align-items: baseline;
  font-size: 0.8rem;
}
dt {
  font-weight: 650;
}
dd {
  font-family: ui-monospace, Consolas, monospace;
  color: var(--color-primary);
  overflow-wrap: anywhere;
}
@media (pointer: coarse) {
  .workspace .code {
    font-size: 1rem;
  }
}
</style>
