<script setup lang="ts">
import { ref, watch } from 'vue';
const props = defineProps<{ url: string; label: string }>();
const image = ref('');
watch(
  () => props.url,
  async (url, _, onCleanup) => {
    let active = true;
    onCleanup(() => {
      active = false;
    });
    image.value = '';
    // Pairing URLs must never be sent to an external QR service.
    try {
      const { default: qrcode } = await import('qrcode-generator');
      if (!active) return;
      const qr = qrcode(0, 'M');
      qr.addData(url, 'Byte');
      qr.make();
      image.value = qr.createDataURL(5);
    } catch {
      /* Direct link stays usable without optional QR support. */
    }
  },
  { immediate: true },
);
</script>
<template>
  <img v-if="image" class="sonolus-code" :src="image" :alt="label" width="180" height="180" />
</template>
<style scoped>
.sonolus-code {
  display: block;
  width: min(100%, 180px);
  height: auto;
  aspect-ratio: 1;
  border-radius: 14px;
  image-rendering: pixelated;
}
</style>
