<script setup lang="ts">
import { tr } from '../../i18n';

import UiLink from '../../components/UiLink.vue';
import AppIcon from '../../components/AppIcon.vue';
defineProps<{ id: number; hideUpload?: boolean; readOnly?: boolean }>();
</script>
<template>
  <UiLink v-if="!readOnly" class="btn btn-outline" :to="'/tools?editor=1&chart=' + id"
    ><AppIcon name="edit" :size="16" />{{ tr('在线编辑') }}</UiLink
  >
  <UiLink v-if="!readOnly && !hideUpload" class="btn btn-outline" :to="'/replace-chart?id=' + id"
    ><AppIcon name="upload" :size="16" />{{ tr('重传谱面') }}</UiLink
  >
  <UiLink class="btn btn-ghost" :to="'/chart-history?id=' + id"
    ><AppIcon name="history" :size="16" />{{ tr('版本记录') }}</UiLink
  >
</template>
