<script setup lang="ts">
import { tr } from '../../i18n';

import { computed, ref, nextTick, watch } from 'vue';
import UiCheckbox from '../../components/UiCheckbox.vue';
import UiSelect from '../../components/UiSelect.vue';
import UiField from '../../components/UiField.vue';
import UiButton from '../../components/UiButton.vue';
import AppIcon from '../../components/AppIcon.vue';
import EventBanner from '../community/EventBanner.vue';
import EventTitleMark from '../community/EventTitleMark.vue';
import { chapterSlots } from '../community/eventProfile';
import CampaignStory from '../community/CampaignStory.vue';
import {
  legible,
  type CampaignSection,
  type EventDesign,
  type PageStyle,
} from '../community/eventDesign';
import type { AssistantContext, ReviewTarget } from './eventGeneration';
import { chooseArt, clearArt } from './eventDraft';
import { useEventFont } from '../community/useEventFont';
import EventAssistant from './EventAssistant.vue';
import CampaignPatch from './CampaignPatch.vue';
import CampaignCssEditor from './CampaignCssEditor.vue';
const props = defineProps<AssistantContext>();
const active = defineModel<ReviewTarget | undefined>('active');
const reviewer = defineModel<ReviewTarget | undefined>('reviewer');
const design = computed(() => props.draft.campaign);
const fontPicker = ref<HTMLInputElement>();
const { family: customFont, failed: fontFailed } = useEventFont(() =>
  design.value ? props.draft.font.file || props.draft.font.url : undefined,
);
const removed = ref<EventDesign>();
const pagePreview = ref(false);
const previewPhone = ref(false);
const baseline = ref(false);
const patcher = ref<InstanceType<typeof CampaignPatch>>();
const sample = ref<HTMLElement>();
const candidate = ref<string>();
const picking = computed(() => active.value === 'patch');
watch(picking, (v) => {
  if (v) baseline.value = false;
});
watch(pagePreview, (show) => {
  if (!show && picking.value) active.value = undefined;
});
watch(
  () => design.value?.css,
  () => {
    baseline.value = false;
  },
);
const previewDesign = computed(() =>
  design.value && picking.value && candidate.value
    ? { ...design.value, css: candidate.value }
    : design.value && baseline.value
      ? { ...design.value, css: undefined }
      : design.value,
);
function verse(style: PageStyle): CampaignSection {
  return { layout: 'verse', heading: '', body: '', style: { ...style }, paddingBlock: 68 };
}
function openOnError(event: Event) {
  (event.currentTarget as HTMLDetailsElement).open = true;
}
const editor = ref<HTMLElement>();
async function openSection(index: number, first = false) {
  await nextTick();
  const part = editor.value?.querySelectorAll<HTMLDetailsElement>(
    ':scope > details.controls-section',
  )[index];
  if (!part) return;
  part.open = true;
  const target = first ? editor.value?.querySelector('input') : part.querySelector('input');
  target?.focus();
}
function addSection() {
  const current = design.value;
  if (!current || current.sections.length >= 4) return;
  current.sections.push(verse(current.hero));
  void openSection(current.sections.length);
}
function toggle() {
  if (design.value) {
    removed.value = design.value;
    props.draft.campaign = undefined;
    pagePreview.value = false;
    baseline.value = false;
    return;
  }
  const hero: PageStyle = {
    backgroundColor: '#0e132c',
    color: '#ffffff',
    fontFamily: 'serif',
    fontSize: 42,
    letterSpacing: 4,
    fontWeight: '400',
    textAlign: 'center',
  };
  props.draft.campaign = removed.value ?? {
    tagline: '',
    hero,
    accentColor: '#ffd09e',
    borderRadius: 14,
    focus: 50,
    motion: 'drift',
    ornament: 'star',
    sections: [verse(hero)],
  };
  if (!removed.value) void openSection(1, true);
  removed.value = undefined;
}
function editSection(index: number, by: -1 | 0 | 1) {
  const parts = design.value?.sections;
  if (!parts?.[index] || !parts[index + by] || (!by && parts.length === 1)) return;
  // Follow the same chapter through a move; never inherit a removed chapter's mark.
  const before = parts.slice();
  const [part] = parts.splice(index, 1);
  if (by) parts.splice(index + by, 0, part!);
  props.draft.titleSlots = props.draft.titleSlots.flatMap((slot) => {
    const old = chapterSlots.findIndex((key) => key === slot);
    if (old < 0) return [slot];
    const next = parts.indexOf(before[old]!);
    return next < 0 ? [] : [chapterSlots[next]!];
  });
}
const styles = computed(() =>
  design.value ? [design.value.hero, ...design.value.sections.map((p) => p.style)] : [],
);
const section = (i: number) => design.value!.sections[i - 1]!;
</script>
<template>
  <section ref="editor" class="designer" :aria-label="tr('宣传页编辑')">
    <EventAssistant
      v-bind="props"
      v-model:active="active"
      v-model:reviewer="reviewer"
      target="campaign"
      :custom-font="customFont"
    >
      <div class="design-bar">
        <h3>{{ tr('活动宣传页') }}</h3>
        <UiButton type="button" class="btn btn-outline" @click="toggle"
          ><AppIcon :name="design ? 'close' : 'edit'" :size="16" />{{
            design ? tr('恢复普通版') : removed ? tr('撤销移除') : tr('手动设计')
          }}</UiButton
        >
      </div>
    </EventAssistant>
    <p class="content-muted">
      {{
        design
          ? tr('点星标可重做整页，也可只改 CSS，保留文案。时间、报名入口和参赛作品由网站更新。')
          : tr('默认展示横幅和参赛作品。可手动设计，也可点星标让 Gemini 设计独立宣传页。')
      }}
    </p>
    <template v-if="design">
      <section class="font-editor">
        <div class="design-bar">
          <strong>{{ tr('自定义字体') }}</strong>
          <input
            type="file"
            ref="fontPicker"
            hidden
            accept=".woff2,.woff,.ttf,.otf"
            :disabled="locked"
            @change="chooseArt(draft.font, $event.currentTarget as HTMLInputElement)"
          />
          <UiButton
            type="button"
            class="btn btn-outline btn-sm"
            :disabled="locked"
            @click="fontPicker?.click()"
          >
            <AppIcon name="upload" :size="16" /> {{ draft.font.url ? tr('替换') : tr('上传字体') }}
          </UiButton>
          <UiButton
            type="button"
            class="btn btn-ghost btn-sm"
            v-if="draft.font.url"
            :disabled="locked"
            @click="clearArt(draft.font)"
          >
            {{ tr('移除') }}
          </UiButton>
        </div>
        <small class="content-muted"
          >WOFF2 / WOFF / TTF / OTF · ≤ 12 MiB · {{ tr('请使用有网页嵌入授权的字体。') }}</small
        >
        <p v-if="draft.font.error || fontFailed" class="content-error" role="alert">
          {{ draft.font.error || tr('字体无法预览，已回退到默认字体。') }}
        </p>
        <template v-if="draft.font.url">
          <div class="font-controls">
            <label
              >{{ tr('应用范围') }}
              <UiSelect
                v-model="draft.fontScope"
                :label="tr('应用范围')"
                :disabled="locked"
                :options="{ title: tr('仅标题与宣传语'), page: tr('整个活动页') }"
              />
            </label>
            <div>
              <small class="content-muted">{{ draft.font.file?.name || tr('已保存至云端') }}</small>
              <p class="font-example" :style="{ fontFamily: customFont }">
                {{ title || tr('活动标题') }} · Aa 123
              </p>
            </div>
          </div>
          <small class="content-muted"
            >CSS · <code>font-family: var(--event-font), sans-serif;</code></small
          >
        </template>
      </section>
      <label
        >{{ tr('首屏宣传语')
        }}<UiField
          :label="tr('首屏宣传语')"
          v-model="design.tagline"
          :max-length="50"
          required
          :placeholder="tr('用一句话邀请大家参加活动')"
      /></label>
      <details
        class="controls-section"
        v-for="(style, i) in styles"
        :key="i"
        @invalid.capture="openOnError"
      >
        <summary>
          {{
            i
              ? tr('第') + ' ' + i + ' ' + tr('段 ·') + ' ' + (section(i).heading || tr('添加图文'))
              : tr('首屏与整体风格')
          }}
        </summary>
        <div class="controls">
          <template v-if="i">
            <label class="both"
              >{{ tr('段落标题')
              }}<UiField
                v-model="section(i).heading"
                :label="tr('段落标题')"
                :max-length="40"
                required
            /></label>
            <label class="both"
              >{{ tr('段落正文')
              }}<textarea
                v-model="section(i).body"
                class="textarea"
                maxlength="320"
                rows="3"
                required
              />
            </label>
            <label
              >{{ tr('版式')
              }}<UiSelect
                v-model="section(i).layout"
                :label="tr('版式')"
                :options="{
                  verse: tr('通栏文字'),
                  split: tr('双栏文字'),
                  'image-left': tr('头图在左'),
                  'image-right': tr('头图在右'),
                }"
                :disabled="locked"
            /></label>
            <label
              >{{ tr('上下留白 ·') }} {{ section(i).paddingBlock }} px<UiField
                type="range"
                v-model="section(i).paddingBlock"
                :min="36"
                :max="140"
                :label="tr('上下留白')"
                :disabled="locked"
            /></label>
          </template>
          <template v-else>
            <label
              >{{ tr('装饰')
              }}<UiSelect
                v-model="design.ornament"
                :label="tr('装饰')"
                :options="{
                  star: tr('星芒'),
                  diamond: tr('菱形'),
                  line: tr('线条'),
                  none: tr('无'),
                }"
                :disabled="locked"
            /></label>
            <label
              >{{ tr('入场动画')
              }}<UiSelect
                v-model="design.motion"
                :label="tr('入场动画')"
                :options="{ drift: tr('镜头拉远'), rise: tr('标题浮现'), still: tr('无') }"
                :disabled="locked"
            /></label>
            <label>{{ tr('强调色') }}<input type="color" v-model="design.accentColor" /></label>
            <label
              >{{ tr('按钮圆角 ·') }} {{ design.borderRadius }} px<UiField
                type="range"
                :min="0"
                :max="32"
                v-model="design.borderRadius"
                :label="tr('按钮圆角')"
                :disabled="locked"
            /></label>
            <label class="both"
              >{{ tr('头图横向焦点 ·') }} {{ design.focus }}%<UiField
                type="range"
                :min="0"
                :max="100"
                v-model="design.focus"
                :label="tr('头图横向焦点')"
                :disabled="locked"
            /></label>
          </template>
          <label>{{ tr('背景色') }}<input type="color" v-model="style.backgroundColor" /></label>
          <label>{{ tr('文字色') }}<input type="color" v-model="style.color" /></label>
          <p
            v-if="legible(style.backgroundColor, style.color) !== style.color"
            class="content-muted both"
          >
            {{ tr('当前颜色对比度偏低，预览和发布将使用') }}
            {{ legible(style.backgroundColor, style.color) }}。
          </p>
          <label
            >{{ tr('字体')
            }}<UiSelect
              v-model="style.fontFamily"
              :label="tr('字体')"
              :options="{ serif: tr('宋体'), 'sans-serif': tr('黑体'), monospace: tr('等宽') }"
              :disabled="locked"
          /></label>
          <label
            >{{ tr('字重')
            }}<UiSelect
              v-model="style.fontWeight"
              :label="tr('字重')"
              :options="{ '400': tr('常规'), '600': tr('中粗'), '800': tr('粗体') }"
              :disabled="locked"
          /></label>
          <label
            >{{ tr('对齐')
            }}<UiSelect
              v-model="style.textAlign"
              :label="tr('对齐')"
              :options="{ left: tr('靠左'), center: tr('居中'), right: tr('靠右') }"
              :disabled="locked"
          /></label>
          <label
            >{{ tr('标题字距 ·') }} {{ style.letterSpacing }} px<UiField
              type="range"
              :min="0"
              :max="12"
              v-model="style.letterSpacing"
              :label="tr('标题字距')"
              :disabled="locked"
          /></label>
          <label class="both"
            >{{ tr('标题字号 ·') }} {{ style.fontSize }} px<UiField
              type="range"
              :min="28"
              :max="80"
              v-model="style.fontSize"
              :label="tr('标题字号')"
              :disabled="locked"
          /></label>
          <div v-if="i" class="design-bar both">
            <UiButton
              type="button"
              class="btn btn-ghost"
              :disabled="i === 1"
              @click="editSection(i - 1, -1)"
              >{{ tr('上移') }}</UiButton
            >
            <UiButton
              type="button"
              class="btn btn-ghost"
              :disabled="i === design.sections.length"
              @click="editSection(i - 1, 1)"
              >{{ tr('下移') }}</UiButton
            >
            <UiButton
              type="button"
              class="btn btn-ghost"
              :disabled="design.sections.length === 1"
              @click="editSection(i - 1, 0)"
              >{{ tr('移除此段') }}</UiButton
            >
          </div>
        </div>
      </details>
      <div class="design-bar">
        <UiButton
          v-if="design.sections.length < 4"
          type="button"
          class="btn btn-ghost"
          @click="addSection"
          ><AppIcon name="plus" :size="16" />{{ tr('添加段落') }}</UiButton
        >
      </div>
    </template>
    <template v-if="design || draft.logo.url">
      <div class="design-bar">
        <UiButton
          type="button"
          class="btn btn-outline"
          :disabled="reviewer === 'patch'"
          :aria-expanded="pagePreview"
          @click="pagePreview = !pagePreview"
          ><AppIcon name="eye" :size="16" />{{
            pagePreview ? tr('收起预览') : design ? tr('预览宣传页') : tr('预览活动页')
          }}</UiButton
        >
      </div>
      <div v-if="pagePreview" class="design-bar">
        <label class="narrow"
          ><UiCheckbox class="checkbox" v-model="previewPhone" :label="tr('模拟手机宽度')" />{{
            tr('模拟手机宽度')
          }}</label
        >
        <label v-if="design?.css && !picking" class="narrow">
          <UiCheckbox class="checkbox" v-model="baseline" :label="tr('对照基础样式')" />{{
            tr('对照基础样式')
          }}
        </label>
      </div>
      <CampaignPatch
        v-if="design && pagePreview"
        ref="patcher"
        v-bind="props"
        :sample="sample"
        v-model:active="active"
        v-model:reviewer="reviewer"
        v-model:candidate="candidate"
        v-model:phone="previewPhone"
      />
      <div class="studio">
        <CampaignCssEditor v-if="design" v-model="design.css" />
        <div
          v-if="pagePreview"
          ref="sample"
          @click.capture="patcher?.pick($event)"
          class="sample"
          :class="{ phone: previewPhone, picking }"
        >
          <CampaignStory
            v-if="previewDesign"
            :title-slots="draft.titleSlots"
            preview
            :banner-url="draft.banner.url"
            :title-image-url="draft.logo.url"
            :title-placement="draft.titlePlacement"
            :picking="picking"
            :editable-title="!picking"
            @move-title="draft.titlePlacement = $event"
            :design="previewDesign"
            :custom-font="customFont"
            :font-scope="draft.fontScope"
            :title="title"
            :starts-at="startsAt"
            :ends-at="endsAt"
            :action="tr('参加活动')"
          />
          <EventBanner
            v-else
            preview
            :campaign-title="title || tr('活动标题')"
            :banner-url="draft.banner.url"
            :title-image-url="draft.titleSlots.includes('hero') ? draft.logo.url : undefined"
            :title-placement="draft.titlePlacement"
            editable-title
            @move-title="draft.titlePlacement = $event"
          />
          <div
            v-if="
              draft.logo.url &&
              (draft.titleSlots.includes('overview') || draft.titleSlots.includes('footer'))
            "
            class="sample-body"
          >
            <EventTitleMark
              v-if="draft.titleSlots.includes('overview')"
              location="overview"
              :src="draft.logo.url"
              preview
            />
            <b>{{ tr('活动报名') }}</b>
            <p v-if="summary">{{ summary }}</p>
            <EventTitleMark
              v-if="draft.titleSlots.includes('footer')"
              location="footer"
              :src="draft.logo.url"
              preview
            />
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
<style scoped>
.designer {
  container: designer / inline-size;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
}
.design-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.font-editor {
  display: grid;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--surface-border);
  border-radius: 12px;
  overflow-wrap: anywhere;
}
.font-editor .design-bar strong {
  margin-inline-end: auto;
}
.font-controls {
  display: grid;
  align-items: center;
  gap: 14px;
}
.font-example {
  font-size: 1.35rem;
  line-height: 1.4;
}
@container designer (min-width:510px) {
  .font-controls {
    grid-template-columns: minmax(155px, 2fr) minmax(0, 3fr);
  }
}
.design-bar h3 {
  font-size: 1.125rem;
  font-weight: 680;
  margin-right: auto;
}
.designer label {
  display: grid;
  min-width: 0;
  gap: 7px;
}
.designer details {
  border: 1px solid var(--surface-border);
  border-radius: 12px;
  padding-inline: 14px;
}
.designer summary {
  cursor: pointer;
  padding-block: 13px;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.controls {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding-bottom: 16px;
}
.controls :is(.select, input[type='range'], input[type='color']) {
  width: 100%;
  min-width: 0;
  accent-color: var(--color-primary);
  align-self: center;
  cursor: pointer;
}
.controls input[type='color'] {
  height: 38px;
}
.both {
  grid-column: 1/-1;
}
.studio {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
}
@container designer (min-width: 740px) {
  .studio:has(.sheet[open] + .sample) {
    grid-template-columns: minmax(0, 2fr) minmax(360px, 3fr);
  }
  .studio:has(.sheet[open]) .sample {
    margin-block: 0;
    max-height: min(73dvh, 720px);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}
.sample {
  --event-night: #0e132c;
  background: var(--event-night);
  width: 100%;
  margin: auto;
  overflow: hidden;
  border-radius: 14px;
}
.sample-body {
  padding: 20px 6%;
  color: #fff;
  overflow-wrap: anywhere;
  text-align: center;
  container-type: inline-size;
}
.sample-body p {
  color: #dfdeef;
  margin-block-start: 8px;
  white-space: pre-line;
}
.sample.phone {
  max-width: 390px;
}
.designer .studio .sample.picking {
  max-height: min(58dvh, 640px);
  overflow-y: auto;
}
.designer .narrow {
  display: flex;
  align-items: center;
  gap: 8px;
}
@media (max-width: 490px) {
  .controls {
    grid-template-columns: minmax(0, 1fr);
  }
  .designer .btn {
    padding-inline: 12px;
  }
}
</style>
