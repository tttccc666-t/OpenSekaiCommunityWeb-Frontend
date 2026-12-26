<script setup lang="ts">
import { tr } from '../i18n';

import UiLink from './UiLink.vue';
</script>
<template>
  <section class="empty-state">
    <h1>404</h1>
    <h2>{{ tr('这个页面暂时没有找到') }}</h2>
    <p>{{ tr('链接可能已被移动，请回到广场继续浏览。') }}</p>
    <UiLink class="btn btn-primary" to="/">{{ tr('回到谱面广场') }}</UiLink>
  </section>
</template>
