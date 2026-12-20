<script setup lang="ts">
// SPDX-License-Identifier: AGPL-3.0-only
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { timecode } from '../analysis';
import Icon from './EditorIcon.vue';
import type { SkinId } from './noteSkins';
import StampIcon from './StampIcon.vue';
import type { EditorChart, EventTool, Tool, Note } from './model';
import { divisions } from './preferences';
import { palette, type Stamp } from './sekai';
import './sekai.css';

type Layout = 'auto' | 'mmw' | 'sekai';
const props = defineProps<{
  title: string;
  skin: SkinId;
  dirty: boolean;
  chart: EditorChart;
  tick: number;
  meter: { length: number; beatLength: number; measure: number };
  duration: number;
  playing: boolean;
  range: number;
  time: number;
  tool: Tool;
  stamp?: Stamp;
  undo: boolean;
  redo: boolean;
  selection: number;
  items: Record<string, [string, () => void, string?][]>;
  layout: Layout;
  draft: string;
  clips: Note[][];
}>();
const emit = defineEmits<{
  back: [];
  history: [redo?: boolean];
  select: [tool: Tool, stamp?: Stamp];
  seek: [tick: number];
  play: [];
  save: [];
  preview: [];
  inspect: [];
  check: [];
  nudge: [delta: number];
  reverse: [];
  copy: [];
  paste: [index?: number, flipped?: boolean];
  remove: [];
  mirror: [];
  deselect: [];
  event: [tool: EventTool];
  timing: [];
  layout: [value: Layout];
  nextIssue: [];
}>();
const snap = defineModel<number>('snap', { required: true });
const zoom = defineModel<number>('zoom', { required: true });
const width = defineModel<number>('width', { required: true });
const locked = defineModel<boolean>('locked', { required: true });
const speed = defineModel<string>('speed', { required: true });
const metro = defineModel<boolean>('metro', { required: true });
const effects = defineModel<boolean>('effects', { required: true });
const simpleEffects = defineModel<boolean>('simpleEffects', { required: true });
const auditionEdits = defineModel<boolean>('auditionEdits', { required: true });
const effectsVolume = defineModel<number>('effectsVolume', { required: true });
const musicVolume = defineModel<number>('musicVolume', { required: true });

const portraitQuery = window.matchMedia('(max-aspect-ratio: 11/10)');
const portrait = ref(portraitQuery.matches);
const rotate = () => {
  portrait.value = portraitQuery.matches;
};
onMounted(() => portraitQuery.addEventListener('change', rotate));
onBeforeUnmount(() => portraitQuery.removeEventListener('change', rotate));

const bpm = computed(() => {
  const changes = props.chart.bpms;
  let l = 0,
    r = changes.length;
  while (l < r) {
    const mid = (l + r) >>> 1;
    if (changes[mid].tick <= props.tick) l = mid + 1;
    else r = mid;
  }
  return Number((changes[Math.max(l - 1, 0)]?.bpm ?? 120).toFixed(2));
});
const time = computed(() => timecode(Math.max(0, props.time), true));
const signature = computed(
  () => `${props.meter.length / props.meter.beatLength}/${1920 / props.meter.beatLength}`,
);
const playLabel = computed(() =>
  props.playing ? '暂停' : props.duration ? '播放' : '选择试听音频',
);
const events = { bpm: 'BPM', meter: '拍号', speed: '流速', volume: '音量' };

const panel = ref<HTMLDialogElement>();
const group = ref('文件');
const sheet = ref<'菜单' | '吸附' | '事件' | '选区与剪贴板' | '播放与打击' | '定位与缩放'>('菜单');
const previousTool = ref<Stamp>(palette[0]);
const tray = ref<HTMLElement>();
const hasMore = ref(true);
function measureKeys() {
  const el = tray.value;
  if (el)
    hasMore.value = portrait.value
      ? el.scrollLeft + el.clientWidth < el.scrollWidth - 2
      : el.scrollTop + el.clientHeight < el.scrollHeight - 2;
}
let observer: ResizeObserver;
onMounted(() => {
  observer = new ResizeObserver(measureKeys);
  if (tray.value) observer.observe(tray.value);
});
onBeforeUnmount(() => observer.disconnect());

function open(name: typeof sheet.value) {
  sheet.value = name;
  group.value = '文件';
  void nextTick(() => {
    if (!panel.value) return;
    if (!panel.value.open) panel.value.showModal();
    panel.value.scrollTop = 0;
  });
}
function close() {
  panel.value?.close();
}
function pick(key: Stamp) {
  previousTool.value = key;
  emit('select', key.tool, key);
}
function mode(tool: 'select' | 'erase') {
  if (!locked.value && props.tool === tool) pick(previousTool.value);
  else emit('select', tool);
}
watch(
  () => [props.stamp, portrait.value],
  () => {
    tray.value
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  },
  { flush: 'post' },
);
</script>

<template>
  <div class="sk-ui">
    <div class="sk-left">
      <div class="sk-head">
        <button class="sk-white sk-back" aria-label="返回制谱工具" @click="emit('back')">
          <Icon name="back" />
        </button>
        <button class="sk-title" aria-label="谱面属性" :title="title" @click="emit('inspect')">
          <span>{{ title }}</span
          ><i v-if="dirty" aria-label="尚未保存"></i>
          <small v-if="portrait">BPM {{ bpm }} · {{ signature }}</small>
        </button>
        <template v-if="portrait">
          <button class="sk-white" aria-label="撤销" :disabled="!undo" @click="emit('history')">
            <Icon name="undo" />
          </button>
          <button
            class="sk-white"
            aria-label="重做"
            :disabled="!redo"
            @click="emit('history', true)"
          >
            <Icon name="redo" />
          </button>
          <button class="sk-mint sk-save" aria-label="保存工程" @click="emit('save')">保存</button>
          <button class="sk-white" aria-label="制谱菜单" @click="open('菜单')">
            <Icon name="menu" />
          </button>
        </template>
      </div>
      <div class="sk-tray" :class="{ 'sk-more': hasMore }">
        <div class="sk-keys" ref="tray" role="group" aria-label="音符工具" @scroll="measureKeys">
          <button
            v-for="key in palette"
            :key="key.id"
            :title="key.label"
            :aria-label="key.label + '工具'"
            :data-stamp="key.id"
            :aria-pressed="!locked && stamp?.id === key.id"
            @click="pick(key)"
          >
            <StampIcon :stamp="key" :skin />
          </button>
        </div>
        <div class="sk-mode">
          <button
            :aria-pressed="!locked && tool === 'select'"
            aria-label="选择工具"
            title="选择、移动与框选"
            @click="mode('select')"
          >
            <Icon name="select" />
          </button>
          <button
            :aria-pressed="!locked && tool === 'erase'"
            aria-label="橡皮工具"
            title="橡皮"
            @click="mode('erase')"
          >
            <Icon name="erase" />
          </button>
          <button
            v-if="!portrait"
            aria-label="锁定画布"
            :aria-pressed="locked"
            @click="locked = !locked"
          >
            <Icon name="lock" />
          </button>
        </div>
        <div class="sk-hist">
          <template v-if="!portrait">
            <button aria-label="撤销" :disabled="!undo" @click="emit('history')">
              <Icon name="undo" />
            </button>
            <button aria-label="重做" :disabled="!redo" @click="emit('history', true)">
              <Icon name="redo" />
            </button>
          </template>
          <button v-else class="sk-white" aria-label="事件" @click="open('事件')">
            <Icon name="list" />
          </button>
          <button
            aria-label="选区与剪贴板"
            title="选区与剪贴板"
            class="sk-clip"
            :class="{ 'sk-white': portrait }"
            @click="open('选区与剪贴板')"
          >
            <Icon name="paste" /><small v-if="selection && tool === 'select'">{{
              selection
            }}</small>
          </button>
        </div>
      </div>
    </div>
    <div class="sk-rail">
      <button v-if="!portrait" aria-label="前进一格" @click="emit('nudge', 1)">
        <Icon name="tickUp" />
      </button>
      <input
        type="range"
        aria-label="时间轴定位"
        min="0"
        :max="Math.max(range, tick)"
        :value="tick"
        :aria-valuetext="time"
        step="1"
        @input="emit('seek', ($event.target as HTMLInputElement).valueAsNumber)"
      />
      <button v-if="!portrait" aria-label="后退一格" @click="emit('nudge', -1)">
        <Icon name="tickDown" />
      </button>
    </div>
    <div class="sk-map">
      <button v-if="locked" class="sk-badge" aria-label="解除画布锁定" @click="locked = false">
        <Icon name="lock" />已锁定
      </button>
      <button
        v-else-if="tool in events"
        class="sk-badge"
        aria-label="退出事件模式"
        @click="pick(previousTool)"
      >
        <Icon name="close" />{{ events[tool as EventTool] }}
      </button>
      <div v-else-if="selection && tool !== 'erase' && !playing" class="sk-selection">
        <button aria-label="选中音符属性" @click="emit('inspect')">
          <Icon name="sliders" />{{ selection }}
        </button>
        <button aria-label="镜像" @click="emit('mirror')"><Icon name="mirror" /></button>
        <button aria-label="复制" @click="emit('copy')"><Icon name="copy" /></button>
        <button aria-label="删除" @click="emit('remove')"><Icon name="delete" /></button>
        <button aria-label="取消选择" @click="emit('deselect')"><Icon name="close" /></button>
      </div>
    </div>

    <div class="sk-right">
      <div class="sk-quick">
        <button
          class="sk-snap"
          :class="{ 'sk-white': portrait }"
          aria-label="吸附"
          @click="open('吸附')"
        >
          1/{{ snap }}<Icon name="down" />
        </button>
        <template v-if="!portrait">
          <button
            aria-label="定位下一处问题"
            title="检查并定位下一处问题"
            @click="emit('nextIssue')"
          >
            <Icon name="check" />
          </button>
          <button aria-label="制谱菜单" @click="open('菜单')"><Icon name="menu" /></button>
        </template>
      </div>
      <div class="sk-file">
        <button class="sk-white" aria-label="谱面预览" @click="emit('preview')">
          <Icon v-if="!portrait" name="play" />预览
        </button>
        <button v-if="!portrait" class="sk-mint" aria-label="保存工程" @click="emit('save')">
          <Icon name="save" />保存
        </button>
      </div>
      <button
        class="sk-mint sk-play"
        :aria-label="playLabel"
        :title="playLabel"
        @click="emit('play')"
      >
        <Icon :name="playing ? 'pause' : 'play'" />
      </button>
      <div class="sk-readout">
        <button
          class="sk-time"
          aria-label="播放与打击"
          title="播放与打击"
          @click="open('播放与打击')"
        >
          {{ time }}
        </button>
        <button v-if="!portrait" class="sk-bpm" aria-label="当前节奏与事件" @click="open('事件')">
          <span>BPM {{ bpm }}</span
          ><span>{{ signature }}</span>
        </button>
      </div>
      <div v-if="!portrait" class="sk-zoom">
        <button aria-label="缩小" :disabled="zoom <= 50" @click="zoom = Math.max(50, zoom - 25)">
          <Icon name="minus" />
        </button>
        <button title="定位与缩放" aria-label="定位与缩放" @click="open('定位与缩放')">
          {{ zoom }}%
        </button>
        <button aria-label="放大" :disabled="zoom >= 500" @click="zoom = Math.min(500, zoom + 25)">
          <Icon name="plus" />
        </button>
      </div>
      <div class="sk-width">
        <button aria-label="减小音符宽度" :disabled="width <= 1" @click="width--">
          <Icon name="minus" />
        </button>
        <button aria-label="音符宽度与定位" @click="open('定位与缩放')">
          <span v-if="!portrait">宽度 </span>{{ width }}
        </button>
        <button aria-label="增加音符宽度" :disabled="width >= 12" @click="width++">
          <Icon name="plus" />
        </button>
      </div>
      <button v-if="!portrait" class="sk-white sk-events" @click="open('事件')">事件</button>
    </div>
    <dialog ref="panel" class="sk-sheet" :aria-label="sheet" @keydown.stop @click.self="close">
      <section>
        <div class="sk-sheet-label">
          <b>{{ sheet }}</b
          ><button aria-label="关闭" @click="close"><Icon name="close" /></button>
        </div>
        <div v-if="sheet === '吸附'" class="sk-choices">
          <button
            v-for="n in divisions"
            :key="n"
            :aria-pressed="snap === n"
            @click="
              snap = n;
              close();
            "
          >
            1/{{ n }}
          </button>
        </div>

        <template v-else-if="sheet === '事件'">
          <p>在播放线编辑 · 第 {{ meter.measure + 1 }} 小节</p>
          <div class="sk-actions">
            <button
              v-for="(label, id) in events"
              :key="id"
              @click="
                close();
                emit('event', id);
              "
            >
              <Icon :name="id" />{{ label }}
            </button>
          </div>
          <p>选择工具后，点按轨道放置</p>
          <div class="sk-actions">
            <button
              v-for="(label, id) in events"
              :key="id"
              :aria-pressed="tool === id"
              @click="
                close();
                emit('select', id);
              "
            >
              <Icon :name="id" />{{ label }}工具
            </button>
          </div>
          <button
            class="sk-long"
            @click="
              close();
              emit('timing');
            "
          >
            <Icon name="timing" />自动踩音
          </button>
        </template>

        <template v-else-if="sheet === '选区与剪贴板'">
          <p>已选 {{ selection }} 个音符 · 粘贴位置 {{ time }}</p>
          <div class="sk-actions">
            <button
              :disabled="!selection"
              @click="
                close();
                emit('copy');
              "
            >
              <Icon name="copy" />复制
            </button>
            <button
              :disabled="!clips.length"
              @click="
                close();
                emit('paste');
              "
            >
              <Icon name="paste" />粘贴
            </button>
            <button
              :disabled="!selection"
              @click="
                close();
                emit('mirror');
              "
            >
              <Icon name="mirror" />左右镜像
            </button>
            <button
              :disabled="!selection"
              @click="
                close();
                emit('reverse');
              "
            >
              <Icon name="reverse" />上下翻转
            </button>
            <button
              :disabled="!selection"
              @click="
                close();
                emit('inspect');
              "
            >
              <Icon name="sliders" />更改属性
            </button>
            <button
              :disabled="!selection"
              @click="
                close();
                emit('remove');
              "
            >
              <Icon name="delete" />删除
            </button>
          </div>
          <div class="sk-actions">
            <button
              v-for="[label, act] in items.编辑.filter(([name]) =>
                ['剪切', '镜像粘贴', '全选', '量化…', '连接两条长按'].includes(name),
              )"
              :key="label"
              @click="
                close();
                act();
              "
            >
              {{ label }}
            </button>
          </div>
          <template v-if="clips.length">
            <p>最近复制 · 仅当前工程</p>
            <div v-for="(batch, i) in clips" :key="i" class="sk-clip-row">
              <button
                :aria-label="'粘贴第 ' + (i + 1) + ' 组'"
                @click="
                  close();
                  emit('paste', i);
                "
              >
                <Icon name="paste" />{{ batch.length }} 个音符 · Tick {{ batch[0].tick }}
              </button>
              <button
                :aria-label="'镜像粘贴第 ' + (i + 1) + ' 组'"
                @click="
                  close();
                  emit('paste', i, true);
                "
              >
                <Icon name="mirror" />
              </button>
            </div>
          </template>
        </template>
        <template v-else-if="sheet === '播放与打击'">
          <div class="sk-mixer">
            <label>
              音乐
              <input
                v-model.number="musicVolume"
                type="range"
                min="0"
                max="100"
                :style="{ '--fill': musicVolume + '%' }"
              />
              <output>{{ musicVolume }}%</output>
            </label>
            <label>
              音效
              <input
                v-model.number="effectsVolume"
                type="range"
                min="0"
                max="100"
                :style="{ '--fill': effectsVolume + '%' }"
              />
              <output>{{ effectsVolume }}%</output>
            </label>
            <label class="sk-rate">
              播放速度
              <select v-model="speed">
                <option
                  v-for="n in ['0.25', '0.5', '0.75', '1', '1.25', '1.5']"
                  :key="n"
                  :value="n"
                >
                  {{ n }}×
                </option>
              </select>
              <Icon name="down" />
            </label>
            <label>落键试听<input v-model="auditionEdits" type="checkbox" /></label>
            <label>打击特效<input v-model="effects" type="checkbox" /></label>
            <label
              >简化特效<input v-model="simpleEffects" type="checkbox" :disabled="!effects"
            /></label>
            <label>节拍器<input v-model="metro" type="checkbox" /></label>
          </div>
          <div class="sk-actions">
            <button
              @click="
                close();
                emit('seek', 0);
              "
            >
              <Icon name="home" />回到开头
            </button>
            <button
              class="sk-mint"
              @click="
                close();
                emit('play');
              "
            >
              <Icon :name="playing ? 'pause' : 'play'" />{{ playLabel }}
            </button>
          </div>
        </template>
        <template v-else-if="sheet === '定位与缩放'">
          <label>
            缩放
            <input
              v-model.number="zoom"
              type="range"
              min="50"
              max="500"
              :style="{ '--fill': (zoom - 50) / 4.5 + '%' }"
            />
            <output>{{ zoom }}%</output>
          </label>
          <label>
            宽度
            <input
              v-model.number="width"
              type="range"
              min="1"
              max="12"
              :style="{ '--fill': ((width - 1) * 100) / 11 + '%' }"
            />
            <output>{{ width }}</output>
          </label>
          <p>第 {{ meter.measure + 1 }} 小节 · {{ time }}</p>
          <div class="sk-actions">
            <button @click="emit('nudge', -1)"><Icon name="tickDown" />后退一格</button>
            <button @click="emit('nudge', 1)"><Icon name="tickUp" />前进一格</button>
            <button @click="emit('seek', 0)"><Icon name="home" />回到开头</button>
            <button @click="zoom = 100">重置缩放</button>
          </div>
          <button
            class="sk-long"
            @click="
              close();
              emit('nextIssue');
            "
          >
            <Icon name="check" />定位下一处问题
          </button>
          <button class="sk-long sk-mint" @click="close">完成</button>
        </template>

        <template v-else>
          <p class="sk-meta">
            {{ title }} · {{ chart.notes.length }} 个音符<span v-if="draft"> · {{ draft }}</span>
          </p>
          <div class="sk-actions sk-tools">
            <button
              @click="
                close();
                emit('inspect');
              "
            >
              <Icon name="sliders" />谱面属性
            </button>
            <button @click="open('播放与打击')"><Icon name="volume" />播放与打击</button>
            <button
              @click="
                close();
                emit('timing');
              "
            >
              <Icon name="timing" />自动踩音
            </button>
            <button
              @click="
                close();
                emit('check');
              "
            >
              <Icon name="check" />检查谱面
            </button>
            <button @click="open('定位与缩放')"><Icon name="snap" />定位与缩放</button>
            <button
              :aria-pressed="locked"
              @click="
                locked = !locked;
                close();
              "
            >
              <Icon name="lock" />{{ locked ? '解锁' : '锁定' }}画布
            </button>
          </div>
          <p>编辑器布局</p>
          <div class="sk-layout">
            <button
              :aria-pressed="layout === 'mmw'"
              @click="
                close();
                emit('layout', 'mmw');
              "
            >
              MikuMikuWorld
            </button>
            <button
              :aria-pressed="layout === 'sekai'"
              @click="
                close();
                emit('layout', 'sekai');
              "
            >
              OpenSekai
            </button>
            <button
              :aria-pressed="layout === 'auto'"
              @click="
                close();
                emit('layout', 'auto');
              "
            >
              自动
            </button>
          </div>
          <div class="sk-groups" role="group" aria-label="菜单分类">
            <button
              v-for="key in Object.keys(items)"
              :key="key"
              :aria-pressed="group === key"
              @click="group = key"
            >
              {{ key }}
            </button>
          </div>
          <div class="sk-actions">
            <button
              v-for="[label, action] in items[group]"
              :key="label"
              @click="
                close();
                action();
              "
            >
              {{ label }}
            </button>
          </div>
        </template>
      </section>
    </dialog>
  </div>
</template>
