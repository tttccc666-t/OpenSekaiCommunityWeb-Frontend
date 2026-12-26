<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch } from 'vue';
import defaultBanner from '../../assets/events/vinyl.webp';
import EventTitleLayer from './EventTitleLayer.vue';
import { eventImage, type TitlePlacement } from './eventProfile';

const props = defineProps<{
  bannerUrl?: string;
  titleImageUrl?: string;
  titlePlacement?: TitlePlacement;
  editableTitle?: boolean;
  compact?: boolean;
  campaignTitle?: string;
  preview?: boolean;
}>();
defineEmits<{ moveTitle: [value: TitlePlacement] }>();
const failed = ref(false);
const logoFailed = ref(false);
const valid = (url?: string) => (props.preview && url?.startsWith('blob:')) || eventImage(url);
const backdrop = computed(() =>
  !failed.value && props.bannerUrl && valid(props.bannerUrl) ? props.bannerUrl : defaultBanner,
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
  <div
    class="event-banner"
    :class="{ compact, campaign: !!campaignTitle }"
    :aria-hidden="campaignTitle ? undefined : 'true'"
  >
    <img
      class="event-backdrop"
      :src="backdrop"
      :data-glisse-backdrop="
        campaignTitle && (backdrop === defaultBanner || backdrop.startsWith('blob:'))
          ? ''
          : undefined
      "
      alt=""
      referrerpolicy="no-referrer"
      :loading="compact ? 'lazy' : 'eager'"
      @error="failed = true"
    />
    <h1 v-if="campaignTitle" :class="{ 'sr-only': !!logo }">{{ campaignTitle }}</h1>
    <EventTitleLayer
      v-if="campaignTitle && logo && titlePlacement"
      class="banner-placement"
      :src="logo"
      :placement="titlePlacement"
      :editable="editableTitle"
      @move="$emit('moveTitle', $event)"
      @error="logoFailed = true"
    />
    <img
      v-else-if="logo"
      class="event-wordmark"
      :src="logo"
      alt=""
      referrerpolicy="no-referrer"
      :loading="compact ? 'lazy' : 'eager'"
      @error="logoFailed = true"
    />
  </div>
  <p v-if="preview && (failed || logoFailed)" role="alert" class="media-error">
    {{ failed ? tr('头图加载失败，当前为默认图。') : ''
    }}{{ logoFailed ? tr('标题图加载失败，请检查地址。') : '' }}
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

.campaign {
  display: grid;
  place-items: center;
  grid-template-columns: minmax(0, 1fr);
  aspect-ratio: 3.16;
  min-height: 250px;
  max-height: 620px;
  border-radius: 0;
  background: var(--event-night);
}
.campaign::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(transparent 72%, var(--event-night));
}
.campaign .event-wordmark {
  width: clamp(335px, 40%, 760px);
  max-width: 84%;
  height: 57%;
  top: 7%;
  bottom: auto;
  object-position: center;
  z-index: 1;
  filter: drop-shadow(0 3px 7px #10163560);
}
.campaign .banner-placement {
  inset: max(74px, calc(env(safe-area-inset-top) + 58px)) max(6%, env(safe-area-inset-right))
    max(46px, 12%) max(6%, env(safe-area-inset-left));
  z-index: 1;
}
.campaign h1:not(.sr-only) {
  z-index: 1;
  font-size: clamp(2rem, 5.3vw, 5.75rem);
  font-weight: 850;
  line-height: 1.2;
  text-align: center;
  text-wrap: balance;
  overflow-wrap: anywhere;
  min-width: 0;
  max-width: 84%;
  margin: 76px 0 96px;
  color: white;
  text-shadow:
    0 2px 8px #070821b0,
    0 0 26px #070c22c0;
}
.campaign:has(h1:not(.sr-only)) {
  height: auto;
  max-height: none;
  min-height: clamp(290px, 31.6vw, 620px);
  aspect-ratio: auto;
}
.campaign:has(h1:not(.sr-only))::after {
  background: linear-gradient(#080e213b 65%, var(--event-night));
}
@media (max-width: 710px) {
  .campaign {
    aspect-ratio: 1.6;
  }
  .campaign .event-wordmark {
    top: 20%;
    height: 49%;
  }
}
</style>
