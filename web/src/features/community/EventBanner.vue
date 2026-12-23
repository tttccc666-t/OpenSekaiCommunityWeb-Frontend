<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import defaultBanner from '../../assets/events/vinyl.webp';
import { eventImage } from './eventProfile';

const props = defineProps<{
  bannerUrl?: string;
  titleImageUrl?: string;
  compact?: boolean;
  preview?: boolean;
}>();
const failed = ref(false);
const logoFailed = ref(false);
const valid = (url?: string) => (props.preview && url?.startsWith('blob:')) || eventImage(url);
const backdrop = computed(() =>
  !failed.value && valid(props.bannerUrl) ? props.bannerUrl : defaultBanner,
);
const logo = computed(() =>
  !logoFailed.value && valid(props.titleImageUrl) ? props.titleImageUrl : '',
);
watch(
  () => props.bannerUrl,
  () => {
    failed.value = false;
  },
);
watch(
  () => props.titleImageUrl,
  () => {
    logoFailed.value = false;
  },
);
</script>
<template>
  <div class="event-banner" :class="{ compact }" aria-hidden="true">
    <img
      class="event-backdrop"
      :src="backdrop"
      alt=""
      referrerpolicy="no-referrer"
      :loading="compact ? 'lazy' : 'eager'"
      @error="failed = true"
    />
    <img
      v-if="logo"
      class="event-wordmark"
      :src="logo"
      alt=""
      referrerpolicy="no-referrer"
      :loading="compact ? 'lazy' : 'eager'"
      @error="logoFailed = true"
    />
  </div>
  <p v-if="preview && (failed || logoFailed)" role="alert" class="media-error">
    {{ failed ? '头图加载失败，当前为默认图。' : ''
    }}{{ logoFailed ? '标题图加载失败，请检查地址。' : '' }}
  </p>
</template>
<style scoped>
.event-banner {
  position: relative;
  isolation: isolate;
  width: 100%;
  aspect-ratio: 3.35;
  border-radius: clamp(14px, 1.6vw, 22px);
  overflow: hidden;
  background: var(--color-base-200);
}
.event-banner.compact {
  aspect-ratio: 3;
  border-radius: 0;
}
.event-banner img {
  position: absolute;
  display: block;
}
.event-backdrop {
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 55% 54%;
}
.event-wordmark {
  inset: auto 0 8%;
  margin-inline: auto;
  width: 56%;
  height: 62%;
  object-fit: contain;
  object-position: 50% 80%;
  filter: drop-shadow(0 3px 7px rgb(12 11 65 / 0.27));
}
.media-error {
  color: var(--color-error);
  font-size: 0.8125rem;
}
@media (max-width: 650px) {
  .event-banner {
    aspect-ratio: 2.14;
  }
  .event-banner.compact {
    aspect-ratio: 2.5;
  }
  .event-wordmark {
    width: 74%;
    height: 68%;
    bottom: 10%;
  }
}
</style>
