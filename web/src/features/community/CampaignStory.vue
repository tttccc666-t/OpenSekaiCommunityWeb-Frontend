<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, watch, watchEffect } from 'vue';
import { campaignStyles, parseCampaignCss } from './campaignCss';
import AppIcon from '../../components/AppIcon.vue';
import vinyl from '../../assets/events/vinyl.webp';
import EventTitleLayer from './EventTitleLayer.vue';
import EventTitleMark from './EventTitleMark.vue';
import { chapterSlots, eventImage, type TitlePlacement, type TitleSlot } from './eventProfile';
import { legible, pageStyle, type EventDesign } from './eventDesign';
import { dateText } from './query';
const props = defineProps<{
  design: EventDesign;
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
}>();
defineEmits<{ activate: []; moveTitle: [value: TitlePlacement] }>();
const logoError = ref(false);
const artError = ref(false);
const story = ref<HTMLElement>();
const poster = ref<HTMLElement>();
const width = ref(0);
const sheet = computed(() => parseCampaignCss(props.design.css));
const responsive = computed(() => sheet.value.rules.some((rule) => rule.minWidth || rule.maxWidth));
watchEffect((cleanup) => {
  const node = poster.value;
  if (!node || !responsive.value) return;
  // Preview and live page may have different widths on the same screen.
  width.value = node.clientWidth;
  if (typeof ResizeObserver === 'undefined') return;
  // A breakpoint can change the poster height. Wait for the next frame
  // before writing, or WebKit reports another resize during the same delivery.
  let frame = 0;
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return;
    if (frame) cancelAnimationFrame(frame);
    const next = entry.contentRect.width;
    if (next === width.value) return;
    frame = requestAnimationFrame(() => {
      width.value = next;
      frame = 0;
    });
  });
  observer.observe(node);
  cleanup(() => {
    if (frame) cancelAnimationFrame(frame);
    observer.disconnect();
  });
});
const css = computed(() => campaignStyles(sheet.value, width.value));
const hero = computed(() => css.value('hero'));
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
    :class="[design.motion, { preview, 'hero-only': heroOnly }]"
    :style="{
      '--accent': design.accentColor,
      '--cta-text': legible(design.accentColor, '#07142a'),
      '--corner': design.borderRadius + 'px',
      '--focus': design.focus + '%',
      ...css('poster'),
    }"
  >
    <header
      class="campaign-stage"
      :class="{ 'custom-fill': hero.background || hero.backgroundImage }"
      :style="{
        ...pageStyle(design.hero),
        ...hero,
        '--canvas': hero.backgroundColor || design.hero.backgroundColor,
      }"
    >
      <div class="campaign-art">
        <img
          :src="art"
          :style="css('artwork')"
          referrerpolicy="no-referrer"
          alt=""
          @error="artError = true"
          fetchpriority="high"
        />
      </div>
      <h1
        class="wordmark"
        :class="{ placed: logo && titlePlacement }"
        :style="logo && titlePlacement ? undefined : css('title')"
      >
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
          :style="css('logo')"
          :src="logo"
          referrerpolicy="no-referrer"
          alt=""
          @error="logoError = true"
        />
      </h1>
      <div class="campaign-info">
        <p class="tagline" :style="css('tagline')">{{ design.tagline }}</p>
        <p
          v-if="startsAt && endsAt"
          class="campaign-dates"
          :style="css('dates')"
          :title="tr('北京时间')"
        >
          {{ date(startsAt) }}　—　{{ date(endsAt) }}
        </p>
        <button
          v-if="action"
          class="campaign-join"
          type="button"
          :disabled="preview"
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
    <div v-if="!heroOnly" ref="story" tabindex="-1" class="story" :style="css('story')">
      <section
        v-for="(part, i) in design.sections"
        :key="i"
        class="chapter"
        :class="[part.layout, design.ornament]"
        :style="{
          ...pageStyle(part.style),
          ...css('section', i),
          '--space': part.paddingBlock + 'px',
        }"
      >
        <EventTitleMark
          v-if="titleSlots?.includes(chapterSlots[i]!)"
          location="chapter"
          :style="css('logo', i)"
          :src="titleImageUrl"
          :preview="preview"
        />
        <div class="verse-inner" :style="css('inner', i)">
          <h2 :style="css('heading', i)">{{ part.heading }}</h2>
          <p :style="css('body', i)">{{ part.body }}</p>
          <img
            v-if="part.layout.startsWith('image-')"
            :style="css('illustration', i)"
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
</template>
<style scoped>
.campaign {
  container: poster / inline-size;
  /* Negative margins and transformations belong to the artwork, never
     to the surrounding sign-up form or the admin's controls. */
  contain: paint;
  isolation: isolate;
}
.campaign-stage {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-rows: minmax(34vh, 1fr) auto auto;
  min-height: calc(100svh - var(--preview-space, 0px));
  padding: max(80px, calc(64px + env(safe-area-inset-top))) max(6%, env(safe-area-inset-right))
    max(20px, env(safe-area-inset-bottom)) max(6%, env(safe-area-inset-left));
}
.preview .campaign-stage {
  min-height: max(450px, 65cqi);
  padding: 28px 5%;
  grid-template-rows: minmax(154px, 1fr) auto;
}
.campaign-art,
.campaign-art::after,
.campaign-art img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.campaign-art {
  z-index: -1;
  overflow: hidden;
}
.campaign-art::after {
  content: '';
  background: linear-gradient(
    #0b0f3026,
    transparent 26%,
    transparent 47%,
    color-mix(in srgb, var(--canvas) 92%, transparent) 69%,
    var(--canvas) 84%
  );
}
.custom-fill .campaign-art::after {
  background: linear-gradient(#0b0f3026, transparent 36%, #080c251f 64%, transparent 80%);
}
.campaign-art img {
  object-fit: cover;
  object-position: var(--focus) center;
  height: 74%;
  mask-image: linear-gradient(#000 81%, transparent 100%);
}
.wordmark {
  margin: 0 0 clamp(0px, 48svh - 286px, min(21svh, 15cqi));
  align-content: center;
  font-family: inherit;
  font-weight: 800;
  font-size: clamp(32px, 6cqi, 120px);
  line-height: 1.2;
  text-shadow:
    0 2px 6px #031539,
    0 0 28px #07142a;
  color: white;
}
/* Keep the drag surface stationary when switching from automatic layout. */
.hero-only .campaign-stage {
  padding-top: 56px;
}
.hero-only .wordmark:has(img) {
  margin: 0;
  min-height: 0;
  container-type: size;
}
.hero-only .wordmark > img {
  max-height: 100cqh;
}
.wordmark.placed {
  position: relative;
  margin: 0;
  align-self: stretch;
}
.wordmark img {
  display: inline-block;
  width: min(66cqi, 1120px);
  max-height: 37svh;
  vertical-align: middle;
  object-fit: contain;
  filter: drop-shadow(0 3px 8px #14235760);
}
.wordmark,
.campaign-info,
.verse-inner > * {
  min-width: 0;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.campaign-info {
  padding-block: 14px min(2.5cqi, 3svh);
}
.campaign-stage p,
.verse-inner p,
.verse-inner h2 {
  margin: 0;
}
.tagline,
.verse-inner h2 {
  font-size: clamp(
    min(26px, var(--size)),
    min(5cqi, calc(var(--size) * 0.8 + 0.68cqi)),
    var(--size)
  );
  font-weight: var(--weight);
  letter-spacing: min(var(--tracking), 0.48cqi);
  line-height: 1.45;
  white-space: pre-line;
}
.campaign-info .campaign-dates {
  margin-block-start: clamp(12px, 1.25cqi, 24px);
  font:
    500 clamp(13px, 1.52cqi, 25px) / 1.5 system-ui,
    sans-serif;
  letter-spacing: min(0.34cqi, 0.28em);
}
.campaign-join,
.read {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    filter 0.2s ease,
    transform 0.2s ease;
}
.campaign-join {
  color: var(--cta-text);
  background: var(--accent);
  border-radius: var(--corner);
  font-size: clamp(18px, 1.8cqi, 30px);
  letter-spacing: 0.06em;
  font-weight: 700;
  padding: 10px 26px;
  min-width: min(100%, clamp(186px, 19cqi, 310px));
  min-height: clamp(50px, 4.5cqi, 70px);
  gap: 18px;
  margin-top: clamp(22px, 2.7cqi, min(48px, 4svh));
}
.campaign-join:not(:disabled):hover {
  filter: brightness(1.08);
  transform: translateY(-2px);
}
.campaign-join:disabled {
  cursor: default;
  opacity: 1;
}
.read {
  justify-self: center;
  min-width: 48px;
  min-height: 48px;
  transform: rotate(90deg);
}
.read:hover {
  transform: translateY(4px) rotate(90deg);
}
.story {
  outline: none;
}
.chapter {
  position: relative;
  isolation: isolate;
  overflow: hidden;
}
.verse-inner {
  margin: auto;
  max-width: 1380px;
  width: 88%;
  padding-block: clamp(28px, calc(var(--space) * 0.5 + 3cqi), var(--space));
  display: grid;
  align-content: center;
  gap: clamp(12px, 1.4cqi, 22px);
}
.mark-chapter + .verse-inner {
  padding-block-start: clamp(16px, 2cqi, 32px);
}
.verse-inner p {
  font-size: clamp(16px, 1.46cqi, 22px);
  font-weight: 400;
  letter-spacing: min(0.4cqi, 0.14em);
  line-height: 1.8;
  white-space: pre-line;
  text-wrap: pretty;
}
.verse-inner img {
  object-fit: cover;
  width: 100%;
  height: auto;
  aspect-ratio: 2.18;
  object-position: 90% center;
}
.chapter::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  pointer-events: none;
  mask-image: linear-gradient(transparent, #000 24%, #000 72%, transparent);
}
.chapter.star::before,
.chapter.diamond::before {
  background:
    radial-gradient(
      ellipse 58% 68% at 56% 52%,
      color-mix(in srgb, var(--accent) 11%, transparent),
      transparent
    ),
    radial-gradient(ellipse 55% 86% at 48% 50%, #2875f848, transparent);
}
.chapter.star::after,
.chapter.line::after {
  content: '';
  position: absolute;
  z-index: -1;
  inset: calc(100% - 24px) -14% auto;
  height: 38%;
  transform: rotate(-2deg);
  border-top: 1px solid color-mix(in srgb, var(--accent) 23%, transparent);
  border-radius: 50%;
}
.chapter:not(.none) h2::before,
.verse:not(.none) h2::after {
  content: '';
  display: inline-block;
  vertical-align: middle;
  width: min(6cqi, 88px);
  height: 2px;
  background: var(--accent);
  margin-inline-end: 0.46em;
}
.verse:not(.none) h2::after {
  margin: 0 0 0 0.46em;
}
.verse.star h2::after,
.diamond h2::before {
  width: 0.62em;
  height: 0.62em;
  vertical-align: top;
  clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
}
@container poster (min-width:780px) {
  .chapter:not(.verse) .verse-inner {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.07fr);
    column-gap: 4cqi;
    grid-template-rows: auto auto;
  }
  .chapter:not(.verse) h2 {
    align-self: end;
  }
  .chapter:not(.verse) p {
    align-self: start;
  }
  .chapter img {
    grid-area: 1/2/3/3;
    align-self: center;
  }
  .image-left img {
    grid-column: 1;
    object-position: 10% center;
  }
  .chapter.split .verse-inner > * {
    align-self: center;
  }
  .split .verse-inner {
    row-gap: 0;
  }
  .image-left h2,
  .image-left p {
    grid-column: 2;
  }
}
@container poster (max-width:779px) {
  .wordmark {
    margin-bottom: min(15cqi, 12svh);
  }
  .wordmark img {
    width: 100%;
  }
  .campaign-art::after {
    background: linear-gradient(
      #0b0f3052,
      transparent 20%,
      transparent 44%,
      color-mix(in srgb, var(--canvas) 94%, transparent) 64%,
      var(--canvas) 76%
    );
  }
  .chapter:not(.verse) img {
    aspect-ratio: 1.8;
    margin-block-start: 10px;
  }
  .campaign-info {
    padding-bottom: 22px;
  }
  .campaign-info .campaign-dates {
    font-size: clamp(13px, 3.7cqi, 18px);
  }
}
@container poster (max-width: 480px) {
  .preview .campaign-stage {
    min-height: clamp(600px, 180cqi, 750px);
  }
}
@media (prefers-reduced-motion: no-preference) {
  html:not([data-motion='reduced']) .drift .campaign-art img {
    animation: drift 16s ease-out both;
  }
  html:not([data-motion='reduced']) .rise .wordmark,
  html:not([data-motion='reduced']) .drift .wordmark {
    animation: rise 0.8s ease-out both;
  }
  @keyframes drift {
    from {
      transform: scale(1.05);
    }
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
  }
}
</style>
