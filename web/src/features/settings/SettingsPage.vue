<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppIcon from '../../components/AppIcon.vue';
import AccentPicker from './AccentPicker.vue';
import GlisseControl from '../glass/GlisseControl.vue';
import GlisseSurface from '../glass/GlisseSurface.vue';
import { vGlassPanel } from '../glass/glassPanel';
import { startTour } from '../tour/tour';
import {
  theme,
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
  { value: 'system', title: '跟随系统', subtitle: '随设备切换明暗', icon: 'monitor' },
  { value: 'light', title: '浅色', subtitle: '明亮、轻盈的日常', icon: 'sun' },
  { value: 'dark', title: '深色', subtitle: '夜间也舒适清晰', icon: 'moon' },
  { value: 'game', title: '游戏风格', subtitle: '沉浸式选曲与预览', icon: 'music' },
];
const confirmReset = ref(false);
const route = useRoute();
const router = useRouter();
const sections = [
  { hash: '#appearance', label: '外观', icon: 'sun' },
  { hash: '#browsing', label: '浏览', icon: 'grid' },
  { hash: '#playback', label: '音频与预览', icon: 'music' },
  { hash: '#notifications', label: '通知', icon: 'bell' },
];
const activeSection = computed(
  () => sections.find(({ hash }) => hash === route.hash) ?? sections[0],
);
const sectionItems = sections.map(({ hash, label }) => ({ value: hash, label }));
const sectionNav = ref<HTMLElement>();
const compactNav = ref(false);
// Glisse segments have a fixed intrinsic width. Preserve their native geometry
// and switch to a picker when there is not enough room for the four labels.
const navWidth =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver(([entry]) => {
        if (entry) compactNav.value = entry.contentRect.width < 336;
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
  { value: 'standard', label: '标准' },
  { value: 'glass', label: '液态玻璃' },
];
const qualityOptions = [
  { value: 'eco', label: '低功耗' },
  { value: 'standard', label: '均衡' },
  { value: 'full', label: '完整' },
];
const motionOptions = [
  { value: 'system', label: '跟随系统' },
  { value: 'reduced', label: '减少动态效果' },
];
const densityOptions = [
  { value: 'comfortable', label: '舒适' },
  { value: 'compact', label: '紧凑' },
];
const fontOptions = [
  { value: 'standard', label: '标准' },
  { value: 'large', label: '大字' },
];
const titleOptions = [
  { value: 'original', label: '原名优先' },
  { value: 'translated', label: '译名优先' },
];
const speedOptions = previewSpeeds.map((value) => ({
  value,
  label: `${value}×${value === 1 ? ' · 标准' : ''}`,
}));
const volumeLabel = computed(() => `${Math.round(audioVolume.value * 100)}%`);
function reset() {
  resetPreferences();
  confirmReset.value = false;
  resetNotice.value =
    storageStatus.value === 'saved'
      ? '已恢复默认偏好。账号、发布内容和通知渠道均未更改。'
      : '当前页面已恢复默认，但浏览器未允许保存；重新打开后可能恢复旧偏好。';
}
</script>

<template>
  <div class="settings-page">
    <header class="settings-heading">
      <h1>网站设置</h1>
      <span
        class="storage-badge"
        :class="{ unavailable: storageStatus === 'unavailable' }"
        role="status"
        ><AppIcon :name="storageStatus === 'saved' ? 'check' : 'info'" :size="15" />{{
          storageStatus === 'saved' ? '已保存到此浏览器' : '仅本次有效 · 无法保存'
        }}</span
      >
      <GlisseControl
        v-if="glass"
        kind="button"
        label="新手引导"
        icon="play"
        @activate="startTour()"
      />
      <button v-else type="button" class="tour-button" @click="startTour()">
        <AppIcon name="play" :size="19" />新手引导
      </button>
    </header>

    <nav v-if="glass" ref="sectionNav" class="settings-glass-nav" aria-label="设置分类">
      <GlisseControl
        :kind="compactNav ? 'select' : 'segmented'"
        label="设置分类"
        :items="sectionItems"
        :model-value="activeSection.hash"
        @update:model-value="chooseSection"
      />
    </nav>
    <nav v-else class="settings-nav" aria-label="设置分类">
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
            <h2 id="appearance-title">外观</h2>
            <p>熟悉的社区，喜欢的模样。</p>
          </div>
        </header>
        <fieldset class="theme-options">
          <legend>网站主题</legend>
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
        <AccentPicker />
        <div class="preference-list">
          <label class="preference-row" for="surface-style"
            ><span><b>界面材质</b><small>为导航、卡片与控件选择标准或液态玻璃外观。</small></span
            ><GlisseControl
              v-if="glass"
              id="surface-style"
              v-model="surfaceStyle"
              class="glisse-setting-select"
              kind="select"
              label="界面材质"
              :items="surfaceOptions"
            /><select v-else id="surface-style" class="select" v-model="surfaceStyle">
              <option value="standard">标准</option>
              <option value="glass">液态玻璃</option>
            </select></label
          >
          <label v-show="glass" class="preference-row" for="glass-quality"
            ><span
              ><b>玻璃效果质量</b
              ><small>低功耗适合移动设备；完整效果需要更多图形性能。</small></span
            ><GlisseControl
              v-if="glass"
              id="glass-quality"
              v-model="glassQuality"
              class="glisse-setting-select"
              kind="select"
              label="玻璃效果质量"
              :items="qualityOptions"
            /><select
              v-else
              id="glass-quality"
              class="select"
              v-model="glassQuality"
              :disabled="surfaceStyle !== 'glass'"
            >
              <option value="eco">低功耗</option>
              <option value="standard">均衡</option>
              <option value="full">完整</option>
            </select></label
          >
          <label class="preference-row" for="motion"
            ><span><b>动态效果</b><small>跟随系统的减少动态效果偏好，或始终减少。</small></span
            ><GlisseControl
              v-if="glass"
              id="motion"
              v-model="motion"
              class="glisse-setting-select"
              kind="select"
              label="动态效果"
              :items="motionOptions"
            /><select v-else id="motion" class="select" v-model="motion">
              <option value="system">跟随系统</option>
              <option value="reduced">减少动态效果</option>
            </select></label
          >
          <label class="preference-row" for="density"
            ><span><b>内容密度</b><small>调整谱面列表的信息间距。</small></span
            ><GlisseControl
              v-if="glass"
              id="density"
              v-model="density"
              class="glisse-setting-select"
              kind="select"
              label="内容密度"
              :items="densityOptions"
            /><select v-else id="density" class="select" v-model="density">
              <option value="comfortable">舒适</option>
              <option value="compact">紧凑</option>
            </select></label
          >
          <label class="preference-row" for="font-size"
            ><span><b>阅读字号</b><small>放大界面文字，浏览更轻松。</small></span
            ><GlisseControl
              v-if="glass"
              id="font-size"
              v-model="fontSize"
              class="glisse-setting-select"
              kind="select"
              label="阅读字号"
              :items="fontOptions"
            /><select v-else id="font-size" class="select" v-model="fontSize">
              <option value="standard">标准</option>
              <option value="large">大字</option>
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
            <h2 id="browsing-title">浏览</h2>
            <p>更快找到下一张喜欢的谱面。</p>
          </div>
        </header>
        <div class="preference-list">
          <label class="preference-row" for="title-preference"
            ><span><b>谱面标题</b><small>没有译名时仍显示原名，作者信息始终保留。</small></span
            ><GlisseControl
              v-if="glass"
              id="title-preference"
              v-model="titlePreference"
              class="glisse-setting-select"
              kind="select"
              label="谱面标题"
              :items="titleOptions"
            /><select v-else id="title-preference" class="select" v-model="titlePreference">
              <option value="original">原名优先</option>
              <option value="translated">译名优先</option>
            </select></label
          >
          <label class="preference-row" for="remember-filters"
            ><span
              ><b>记住广场筛选</b
              ><small>保留分区、排序与难度，不保存搜索词或页码。链接中的筛选优先。</small></span
            ><GlisseControl
              v-if="glass"
              id="remember-filters"
              v-model="rememberFilters"
              kind="switch"
              label="记住广场筛选" /><input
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
            <h2 id="playback-title">音频与预览</h2>
            <p>按照自己的节奏，听见与看见。</p>
          </div>
        </header>
        <div class="preference-list">
          <label class="preference-row volume-row" for="audio-volume"
            ><span><b>默认音量</b><small>应用于谱面详情与游戏广场的音频预览。</small></span
            ><span class="volume-control"
              ><GlisseControl
                v-if="glass"
                id="audio-volume"
                v-model="audioVolume"
                class="glisse-setting-slider"
                kind="slider"
                label="默认音量"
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
              ><b>跳过开头空白段</b
              ><small>依据谱面设置的 fillerSec；旧版详情与游戏广场同样生效。</small></span
            ><GlisseControl
              v-if="glass"
              id="skip-filler"
              v-model="skipFiller"
              kind="switch"
              label="跳过开头空白段" /><input
              v-else
              id="skip-filler"
              v-model="skipFiller"
              class="toggle toggle-primary"
              type="checkbox"
              role="switch"
          /></label>
          <label class="preference-row" for="autoplay-preview"
            ><span
              ><b>选曲后自动播放预览</b
              ><small>仅在游戏广场点击选曲时播放，首次进入页面不会自动播放。</small></span
            ><GlisseControl
              v-if="glass"
              id="autoplay-preview"
              v-model="autoplayPreview"
              kind="switch"
              label="选曲后自动播放预览" /><input
              v-else
              id="autoplay-preview"
              v-model="autoplayPreview"
              class="toggle toggle-primary"
              type="checkbox"
              role="switch"
          /></label>
          <label class="preference-row" for="preview-speed"
            ><span><b>纵向预览流速</b><small>仅调整谱面卷动速度，不改变音频速度。</small></span
            ><GlisseControl
              v-if="glass"
              id="preview-speed"
              v-model="previewSpeed"
              class="glisse-setting-select"
              kind="select"
              label="纵向预览流速"
              :items="speedOptions"
            /><select v-else id="preview-speed" class="select" v-model.number="previewSpeed">
              <option v-for="value in previewSpeeds" :key="value" :value="value">
                {{ value }}×{{ value === 1 ? ' · 标准' : '' }}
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
            <h2 id="notifications-title">通知</h2>
            <p>不错过社区里的每一次回应。</p>
          </div>
        </header>
        <div class="preference-list">
          <RouterLink to="/inbox" class="preference-row settings-link"
            ><span><b>站内消息</b><small>查看评论、点赞、关注与审核结果。</small></span
            ><span class="link-label">打开消息箱<AppIcon name="arrow" :size="17" /></span
          ></RouterLink>
          <RouterLink to="/inbox#notification-channel-heading" class="preference-row settings-link"
            ><span
              ><b>通知渠道</b><small>在消息中心管理邮件与私密订阅，沿用现有通知设置。</small></span
            ><span class="link-label">管理渠道<AppIcon name="arrow" :size="17" /></span
          ></RouterLink>
        </div>
      </section>
    </div>

    <footer class="settings-footer">
      <p><AppIcon name="lock" :size="15" />浏览偏好仅保存在此浏览器，不影响账号资料。</p>
      <GlisseControl
        v-if="glass"
        kind="button"
        icon="refresh"
        label="恢复默认设置"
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
        <AppIcon name="refresh" :size="15" />恢复默认设置
      </button>
      <div v-else class="reset-confirm" role="group" aria-label="确认恢复默认设置">
        <span>恢复外观、浏览与预览偏好？不会清除账号数据。</span
        ><button class="reset-button" @click="confirmReset = false">取消</button>
        <button class="reset-button confirm-button" @click="reset">确认恢复</button>
      </div>
      <GlisseSurface
        v-if="glass"
        v-model:open="confirmReset"
        kind="dialog"
        title="恢复外观、浏览与预览偏好？"
        description="不会清除账号数据。"
        :close-button="false"
      >
        <GlisseControl
          kind="button"
          class="ui-action"
          label="取消"
          @activate="confirmReset = false"
        />
        <GlisseControl
          kind="button"
          class="ui-action"
          variant="filled"
          label="确认恢复"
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
  white-space: nowrap;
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
