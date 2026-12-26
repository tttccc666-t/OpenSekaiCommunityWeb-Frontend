<script setup lang="ts">
import { tr } from '../../i18n';

import { computed } from 'vue';
import { renderMarkdown } from './markdown';
const props = defineProps<{ source: string }>();
const content = computed(() => {
  try {
    return { html: renderMarkdown(props.source), error: '' };
  } catch {
    return {
      html: '',
      get error() {
        return tr('正文暂时无法显示，请稍后重新加载。');
      },
    };
  }
});
</script>
<template>
  <p v-if="content.error" class="inline-error" role="alert">{{ content.error }}</p>
  <!-- Only the strict DOMPurify + URL-policy output may reach this sink. -->
  <div v-else class="community-markdown" v-html="content.html" />
</template>
<style scoped>
.community-markdown {
  line-height: 1.9;
  overflow-wrap: anywhere;
  min-width: 0;
  overflow-x: auto;
}
.community-markdown :deep(> :first-child) {
  margin-top: 0;
}
.community-markdown :deep(> :last-child) {
  margin-bottom: 0;
}
.community-markdown :deep(p),
.community-markdown :deep(ul),
.community-markdown :deep(ol) {
  margin-block: 1em;
}
.community-markdown :deep(ul) {
  list-style: disc;
  padding-left: 1.6em;
}
.community-markdown :deep(ol) {
  list-style: decimal;
  padding-left: 1.6em;
}
.community-markdown :deep(li > ul),
.community-markdown :deep(li > ol) {
  margin-block: 0.3em;
}
.community-markdown :deep(h1),
.community-markdown :deep(h2),
.community-markdown :deep(h3),
.community-markdown :deep(h4),
.community-markdown :deep(h5),
.community-markdown :deep(h6) {
  margin: 1.6em 0 0.6em;
  font-weight: 650;
  line-height: 1.5;
}
.community-markdown :deep(h1) {
  font-size: 1.8em;
}
.community-markdown :deep(h2) {
  font-size: 1.5em;
}
.community-markdown :deep(h3) {
  font-size: 1.2em;
}
.community-markdown :deep(a[href]) {
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.community-markdown :deep(blockquote) {
  border-left: 3px solid var(--color-primary);
  background: var(--color-base-200);
  padding: 12px 18px;
  margin: 1.4em 0;
  border-radius: 0 8px 8px 0;
}
.community-markdown :deep(blockquote > :first-child) {
  margin-top: 0;
}
.community-markdown :deep(blockquote > :last-child) {
  margin-bottom: 0;
}
.community-markdown :deep(code) {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.9em;
  background: var(--color-base-200);
  padding: 0.15em 0.4em;
  border-radius: 4px;
}
.community-markdown :deep(pre) {
  max-width: 100%;
  overflow-x: auto;
  background: var(--color-base-200);
  padding: 18px;
  border: 1px solid var(--color-base-300);
  border-radius: 10px;
  line-height: 1.7;
}
.community-markdown :deep(pre code) {
  padding: 0;
  background: none;
  white-space: pre;
}
.community-markdown :deep(table) {
  display: block;
  width: max-content;
  max-width: 100%;
  overflow-x: auto;
  border-collapse: collapse;
  margin-block: 1.5em;
  font-size: 0.8125rem;
}
.community-markdown :deep(th),
.community-markdown :deep(td) {
  padding: 10px 16px;
  border: 1px solid var(--color-base-300);
  min-width: 80px;
  max-width: 400px;
  text-align: left;
}
.community-markdown :deep(th) {
  background: var(--color-base-200);
  font-weight: 650;
}
.community-markdown :deep([align='center']) {
  text-align: center;
}
.community-markdown :deep([align='right']) {
  text-align: right;
}
.community-markdown :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: 8px;
  margin-block: 18px;
}
.community-markdown :deep(hr) {
  border: 0;
  border-top: 1px solid var(--color-base-300);
  margin-block: 2em;
}
</style>
