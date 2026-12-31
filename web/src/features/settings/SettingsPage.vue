<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  languages,
  language,
  preference,
  setLanguage,
  validPreference,
  languagePending,
  languageNotice,
  aprilLanguage,
} from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import AccentPicker from './AccentPicker.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import { vGlassPanel } from '../glass/glassPanel';
import { startTour } from '../tour/tour';
import {
  theme,
  graphite,
  celebrate,
  skipFiller,
  surfaceStyle,
  glassQuality,
  motion,
  density,
  fontSize,
  titlePreference,
  rememberFilters,
  audioVolume,
  autoplayPreview,
  previewSpeed,
  previewSpeeds,
  storageStatus,
  resetPreferences,
  type Theme,
} from '../../lib/preferences';

const themes: { value: Theme; title: string; subtitle: string; icon: string }[] = [
  {
    value: 'system',
    get title() {
      return tr('跟随系统');
    },
    get subtitle() {
      return tr('随设备切换明暗');
    },
    icon: 'monitor',
  },
  {
    value: 'light',
    get title() {
      return tr('浅色');
    },
    get subtitle() {
      return tr('明亮、轻盈的日常');
    },
    icon: 'sun',
  },
  {
    value: 'dark',
    get title() {
      return tr('深色');
    },
    get subtitle() {
      return tr('夜间也舒适清晰');
    },
    icon: 'moon',
  },
  {
    value: 'game',
    get title() {
      return tr('游戏风格');
    },
    get subtitle() {
      return tr('沉浸式选曲与预览');
    },
    icon: 'music',
  },
];
const confirmReset = ref(false);
const languageChoice = computed({
  get: () => preference.value,
  set: (next) => {
    if (validPreference(next)) void setLanguage(next);
  },
});
const languageItems = computed(() => [
  {
    value: 'auto',
    get label() {
      return tr('跟随浏览器');
    },
  },
  ...languages.map(([value, , label]) => ({ value, label })),
  { value: 'kebo', label: '刻薄话' },
]);
const route = useRoute();
const router = useRouter();
const sections = [
  {
    hash: '#appearance',
    get label() {
      return tr('外观');
    },
    icon: 'sun',
  },
  {
    hash: '#browsing',
    get label() {
      return tr('浏览');
    },
    icon: 'grid',
  },
  {
    hash: '#playback',
    get label() {
      return tr('音频与预览');
    },
    icon: 'music',
  },
  {
    hash: '#notifications',
    get label() {
      return tr('通知');
    },
    icon: 'bell',
  },
];
const activeSection = computed(
  () => sections.find(({ hash }) => hash === route.hash) ?? sections[0],
);
const sectionItems = computed(() => sections.map(({ hash, label }) => ({ value: hash, label })));
const sectionNav = ref<HTMLElement>();
const navSize = ref(Number.POSITIVE_INFINITY);
const compactNav = computed(
  () => navSize.value < (['zhs', 'zht', 'ja', 'ko'].includes(language.value) ? 336 : 620),
);
// Glisse segments have a fixed intrinsic width. Preserve their native geometry
// and switch to a picker when there is not enough room for the four labels.
const navWidth =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver(([entry]) => {
        if (entry) navSize.value = entry.contentRect.width;
      });
watch(sectionNav, (element) => {
  navWidth?.disconnect();
  if (element) navWidth?.observe(element);
});
onBeforeUnmount(() => navWidth?.disconnect());
function chooseSection(hash: string) {
  void router.push({ hash, query: route.query });
}
const resetNotice = ref('');
const glass = computed(() => surfaceStyle.value === 'glass');
const surfaceOptions = [
  {
    value: 'standard',
    get label() {
      return tr('标准');
    },
  },
  {
    value: 'glass',
    get label() {
      return tr('液态玻璃');
    },
  },
];
const qualityOptions = [
  {
    value: 'eco',
    get label() {
      return tr('低功耗');
    },
  },
  {
    value: 'standard',
    get label() {
      return tr('均衡');
    },
  },
  {
    value: 'full',
    get label() {
      return tr('完整');
    },
  },
];
const motionOptions = [
  {
    value: 'system',
    get label() {
      return tr('跟随系统');
    },
  },
  {
    value: 'reduced',
    get label() {
      return tr('减少动态效果');
    },
  },
];
const densityOptions = [
  {
    value: 'comfortable',
    get label() {
      return tr('舒适');
    },
  },
  {
    value: 'compact',
    get label() {
      return tr('紧凑');
    },
  },
];
const fontOptions = [
  {
    value: 'standard',
    get label() {
      return tr('标准');
    },
  },
  {
    value: 'large',
    get label() {
      return tr('大字');
    },
  },
];
const titleOptions = [
  {
    value: 'original',
    get label() {
      return tr('原名优先');
    },
  },
  {
    value: 'translated',
    get label() {
      return tr('译名优先');
    },
  },
];
const speedOptions = previewSpeeds.map((value) => ({
  value,
  label: `${value}×${value === 1 ? ' ' + ' ' + tr('· 标准') : ''}`,
}));
const volumeLabel = computed(() => `${Math.round(audioVolume.value * 100)}%`);
function reset() {
  resetPreferences();
  void setLanguage('auto');
  confirmReset.value = false;
  resetNotice.value =
    storageStatus.value === 'saved'
      ? tr('已恢复默认偏好。账号、发布内容和通知渠道均未更改。')
      : tr('当前页面已恢复默认，但浏览器未允许保存；重新打开后可能恢复旧偏好。');
}
</script>

<template>
  <div class="settings-page">
    <header class="settings-heading">
      <h1>{{ tr('网站设置') }}</h1>
      <span
        class="storage-badge"
        :class="{ unavailable: storageStatus === 'unavailable' }"
        role="status"
        ><AppIcon :name="storageStatus === 'saved' ? 'check' : 'info'" :size="15" />{{
          storageStatus === 'saved' ? tr('已保存到此浏览器') : tr('仅本次有效 · 无法保存')
        }}</span
      >
      <GlisseControl
        v-if="glass"
        kind="button"
        :label="tr('新手引导')"
        icon="play"
        @activate="startTour()"
      />
      <button v-else type="button" class="tour-button" @click="startTour()">
        <AppIcon name="play" :size="19" />{{ tr('新手引导') }}
      </button>
    </header>

    <nav v-if="glass" ref="sectionNav" class="settings-glass-nav" :aria-label="tr('设置分类')">
      <GlisseControl
        :kind="compactNav ? 'select' : 'segmented'"
        :label="tr('设置分类')"
        :items="sectionItems"
        :model-value="activeSection.hash"
        @update:model-value="chooseSection"
      />
    </nav>
    <nav v-else class="settings-nav" :aria-label="tr('设置分类')">
      <RouterLink
        v-for="section in sections"
        :key="section.hash"
        :to="{ hash: section.hash, query: route.query }"
        :aria-current="activeSection === section ? 'location' : undefined"
        ><AppIcon :name="section.icon" :size="20" />{{ section.label }}</RouterLink
      >
    </nav>

    <div class="settings-content">
      <section
        v-glass-panel
        id="appearance"
        class="settings-section"
        aria-labelledby="appearance-title"
      >
        <header class="settings-section-heading">
          <span class="section-symbol"><AppIcon name="sun" :size="25" /></span>
          <div>
            <h2 id="appearance-title">{{ tr('外观') }}</h2>
            <p>{{ tr('熟悉的社区，喜欢的模样。') }}</p>
          </div>
        </header>
        <div class="language-preference">
          <label class="preference-row" for="site-language">
            <span
              ><b
                >{{ tr('界面语言') }}
                <span v-if="language !== 'en'" lang="en" class="language-hint">Language</span></b
              >
              <small role="status" v-if="languageNotice === 'failed'">{{
                tr('语言包加载失败，请稍后重试。')
              }}</small>
              <small role="status" v-else-if="languageNotice === 'temporary'">{{
                tr('此浏览器无法保存偏好，仅本次有效。')
              }}</small>
              <small v-else-if="aprilLanguage"
                >今天是四月一日，刻薄话仅限今日。选择其他语言即可退出。</small
              >
              <small v-else-if="languageChoice === 'kebo'"
                >已手动开启刻薄话。换回其他语言即可退出。</small
              >
              <small v-else>{{ tr('只更改界面文字，保留曲名和社区内容。') }}</small>
            </span>
            <GlisseControl
              v-if="glass"
              id="site-language"
              v-model="languageChoice"
              :items="languageItems"
              class="glisse-setting-select"
              kind="select"
              :label="tr('界面语言')"
              :disabled="languagePending"
            />
            <select
              v-else
              id="site-language"
              class="select"
              v-model="languageChoice"
              :disabled="languagePending"
              :aria-label="tr('界面语言')"
            >
              <option v-for="item in languageItems" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>
          </label>
        </div>
        <fieldset class="theme-options" :class="{ graphite }">
          <legend>{{ tr('网站主题') }}</legend>
          <component
            :is="glass ? GlisseSurface : 'div'"
            v-for="option in themes"
            :key="option.value"
            class="theme-card"
            v-bind="
              glass
                ? {
                    interactive: true,
                    tint:
                      theme === option.value
                        ? 'color-mix(in srgb, var(--color-primary) 24%, transparent)'
                        : undefined,
                  }
                : {}
            "
          >
            <label
              class="theme-option"
              :class="[{ chosen: theme === option.value }, `preview-${option.value}`]"
            >
              <input v-model="theme" type="radio" name="theme" :value="option.value" />
              <span class="theme-miniature" aria-hidden="true"
                ><span class="mini-header"><i /><i /><i /></span
                ><span class="mini-layout"
                  ><span class="mini-sidebar"><i /><i /><i /></span
                  ><span class="mini-content"
                    ><span class="mini-cover"><AppIcon :name="option.icon" :size="19" /></span
                    ><span class="mini-lines"><i /><i /><i /></span></span></span
              ></span>
              <span class="theme-description"
                ><span
                  ><b>{{ option.title }}</b
                  ><small>{{ option.subtitle }}</small></span
                ><span class="theme-check" aria-hidden="true"
                  ><AppIcon v-if="theme === option.value" name="check" :size="13" /></span
              ></span>
            </label>
          </component>
        </fieldset>
        <label class="preference-row graphite-control" for="graphite">
          <span>
            <b>{{ tr('石墨深色') }}</b>
            <small>{{ tr('深色时使用低亮灰黑配色，保留自选主题色。') }}</small>
          </span>
          <GlisseControl
            v-if="glass"
            id="graphite"
            v-model="graphite"
            kind="switch"
            :label="tr('石墨深色')"
          />
          <input
            v-else
            id="graphite"
            v-model="graphite"
            class="toggle toggle-primary"
            type="checkbox"
            role="switch"
          />
        </label>
        <label class="preference-row graphite-control" for="celebrate">
          <span>
            <b>{{ tr('新年主题') }}</b>
            <small>{{
              tr(
                '元旦、春节自动换色。每天首次进广场必有拜年彩蛋，浏览时每次点击还有 20% 概率触发。',
              )
            }}</small>
          </span>
          <GlisseControl
            v-if="glass"
            id="celebrate"
            v-model="celebrate"
            kind="switch"
            :label="tr('新年主题')"
          />
          <input
            v-else
            id="celebrate"
            v-model="celebrate"
            class="toggle toggle-primary"
            type="checkbox"
            role="switch"
          />
        </label>
        <AccentPicker />
        <div class="preference-list">
          <label class="preference-row" for="surface-style"
            ><span
              ><b>{{ tr('界面材质') }}</b
              ><small>{{ tr('为导航、卡片与控件选择标准或液态玻璃外观。') }}</small></span
            ><GlisseControl
              v-if="glass"
              id="surface-style"
              v-model="surfaceStyle"
              class="glisse-setting-select"
              kind="select"
              :label="tr('界面材质')"
              :items="surfaceOptions"
            /><select v-else id="surface-style" class="select" v-model="surfaceStyle">
              <option value="standard">{{ tr('标准') }}</option>
              <option value="glass">{{ tr('液态玻璃') }}</option>
            </select></label
          >
          <label v-show="glass" class="preference-row" for="glass-quality"
            ><span
              ><b>{{ tr('玻璃效果质量') }}</b
              ><small>{{ tr('低功耗适合移动设备；完整效果需要更多图形性能。') }}</small></span
            ><GlisseControl
              v-if="glass"
              id="glass-quality"
              v-model="glassQuality"
              class="glisse-setting-select"
              kind="select"
              :label="tr('玻璃效果质量')"
              :items="qualityOptions"
            /><select
              v-else
              id="glass-quality"
              class="select"
              v-model="glassQuality"
              :disabled="surfaceStyle !== 'glass'"
            >
              <option value="eco">{{ tr('低功耗') }}</option>
              <option value="standard">{{ tr('均衡') }}</option>
              <option value="full">{{ tr('完整') }}</option>
            </select></label
          >
          <label class="preference-row" for="motion"
            ><span
              ><b>{{ tr('动态效果') }}</b
              ><small>{{ tr('跟随系统的减少动态效果偏好，或始终减少。') }}</small></span
            ><GlisseControl
              v-if="glass"
              id="motion"
              v-model="motion"
              class="glisse-setting-select"
              kind="select"
              :label="tr('动态效果')"
              :items="motionOptions"
            /><select v-else id="motion" class="select" v-model="motion">
              <option value="system">{{ tr('跟随系统') }}</option>
              <option value="reduced">{{ tr('减少动态效果') }}</option>
            </select></label
          >
          <label class="preference-row" for="density"
            ><span
              ><b>{{ tr('内容密度') }}</b
              ><small>{{ tr('调整谱面列表的信息间距。') }}</small></span
            ><GlisseControl
              v-if="glass"
              id="density"
              v-model="density"
              class="glisse-setting-select"
              kind="select"
              :label="tr('内容密度')"
              :items="densityOptions"
            /><select v-else id="density" class="select" v-model="density">
              <option value="comfortable">{{ tr('舒适') }}</option>
              <option value="compact">{{ tr('紧凑') }}</option>
            </select></label
          >
          <label class="preference-row" for="font-size"
            ><span
              ><b>{{ tr('阅读字号') }}</b
              ><small>{{ tr('放大界面文字，浏览更轻松。') }}</small></span
            ><GlisseControl
              v-if="glass"
              id="font-size"
              v-model="fontSize"
              class="glisse-setting-select"
              kind="select"
              :label="tr('阅读字号')"
              :items="fontOptions"
            /><select v-else id="font-size" class="select" v-model="fontSize">
              <option value="standard">{{ tr('标准') }}</option>
              <option value="large">{{ tr('大字') }}</option>
            </select></label
          >
        </div>
      </section>

      <section
        v-glass-panel
        id="browsing"
        class="settings-section"
        aria-labelledby="browsing-title"
      >
        <header class="settings-section-heading">
          <span class="section-symbol"><AppIcon name="grid" :size="20" /></span>
          <div>
            <h2 id="browsing-title">{{ tr('浏览') }}</h2>
            <p>{{ tr('更快找到下一张喜欢的谱面。') }}</p>
          </div>
        </header>
        <div class="preference-list">
          <label class="preference-row" for="title-preference"
            ><span
              ><b>{{ tr('谱面标题') }}</b
              ><small>{{ tr('没有译名时仍显示原名，作者信息始终保留。') }}</small></span
            ><GlisseControl
              v-if="glass"
              id="title-preference"
              v-model="titlePreference"
              class="glisse-setting-select"
              kind="select"
              :label="tr('谱面标题')"
              :items="titleOptions"
            /><select v-else id="title-preference" class="select" v-model="titlePreference">
              <option value="original">{{ tr('原名优先') }}</option>
              <option value="translated">{{ tr('译名优先') }}</option>
            </select></label
          >
          <label class="preference-row" for="remember-filters"
            ><span
              ><b>{{ tr('记住广场筛选') }}</b
              ><small>{{
                tr('保留分区、排序与难度，不保存搜索词或页码。链接中的筛选优先。')
              }}</small></span
            ><GlisseControl
              v-if="glass"
              id="remember-filters"
              v-model="rememberFilters"
              kind="switch"
              :label="tr('记住广场筛选')" /><input
              v-else
              id="remember-filters"
              v-model="rememberFilters"
              class="toggle toggle-primary"
              type="checkbox"
              role="switch"
          /></label>
        </div>
      </section>

      <section
        v-glass-panel
        id="playback"
        class="settings-section"
        aria-labelledby="playback-title"
      >
        <header class="settings-section-heading">
          <span class="section-symbol"><AppIcon name="music" :size="20" /></span>
          <div>
            <h2 id="playback-title">{{ tr('音频与预览') }}</h2>
            <p>{{ tr('按照自己的节奏，听见与看见。') }}</p>
          </div>
        </header>
        <div class="preference-list">
          <label class="preference-row volume-row" for="audio-volume"
            ><span
              ><b>{{ tr('默认音量') }}</b
              ><small>{{ tr('应用于谱面详情与游戏广场的音频预览。') }}</small></span
            ><span class="volume-control"
              ><GlisseControl
                v-if="glass"
                id="audio-volume"
                v-model="audioVolume"
                class="glisse-setting-slider"
                kind="slider"
                :label="tr('默认音量')"
                :min="0"
                :max="1"
                :step="0.05"
                :aria-valuetext="volumeLabel"
              /><input
                v-else
                id="audio-volume"
                v-model.number="audioVolume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                :aria-valuetext="volumeLabel"
              /><output for="audio-volume">{{ volumeLabel }}</output></span
            ></label
          >
          <label class="preference-row" for="skip-filler"
            ><span
              ><b>{{ tr('跳过开头空白段') }}</b
              ><small>{{
                tr('依据谱面设置的 fillerSec；旧版详情与游戏广场同样生效。')
              }}</small></span
            ><GlisseControl
              v-if="glass"
              id="skip-filler"
              v-model="skipFiller"
              kind="switch"
              :label="tr('跳过开头空白段')" /><input
              v-else
              id="skip-filler"
              v-model="skipFiller"
              class="toggle toggle-primary"
              type="checkbox"
              role="switch"
          /></label>
          <label class="preference-row" for="autoplay-preview"
            ><span
              ><b>{{ tr('选曲后自动播放预览') }}</b
              ><small>{{
                tr('仅在游戏广场点击选曲时播放，首次进入页面不会自动播放。')
              }}</small></span
            ><GlisseControl
              v-if="glass"
              id="autoplay-preview"
              v-model="autoplayPreview"
              kind="switch"
              :label="tr('选曲后自动播放预览')" /><input
              v-else
              id="autoplay-preview"
              v-model="autoplayPreview"
              class="toggle toggle-primary"
              type="checkbox"
              role="switch"
          /></label>
          <label class="preference-row" for="preview-speed"
            ><span
              ><b>{{ tr('纵向预览流速') }}</b
              ><small>{{ tr('仅调整谱面卷动速度，不改变音频速度。') }}</small></span
            ><GlisseControl
              v-if="glass"
              id="preview-speed"
              v-model="previewSpeed"
              class="glisse-setting-select"
              kind="select"
              :label="tr('纵向预览流速')"
              :items="speedOptions"
            /><select v-else id="preview-speed" class="select" v-model.number="previewSpeed">
              <option v-for="value in previewSpeeds" :key="value" :value="value">
                {{ value }}×{{ value === 1 ? tr('· 标准') : '' }}
              </option>
            </select></label
          >
        </div>
      </section>

      <section
        v-glass-panel
        id="notifications"
        class="settings-section"
        aria-labelledby="notifications-title"
      >
        <header class="settings-section-heading">
          <span class="section-symbol"><AppIcon name="bell" :size="20" /></span>
          <div>
            <h2 id="notifications-title">{{ tr('通知') }}</h2>
            <p>{{ tr('不错过社区里的每一次回应。') }}</p>
          </div>
        </header>
        <div class="preference-list">
          <RouterLink to="/inbox" class="preference-row settings-link"
            ><span
              ><b>{{ tr('站内消息') }}</b
              ><small>{{ tr('查看评论、点赞、关注与审核结果。') }}</small></span
            ><span class="link-label"
              >{{ tr('打开消息箱') }}<AppIcon name="arrow" :size="17" /></span
          ></RouterLink>
          <RouterLink to="/inbox#notification-channel-heading" class="preference-row settings-link"
            ><span
              ><b>{{ tr('通知渠道') }}</b
              ><small>{{ tr('在消息中心管理邮件与私密订阅，沿用现有通知设置。') }}</small></span
            ><span class="link-label">{{ tr('管理渠道') }}<AppIcon name="arrow" :size="17" /></span
          ></RouterLink>
        </div>
      </section>
    </div>

    <footer class="settings-footer">
      <p>
        <AppIcon name="lock" :size="15" />{{ tr('浏览偏好仅保存在此浏览器，不影响账号资料。') }}
      </p>
      <GlisseControl
        v-if="glass"
        kind="button"
        icon="refresh"
        :label="tr('恢复默认设置')"
        @activate="
          confirmReset = true;
          resetNotice = '';
        "
      />
      <button
        v-else-if="!confirmReset"
        class="reset-button"
        @click="
          confirmReset = true;
          resetNotice = '';
        "
      >
        <AppIcon name="refresh" :size="15" />{{ tr('恢复默认设置') }}
      </button>
      <div v-else class="reset-confirm" role="group" :aria-label="tr('确认恢复默认设置')">
        <span>{{ tr('恢复外观、浏览与预览偏好？不会清除账号数据。') }}</span
        ><button class="reset-button" @click="confirmReset = false">{{ tr('取消') }}</button>
        <button class="reset-button confirm-button" @click="reset">{{ tr('确认恢复') }}</button>
      </div>
      <GlisseSurface
        v-if="glass"
        v-model:open="confirmReset"
        kind="dialog"
        :title="tr('恢复外观、浏览与预览偏好？')"
        :description="tr('不会清除账号数据。')"
        :close-button="false"
      >
        <GlisseControl
          kind="button"
          class="ui-action"
          :label="tr('取消')"
          @activate="confirmReset = false"
        />
        <GlisseControl
          kind="button"
          class="ui-action"
          variant="filled"
          :label="tr('确认恢复')"
          @activate="reset"
        />
      </GlisseSurface>
      <p v-if="resetNotice" class="reset-notice" role="status">{{ resetNotice }}</p>
    </footer>
  </div>
</template>

<style scoped>
.settings-page {
  max-width: 1076px;
  margin: 20px auto 64px;
  color: var(--color-base-content);
  min-width: 0;
  --settings-muted: color-mix(in srgb, var(--color-base-content) 72%, transparent);
  --settings-line: color-mix(in srgb, var(--color-base-content) 18%, transparent);
}
.settings-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 26px;
}
.settings-heading h1 {
  font-size: clamp(1.5rem, 4vw, 2.125rem);
  font-weight: 750;
  margin: 6px auto 6px 0;
}
.settings-section-heading p,
.preference-row small,
.settings-footer p {
  color: var(--settings-muted);
}
.tour-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  border-radius: 999px;
  min-height: 42px;
  padding: 6px 18px;
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 6%, transparent);
  border: 1px solid var(--color-primary);
  font-size: 1rem;
  font-weight: 500;
  transition: background var(--motion-fast);
}
.tour-button:hover {
  background: color-mix(in srgb, var(--color-primary) 15%, transparent);
}
.storage-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  padding: 6px 14px;
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary);
  border-radius: 20px;
  font-size: 0.875rem;
}
.storage-badge.unavailable {
  color: var(--color-base-content);
  background: var(--color-base-200);
}
.settings-nav,
.settings-glass-nav {
  display: flex;
  margin-bottom: 28px;
}
.settings-glass-nav {
  justify-content: center;
}
.settings-nav {
  gap: 6px;
  padding: 4px;
  border: 1px solid var(--settings-line);
  background: var(--color-base-100);
  border-radius: 16px;
}
.settings-nav a {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 46px;
  flex: 1;
  padding: 8px;
  font-size: 1rem;
  border-radius: 12px;
  color: var(--color-base-content);
  text-decoration: none;
  min-width: 0;
  white-space: normal;
  overflow-wrap: anywhere;
  text-align: center;
  line-height: 1.28;
  transition:
    background var(--motion-fast),
    color var(--motion-fast);
}
.settings-nav a:hover {
  color: var(--color-primary);
  background: var(--color-secondary);
}
.settings-nav a[aria-current='location'] {
  background: color-mix(in srgb, var(--color-primary) 24%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 18%, transparent);
  font-weight: 600;
}
.settings-content {
  display: grid;
  gap: 20px;
  max-width: none;
  padding-top: 0;
}
.settings-section {
  scroll-margin-top: 28px;
  background: var(--color-base-100);
  border: 1px solid var(--settings-line);
  border-radius: 16px;
  padding: 24px 26px 16px;
  min-width: 0;
  box-shadow: var(--surface-shadow);
}
.settings-section-heading {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 20px;
}
.section-symbol {
  display: grid;
  place-items: center;
  width: 50px;
  height: 50px;
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 15%, transparent);
  border-radius: 50%;
  flex-shrink: 0;
}
.settings-section-heading h2 {
  margin: 0;
  font-size: 1.375rem;
  font-weight: 700;
  line-height: 1.25;
}
.settings-section-heading p {
  font-size: 0.875rem;
  margin: 4px 0 0;
}
.theme-options {
  border: 0;
  padding: 0;
  margin: 0 0 22px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  min-width: 0;
}
.theme-options legend {
  font-size: 1rem;
  font-weight: 600;
  margin-bottom: 12px;
}
.theme-card {
  min-width: 0;
}
.theme-option {
  position: relative;
  display: block;
  height: 100%;
  min-width: 0;
  border: 1px solid var(--settings-line);
  border-radius: 14px;
  padding: 10px;
  cursor: pointer;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}
.theme-option.chosen {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px var(--color-primary);
}
.theme-card.glisse-surface-host
  :deep(:is(.glisse-surface-root, .lg-glass, [data-glisse-vue-slot])) {
  height: 100%;
}
.theme-card.glisse-surface-host :deep(.lg-glass) {
  border-radius: 19px;
}
.theme-card.glisse-surface-host .theme-option {
  border: 0;
  box-shadow: none;
  border-radius: 19px;
}
.theme-card.glisse-surface-host .theme-miniature {
  border-radius: 11px;
}
.theme-card.glisse-surface-host .theme-description {
  padding-bottom: 3px;
}
.theme-option:has(input:focus-visible) {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}
.theme-option > input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}
.theme-miniature {
  display: block;
  height: 98px;
  overflow: hidden;
  border: 1px solid #e7e7ef;
  border-radius: 7px;
  background: #f7f7fb;
  color: #7560c8;
}
.mini-header {
  display: flex;
  gap: 3px;
  align-items: center;
  height: 18px;
  padding-inline: 6px;
  background: #fff;
  border-bottom: 1px solid #ecebf2;
}
.mini-header i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: #d9d6e8;
}
.mini-layout {
  display: flex;
  height: 80px;
}
.mini-sidebar {
  width: 24%;
  display: flex;
  gap: 6px;
  flex-direction: column;
  padding: 10px 5px;
  background: #fff;
}
.mini-sidebar i {
  display: block;
  height: 3px;
  background: #eae6f5;
  border-radius: 3px;
}
.mini-sidebar i:first-child {
  background: #baa9eb;
}
.mini-content {
  padding: 9px 7px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
}
.mini-cover {
  display: grid;
  place-items: center;
  width: 31px;
  height: 38px;
  border-radius: 5px;
  background: #e6dff7;
  flex-shrink: 0;
}
.mini-lines {
  display: grid;
  gap: 5px;
  flex: 1;
}
.mini-lines i {
  height: 3px;
  background: #d5d0e5;
  border-radius: 3px;
}
.mini-lines i:nth-child(2) {
  width: 68%;
}
.mini-lines i:last-child {
  width: 44%;
  background: #c5b4eb;
}
.preview-system .theme-miniature {
  background: linear-gradient(90deg, #f7f7fb 50%, #242332 50%);
}
.preview-system .mini-header {
  background: linear-gradient(90deg, #fff 50%, #32303f 50%);
}
.preview-dark .theme-miniature {
  background: #22212e;
  border-color: #454153;
  color: #c8b8f5;
}
.preview-dark .mini-header,
.preview-dark .mini-sidebar {
  background: #302c3e;
  border-color: #454153;
}
.preview-dark .mini-cover {
  background: #4b405f;
}
.preview-dark .mini-lines i,
.preview-dark .mini-sidebar i {
  background: #5a526b;
}
.graphite .preview-dark .theme-miniature {
  background: #101216;
  border-color: #383e48;
  color: #d2d5de;
}
.graphite .preview-dark :is(.mini-header, .mini-sidebar) {
  background: #1b1f25;
  border-color: #333942;
}
.graphite .preview-dark .mini-cover {
  background: #373c46;
}
.graphite .preview-dark :is(.mini-lines, .mini-sidebar) i {
  background: #575f6c;
}
.preference-row.graphite-control {
  margin-block: 12px;
  padding: 12px 14px;
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-control);
}
.preview-game .theme-miniature {
  background: #edf7f7;
}
.preview-game .mini-header {
  background: #e5dbf3;
}
.preview-game .mini-sidebar {
  background: #d7f1ed;
  transform: skewY(-5deg);
}
.preview-game .mini-cover {
  background: linear-gradient(135deg, #c4e9e4, #dbcaf6);
  transform: rotate(-5deg);
}
.theme-description {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 10px 3px 0;
}
.theme-description b {
  display: block;
  font-size: 0.9375rem;
  font-weight: 650;
}
.theme-description small {
  display: block;
  font-size: 0.8125rem;
  margin-top: 2px;
  color: var(--settings-muted);
}
.theme-check {
  display: grid;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 45%, transparent);
  width: 20px;
  height: 20px;
  border-radius: 50%;
  flex-shrink: 0;
}
.chosen .theme-check {
  color: var(--color-primary-content);
  background: var(--color-primary);
  border-color: var(--color-primary);
}
.theme-miniature :deep(.app-icon),
.theme-check :deep(.app-icon) {
  margin: 0;
  color: inherit;
}
.preference-list {
  min-width: 0;
}
.language-preference {
  margin-block: -0.4rem 0.65rem;
  border-bottom: 1px solid var(--color-base-300);
}
.language-hint {
  margin-inline-start: 0.3rem;
  font-size: 0.88em;
  font-weight: 500;
  opacity: 0.72;
}
.preference-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  min-height: 74px;
  padding: 11px 0;
  border-top: 1px solid var(--settings-line);
}
.preference-row > :deep(.glisse-control-host[data-glisse-kind='switch']) {
  flex-shrink: 0;
}
.preference-row:first-child {
  border-top: 0;
}
.preference-row > span:first-child {
  min-width: 0;
}
.preference-row b {
  display: block;
  font-size: 1rem;
  font-weight: 600;
}
.preference-row small {
  display: block;
  font-size: 0.875rem;
  line-height: 1.5;
  margin-top: 2px;
  max-width: none;
  opacity: 1;
}
.preference-row select,
.glisse-setting-select {
  flex-shrink: 0;
  width: min(100%, 200px);
  font-size: 1rem;
}
.glisse-setting-select {
  justify-content: flex-end;
}
.glisse-setting-select :deep(.lg-select),
.glisse-setting-select :deep(select) {
  width: 100%;
  min-width: 0;
}
.glisse-setting-slider {
  flex: 1;
  min-width: 0;
}
.preference-row input.toggle {
  flex-shrink: 0;
  cursor: pointer;
}
.preference-row:has(input.toggle) {
  cursor: pointer;
}
.volume-control {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 190px;
  flex-shrink: 0;
}
.volume-control input {
  min-width: 0;
  width: 100%;
  height: 44px;
  accent-color: var(--color-primary);
  cursor: pointer;
}
.volume-control output {
  width: 34px;
  flex-shrink: 0;
  font-size: calc(12px * var(--ui-font-scale, 1));
  font-variant-numeric: tabular-nums;
  color: var(--color-primary);
  text-align: right;
}
.settings-link {
  color: inherit;
  text-decoration: none;
}
.settings-link:hover b {
  color: var(--color-primary);
}
.link-label {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--color-primary);
  font-size: calc(12px * var(--ui-font-scale, 1));
  white-space: nowrap;
  min-height: 44px;
}
.settings-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 24px 4px;
}
.settings-footer p {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: calc(11px * var(--ui-font-scale, 1));
  line-height: 1.8;
}
.reset-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  background: transparent;
  border: 1px solid var(--color-base-300);
  color: var(--color-base-content);
  border-radius: 9px;
  padding: 9px 12px;
  cursor: pointer;
  font-size: calc(11px * var(--ui-font-scale, 1));
}
.reset-button:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.reset-confirm {
  width: 100%;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  padding: 12px;
  background: var(--color-base-100);
}
.reset-confirm > span:first-child {
  margin-right: auto;
  font-size: calc(12px * var(--ui-font-scale, 1));
  line-height: 1.7;
}
.confirm-button {
  color: var(--color-primary);
  border-color: var(--color-primary);
}
.settings-footer .reset-notice {
  width: 100%;
  color: var(--color-primary);
}
@media (max-width: 800px) {
  .settings-page {
    margin-top: 12px;
  }
  .theme-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .settings-heading {
    gap: 8px;
  }
  .settings-nav a {
    gap: 6px;
    font-size: 0.875rem;
    padding-inline: 3px;
  }
}
.tablet-layout .settings-page {
  container: tablet-settings / inline-size;
  margin-top: 0;
}
.tablet-layout .settings-heading,
.tablet-layout .settings-nav,
.tablet-layout .settings-glass-nav {
  margin-bottom: 18px;
}
.tablet-layout .settings-heading h1 {
  margin-block: 0;
  font-size: 1.75rem;
}
/* Use the width left by the navigation rail. Two rows of horizontal previews
   keep labels legible without pushing the colour controls below the fold. */
@container tablet-settings (max-width: 800px) {
  .settings-section {
    padding: 20px 18px 12px;
  }
  .settings-section-heading {
    gap: 12px;
    margin-bottom: 16px;
  }
  .theme-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 18px;
  }
  .theme-option {
    display: grid;
    grid-template-columns: 36% minmax(0, 1fr);
    align-items: center;
    gap: 10px;
    padding: 9px;
  }
  .theme-miniature {
    height: 68px;
  }
  .mini-layout {
    height: 50px;
  }
  .mini-content {
    padding: 5px;
  }
  .theme-description {
    padding: 0;
  }
  .preference-row {
    gap: 16px;
  }
  .preference-row select,
  .glisse-setting-select {
    width: min(36%, 180px);
  }
}
@media (max-width: 600px) {
  .settings-heading {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 4px;
    margin-bottom: 18px;
  }
  .settings-heading h1 {
    margin: 0;
  }
  .storage-badge {
    grid-area: 2 / 1;
    font-size: 0.75rem;
    background: transparent;
    padding: 0;
    gap: 4px;
  }
  .settings-heading > :last-child {
    grid-area: 1 / 2 / 3;
  }
  .tour-button {
    padding-inline: 12px;
    gap: 6px;
    font-size: 0.875rem;
  }
  .settings-nav,
  .settings-glass-nav {
    margin-bottom: 16px;
  }
  .settings-nav {
    gap: 1px;
    padding: 4px;
  }
  .settings-nav a {
    gap: 4px;
    font-size: 0.75rem;
    padding-inline: 3px;
    flex-direction: column;
  }
  .settings-section {
    padding: 18px 15px;
  }
  .settings-section-heading {
    margin-bottom: 18px;
    gap: 10px;
  }
  .section-symbol {
    width: 42px;
    height: 42px;
  }
  .theme-options {
    gap: 10px;
  }
  .theme-option {
    padding: 7px;
  }
  .theme-miniature {
    height: 84px;
  }
  .mini-layout {
    height: 66px;
  }
  .theme-description b {
    font-size: 0.875rem;
  }
  .preference-row {
    gap: 12px;
  }
  .preference-row select,
  .glisse-setting-select {
    width: min(48%, 150px);
    font-size: 0.875rem;
  }
  .preference-row b {
    font-size: 0.9375rem;
  }
  .preference-row small {
    font-size: 0.8125rem;
  }
  .volume-row {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }
  .volume-control {
    width: 100%;
  }
  .link-label {
    font-size: calc(11px * var(--ui-font-scale, 1));
    gap: 3px;
  }
  .theme-description small {
    font-size: 0.6875rem;
  }
  .settings-footer {
    gap: 10px;
  }
}
@media (max-width: 600px) {
  .language-preference .preference-row,
  :root:not(:lang(zh), :lang(ja), :lang(ko)) .preference-row:has(select, .glisse-setting-select) {
    align-items: stretch;
    flex-direction: column;
    gap: 8px;
  }
  .language-preference .preference-row :is(select, .glisse-setting-select),
  :root:not(:lang(zh), :lang(ja), :lang(ko)) .preference-row :is(select, .glisse-setting-select) {
    width: 100%;
  }
  :root:not(:lang(zh), :lang(ja), :lang(ko)) .settings-nav {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 3px;
  }
  :root:not(:lang(zh), :lang(ja), :lang(ko)) .settings-nav a {
    flex-direction: row;
    justify-content: start;
    padding-inline: 10px;
    gap: 7px;
    text-align: start;
    font-size: 0.825rem;
  }
}
@media (max-width: 380px) {
  .preference-row:has(select),
  .settings-link {
    align-items: stretch;
    flex-direction: column;
    gap: 6px;
  }
  .preference-row select,
  .glisse-setting-select {
    width: 100%;
  }
  .glisse-setting-select {
    justify-content: flex-start;
  }
}
@media (prefers-reduced-motion: reduce) {
  .theme-option {
    transition: none;
  }
}
:global([data-motion='reduced']) .theme-option {
  transition: none;
}
</style>
