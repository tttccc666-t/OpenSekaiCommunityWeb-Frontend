<script setup lang="ts">
import { tr } from '../../i18n';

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
    class="btn btn-primary listen"
    type="button"
    :aria-pressed="!!playing"
    @click="session.toggle(track)"
  >
    <AppIcon :name="playing ? 'pause' : 'play'" :size="20" />
    {{ playing ? tr('暂停试听') : tr('试听音频') }}
  </UiButton>
</template>
<style scoped>
.listen {
  border-radius: 100px;
}
.listen .app-icon {
  fill: currentColor;
  stroke-width: 2.3;
}
</style>
