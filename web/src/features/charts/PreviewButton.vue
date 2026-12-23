<script setup lang="ts">
import { computed } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import UiButton from '../../components/UiButton.vue';
import { usePreview, type PreviewTrack } from './previewSession';

const props = defineProps<{ track: PreviewTrack }>();
const session = usePreview();
const playing = computed(() => session.matches(props.track) && session.player.value?.playing);
</script>

<template>
  <UiButton
    class="btn btn-outline listen"
    type="button"
    :aria-pressed="!!playing"
    @click="session.toggle(track)"
  >
    <AppIcon :name="playing ? 'pause' : 'waveform'" :size="18" />
    {{ playing ? '暂停试听' : '试听音频' }}
  </UiButton>
</template>
<style scoped>
.listen:not([aria-pressed='true']) {
  color: var(--color-primary);
  background: var(--color-secondary);
  border-color: transparent;
}
.listen:is(:hover, [aria-pressed='true']) {
  background: var(--color-primary);
  color: var(--color-primary-content);
}
</style>
