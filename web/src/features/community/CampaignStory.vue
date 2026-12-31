<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, onMounted, ref, shallowRef, watch, watchEffect } from 'vue';
import { motion } from '../../lib/preferences';
import { parseCampaignCss } from './campaignCss';
import templateCss from './campaignBase.css?inline';
import layerCss from './eventTitleLayer.css?inline';
import markCss from './eventTitleMark.css?inline';
import AppIcon from '../../components/AppIcon.vue';
import vinyl from '../../assets/events/vinyl.webp';
import EventTitleLayer from './EventTitleLayer.vue';
import EventTitleMark from './EventTitleMark.vue';
import { chapterSlots, eventImage, type TitlePlacement, type TitleSlot } from './eventProfile';
import { legible, pageStyle, type EventDesign } from './eventDesign';
import { dateText } from './query';
const props = defineProps<{
  design: EventDesign;
  customFont?: string;
  fontScope?: 'title' | 'page';
  title: string;
  bannerUrl?: string;
  titleImageUrl?: string;
  titlePlacement?: TitlePlacement;
  titleSlots?: TitleSlot[];
  editableTitle?: boolean;
  heroOnly?: boolean;
  startsAt: string;
  endsAt: string;
  action?: string;
  preview?: boolean;
  picking?: boolean;
}>();
defineEmits<{ activate: []; moveTitle: [value: TitlePlacement] }>();
const logoError = ref(false);
const artError = ref(false);
const story = ref<HTMLElement>();
const poster = ref<HTMLElement>();
const root = shallowRef<ShadowRoot>();
const sheet = computed(() => parseCampaignCss(props.design.css));
// One document per surface would break viewport units and scrolling. Put
// only promotional content behind a shadow boundary. No slotted forms, no
// innerHTML; even a fixed descendant is clipped to the outer .campaign.
onMounted(() => {
  const shadow = poster.value!.attachShadow({ mode: 'open' });
  const base = document.createElement('style');
  base.textContent = '@layer campaignBase {' + templateCss + layerCss + markCss + '}';
  const custom = document.createElement('style');
  custom.dataset.campaignCss = '';
  const accessibility = document.createElement('style');
  shadow.append(accessibility, base, custom);
  const stopMotion =
    '*, *::before, *::after {animation:none!important;transition:none!important;scroll-behavior:auto!important}';
  watchEffect(() => {
    // Typing an opening brace shouldn't flash the entire preview back to
    // the base design. Invalid drafts still fail the submit-time checks.
    if (!props.preview || !sheet.value.error) custom.textContent = sheet.value.text;
  });
  watchEffect(() => {
    const rule =
      motion.value === 'reduced'
        ? stopMotion
        : '@media (prefers-reduced-motion: reduce){' + stopMotion + '}';
    accessibility.textContent = '@layer {' + rule + '}';
  });
  root.value = shadow;
});
const valid = (url?: string) => (props.preview && url?.startsWith('blob:')) || eventImage(url);
const art = computed(() =>
  !artError.value && props.bannerUrl && valid(props.bannerUrl) ? props.bannerUrl : vinyl,
);
const logo = computed(() =>
  (!props.titleSlots || props.titleSlots.includes('hero')) &&
  !logoError.value &&
  valid(props.titleImageUrl)
    ? props.titleImageUrl
    : '',
);
const imageValue = (src: string) => 'url(' + JSON.stringify(src) + ')';
const date = (value: string) => dateText(value).replaceAll('/', '.');
watch(
  () => props.bannerUrl,
  () => {
    artError.value = false;
  },
);
watch(
  () => props.titleImageUrl,
  () => {
    logoError.value = false;
  },
);
function scrollStory() {
  const target = story.value;
  target?.scrollIntoView({ block: 'start' });
  target?.focus({ preventScroll: true });
}
</script>
<template>
  <div
    ref="poster"
    class="campaign"
    :style="{
      '--event-font': customFont,
      '--accent': design.accentColor,
      '--cta-text': legible(design.accentColor, '#07142a'),
      '--corner': design.borderRadius + 'px',
      '--focus': design.focus + '%',
      '--banner-image': imageValue(art),
      '--logo-image': titleImageUrl && valid(titleImageUrl) ? imageValue(titleImageUrl) : 'none',
    }"
  >
    <Teleport v-if="root" :to="root">
      <div
        class="poster"
        :class="[
          design.motion,
          customFont && 'font-' + (fontScope ?? 'title'),
          { preview, 'hero-only': heroOnly },
        ]"
      >
        <header class="campaign-stage hero" :style="pageStyle(design.hero)">
          <div class="campaign-art">
            <img
              :src="art"
              class="artwork"
              referrerpolicy="no-referrer"
              alt=""
              @error="artError = true"
              fetchpriority="high"
            />
          </div>
          <h1 class="wordmark title" :class="{ placed: logo && titlePlacement }">
            <span :class="{ 'sr-only': !!logo }">{{ title }}</span>
            <EventTitleLayer
              v-if="logo && titlePlacement"
              :src="logo"
              :placement="titlePlacement"
              :editable="editableTitle"
              @move="$emit('moveTitle', $event)"
              @error="logoError = true"
            />
            <img
              v-else-if="logo"
              class="logo"
              :src="logo"
              referrerpolicy="no-referrer"
              alt=""
              @error="logoError = true"
            />
          </h1>
          <div class="campaign-info info">
            <p class="tagline">{{ design.tagline }}</p>
            <p v-if="startsAt && endsAt" class="campaign-dates dates" :title="tr('北京时间')">
              {{ date(startsAt) }}　—　{{ date(endsAt) }}
            </p>
            <button
              v-if="action"
              class="campaign-join join"
              type="button"
              :disabled="preview && !picking"
              @click="$emit('activate')"
            >
              {{ action }}<AppIcon name="right" :size="24" />
            </button>
          </div>
          <button
            v-if="!preview"
            type="button"
            class="read"
            :aria-label="tr('阅读活动介绍')"
            @click="scrollStory"
          >
            <AppIcon name="arrow" :size="32" />
          </button>
        </header>
        <div v-if="!heroOnly" ref="story" tabindex="-1" class="story">
          <section
            v-for="(part, i) in design.sections"
            :key="i"
            class="chapter section"
            :class="[part.layout, design.ornament, 'section-' + (i + 1)]"
            :style="{
              ...pageStyle(part.style),
              '--space': part.paddingBlock + 'px',
            }"
          >
            <span v-if="design.ornament !== 'none'" aria-hidden="true" class="ornament"></span>
            <EventTitleMark
              v-if="titleSlots?.includes(chapterSlots[i]!)"
              location="chapter"
              :src="titleImageUrl"
              :preview="preview"
            />
            <div class="verse-inner inner">
              <h2 class="heading">
                <span class="heading-text">{{ part.heading }}</span>
              </h2>
              <p class="body">{{ part.body }}</p>
              <img
                v-if="part.layout.startsWith('image-')"
                class="illustration"
                :src="art"
                alt=""
                loading="lazy"
                referrerpolicy="no-referrer"
                @error="artError = true"
              />
            </div>
          </section>
        </div>
      </div>
    </Teleport>
  </div>
</template>
<style scoped>
.campaign {
  container: poster / inline-size;
  /* Negative margins and transformations belong to the artwork, never
     to the surrounding sign-up form or the admin's controls. */
  contain: paint style;
  isolation: isolate;
  position: relative;
  overflow: clip;
}
</style>
