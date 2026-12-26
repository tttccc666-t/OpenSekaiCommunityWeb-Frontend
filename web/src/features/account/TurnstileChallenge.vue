<script setup lang="ts">
import { tr } from '../../i18n';

import UiButton from '../../components/UiButton.vue';

import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import { loadTurnstile, type TurnstileApi } from './turnstile';
const props = withDefaults(
  defineProps<{ siteKey: string; disabled?: boolean; action?: 'auth' | 'upload' }>(),
  { action: 'auth' },
);
const emit = defineEmits<{ token: [token: string] }>();
const container = ref<HTMLElement>();
const loading = ref(false);
const error = ref('');
let api: TurnstileApi | undefined;
let widget: string | undefined;
let disposed = false;
let generation = 0;
let size: 'compact' | 'flexible' | undefined;
let observer: ResizeObserver | undefined;
let resizeFrame: number | undefined;
const containerSize = () =>
  container.value && container.value.getBoundingClientRect().width < 300 ? 'compact' : 'flexible';
function resized() {
  // ResizeObserver runs before paint: replacing the widget synchronously here
  // would resize the observed box inside its own delivery cycle. Coalesce all
  // notifications and decide from the latest width in the next frame instead.
  if (disposed || resizeFrame !== undefined) return;
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = undefined;
    if (!disposed && size && size !== containerSize()) void render();
  });
}
function remove() {
  if (widget !== undefined) {
    try {
      api?.remove(widget);
    } catch {
      /* Widget may already have been removed by the vendor. */
    }
    widget = undefined;
  }
  emit('token', '');
}
async function render() {
  const own = ++generation;
  remove();
  if (!container.value || disposed) return;
  loading.value = true;
  error.value = '';
  try {
    api = await loadTurnstile();
    if (disposed || own !== generation || !container.value) return;
    size = containerSize();
    widget = api.render(container.value, {
      sitekey: props.siteKey,
      action: props.action,
      theme: 'auto',
      size,
      'response-field': false,
      callback: (token: unknown) => {
        if (disposed || own !== generation) return;
        loading.value = false;
        error.value = '';
        emit('token', typeof token === 'string' && token.length <= 2048 ? token : '');
      },
      'error-callback': () => {
        if (disposed || own !== generation) return;
        loading.value = false;
        emit('token', '');
        error.value = tr('人机验证暂时不可用，请重新验证。');
      },
      'expired-callback': () => {
        if (disposed || own !== generation) return;
        emit('token', '');
        error.value = tr('验证已过期，请重新验证后继续。');
      },
      'timeout-callback': () => {
        if (disposed || own !== generation) return;
        loading.value = false;
        emit('token', '');
        error.value = tr('验证等待超时，请重新验证。');
      },
    });
    loading.value = false;
  } catch {
    if (disposed || own !== generation) return;
    loading.value = false;
    error.value = tr('人机验证未能加载，请检查网络后重试。');
  }
}
function reset() {
  emit('token', '');
  error.value = '';
  if (api && widget !== undefined) {
    try {
      api.reset(widget);
      return;
    } catch {
      /* Re-render if vendor state was lost. */
    }
  }
  void render();
}
defineExpose({ reset });
onMounted(() => {
  void render();
  if (typeof ResizeObserver === 'function' && container.value) {
    observer = new ResizeObserver(resized);
    observer.observe(container.value);
  } else window.addEventListener('resize', resized);
});
watch([() => props.siteKey, () => props.action], render);
onBeforeUnmount(() => {
  disposed = true;
  generation++;
  observer?.disconnect();
  if (resizeFrame !== undefined) cancelAnimationFrame(resizeFrame);
  resizeFrame = undefined;
  window.removeEventListener('resize', resized);
  remove();
});
</script>
<template>
  <div class="account-challenge" :aria-busy="loading">
    <div ref="container" />
    <p v-if="loading" class="account-muted" role="status">{{ tr('正在准备人机验证…') }}</p>
    <p v-if="error" class="account-error" role="alert">{{ error }}</p>
    <UiButton
      class="account-text-button"
      type="button"
      :disabled="disabled || loading"
      @click="reset"
    >
      <AppIcon name="shuffle" :size="16" />{{ tr('重新验证') }}
    </UiButton>
  </div>
</template>
