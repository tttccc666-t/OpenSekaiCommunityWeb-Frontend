<script setup lang="ts">
import { tr } from '../../i18n';
import { defineAsyncComponent, ref } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
defineProps<{ file: File }>();
const DraftRating = defineAsyncComponent(() => import('./DraftRating.vue'));
const expanded = ref(false);
</script>
<template>
  <section class="archive-rating">
    <button
      type="button"
      class="open-rating"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <AppIcon name="waveform" :size="18" /> {{ tr('上传前分析难度') }}
      <small>{{ tr('可选') }}</small>
      <AppIcon name="right" :size="15" />
    </button>
    <div v-if="expanded" class="archive-inner">
      <p>{{ tr('只读取清单和谱面。试算不会改动文件或影响上传。') }}</p>
      <DraftRating :archive="file" />
    </div>
  </section>
</template>
<style scoped>
.archive-rating {
  min-width: 0;
  max-width: 100%;
  margin-block: 0.6rem;
  background: color-mix(in srgb, var(--color-primary) 6%, transparent);
  border-radius: 1rem;
}
.open-rating {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-height: 46px;
  width: 100%;
  padding: 0.7rem 1rem;
  color: var(--color-primary);
  font-weight: 650;
  font-size: 0.88rem;
  cursor: pointer;
}
.open-rating small {
  opacity: 0.9;
  margin-left: auto;
  font-weight: 500;
}
.open-rating[aria-expanded='true'] svg:last-child {
  transform: rotate(90deg);
}
.archive-inner {
  min-width: 0;
  padding: 0.3rem 0.9rem 1rem;
}
.archive-inner p {
  font-size: 0.8rem;
  line-height: 1.7;
  margin: 0 0 0.8rem;
}
</style>
