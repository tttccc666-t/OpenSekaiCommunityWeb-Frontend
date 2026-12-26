<script setup lang="ts">
import { tr } from '../../i18n';
</script>
<template>
  <nav class="community-tabs" :aria-label="tr('关于社区')">
    <RouterLink to="/about" exact-active-class="current">{{ tr('关于社区') }}</RouterLink>
    <RouterLink to="/friends" exact-active-class="current">{{ tr('友情链接') }}</RouterLink>
    <RouterLink to="/sponsors" exact-active-class="current">{{ tr('赞助者') }}</RouterLink>
  </nav>
</template>
<style scoped>
.community-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 28px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--color-base-300);
}
.community-tabs a {
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 0.8125rem;
  transition: background 0.16s;
}
.community-tabs a:hover {
  background: var(--color-base-300);
}
.community-tabs .current {
  background: var(--color-secondary);
  color: var(--color-secondary-content);
  font-weight: 600;
}
</style>
