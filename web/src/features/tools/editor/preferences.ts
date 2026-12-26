// SPDX-License-Identifier: AGPL-3.0-only
import type { SkinId } from './noteSkins';
import { onBeforeUnmount, onMounted, reactive, toRefs, watch } from 'vue';

export const divisions = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192];
const key = 'ojsk.editor.options';
const defaults = {
  layout: 'auto' as 'auto' | 'sekai' | 'mmw',
  auditionEdits: true,
  snap: 16,
  width: 2,
  zoom: 100,
  previewWidth: 50,
  fall: 6,
  skin: 'custom01' as SkinId,
  simultaneous: true,
  effects: true,
  simpleEffects: false,
  rewindOnPause: false,
  mirrorPreview: false,
  laneOpacity: 100,
  laneCover: 0,
  showCombo: true,
  showPerfect: true,
  previewControls: true,
  showScore: true,
  showLife: true,
  holdAnimation: true,
  flickAnimation: true,
  brightness: 100,
  holdAlpha: 100,
  guideAlpha: 80,
  musicVolume: 80,
  effectsVolume: 35,
  hideWave: false,
  showHud: true,
  showCover: true,
};

// Only device-local preferences, never chart content or user/session data.
export function readOptions(raw: string | null) {
  const settings = { ...defaults };
  if (!raw) return settings;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw);
  } catch {
    return settings;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return settings;
  if (data.skin === 'custom01' || data.skin === 'custom02') settings.skin = data.skin;
  if (data.layout === 'sekai' || data.layout === 'mmw') settings.layout = data.layout;
  if (typeof data.snap === 'number' && divisions.includes(data.snap)) settings.snap = data.snap;
  for (const [field, min, max, step] of [
    ['width', 1, 12, 1],
    ['zoom', 50, 500, 1],
    ['previewWidth', 20, 80, 1],
    ['fall', 1, 12, 0.5],
    ['brightness', 0, 100, 1],
    ['holdAlpha', 0, 100, 1],
    ['guideAlpha', 0, 100, 1],
    ['laneOpacity', 0, 100, 1],
    ['laneCover', 0, 80, 1],
    ['musicVolume', 0, 100, 1],
    ['effectsVolume', 0, 100, 1],
  ] as const) {
    const value = data[field];
    if (typeof value === 'number' && value >= min && value <= max && Number.isInteger(value / step))
      settings[field] = value;
  }
  for (const field of [
    'hideWave',
    'showHud',
    'showCover',
    'simultaneous',
    'auditionEdits',
    'effects',
    'simpleEffects',
    'rewindOnPause',
    'showScore',
    'showLife',
    'holdAnimation',
    'flickAnimation',
    'mirrorPreview',
    'showCombo',
    'showPerfect',
    'previewControls',
  ] as const) {
    if (typeof data[field] === 'boolean') settings[field] = data[field];
  }
  return settings;
}

export function useEditorOptions() {
  let raw = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    /* storage disabled */
  }
  const settings = reactive(readOptions(raw));
  let timer: number | undefined;
  function flush() {
    if (timer === undefined) return;
    window.clearTimeout(timer);
    timer = undefined;
    try {
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {
      /* session-only */
    }
  }
  watch(
    settings,
    () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(flush, 250);
    },
    { flush: 'sync' },
  );
  onMounted(() => window.addEventListener('pagehide', flush));
  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', flush);
    flush();
  });
  return { ...toRefs(settings), restoreOptions: () => Object.assign(settings, defaults) };
}
