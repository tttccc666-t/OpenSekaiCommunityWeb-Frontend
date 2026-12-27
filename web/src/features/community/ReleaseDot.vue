<script setup lang="ts">
import { tr } from '../../i18n';
import { newRelease } from './releases';
</script>
<template>
  <span v-if="newRelease" class="release-dot" :title="tr('有新版本')"
    ><span class="sr-only">{{ tr('有新版本') }}</span></span
  >
</template>
<style scoped>
.release-dot {
  display: inline-block;
  flex: none;
  margin-inline-start: 0.35rem;
  align-self: center;
  vertical-align: middle;
  inline-size: 8px;
  block-size: 8px;
  background: #ed4970;
  border-radius: 50%;
  box-shadow: 0 0 0 3px #ed49701d;
}
</style>
