<script setup lang="ts">
import { tr } from '../../i18n';

import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUnmounted,
  onUpdated,
  ref,
  useAttrs,
  watchEffect,
} from 'vue';
import {
  loadGlisseRuntime,
  mappedGlisseTheme,
  observeGlisseTheme,
  safeGlisseAttributes,
  type GlisseSurfaceController,
  type GlisseSurfaceState,
} from './glisseTypes';

defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    kind?: 'glass' | 'modal' | 'sheet' | 'dialog';
    open?: boolean;
    title?: string;
    description?: string;
    label?: string;
    size?: 'sm' | 'md' | 'lg';
    variant?: 'regular' | 'clear';
    tint?: string;
    closeButton?: boolean;
    dismissible?: boolean;
    interactive?: boolean;
  }>(),
  {
    kind: 'glass',
    open: false,
    size: 'lg',
    variant: 'regular',
    closeButton: true,
    dismissible: true,
    interactive: false,
  },
);
const emit = defineEmits<{
  'update:open': [value: boolean];
  ready: [];
  loadfailure: [error: unknown];
}>();
const attrs = useAttrs();
const host = ref<HTMLElement>();
const nativeHost = ref<HTMLElement>();
const nativeDialog = ref<HTMLDialogElement>();
const target = ref<HTMLElement | null>(null);
const ready = ref(false);
const failed = ref(false);
const scopedTheme = ref(mappedGlisseTheme());
const destination = computed(() => target.value ?? nativeHost.value ?? 'body');
let controller: GlisseSurfaceController | undefined;
let alive = true;
let stopTheme: (() => void) | undefined;
function state(): GlisseSurfaceState {
  return { ...props, theme: scopedTheme.value, attrs: safeGlisseAttributes(attrs) };
}
function close() {
  if (props.dismissible) emit('update:open', false);
}
function closeButton() {
  emit('update:open', false);
}
function syncNativeDialog() {
  const dialog = nativeDialog.value;
  if (!dialog) return;
  if (!ready.value && props.open) {
    if (!dialog.open) {
      try {
        typeof dialog.showModal === 'function'
          ? dialog.showModal()
          : dialog.setAttribute('open', '');
      } catch {
        dialog.setAttribute('open', '');
      }
    }
  } else if (dialog.open) {
    try {
      typeof dialog.close === 'function' ? dialog.close() : dialog.removeAttribute('open');
    } catch {
      dialog.removeAttribute('open');
    }
  }
}
function failure(error: unknown) {
  if (!alive) return;
  ready.value = false;
  failed.value = true;
  target.value = null;
  emit('loadfailure', error);
  const previous = controller;
  controller = undefined;
  // Move Vue's slot out of the React subtree before it is destroyed.
  void nextTick(() => {
    previous?.destroy();
    syncNativeDialog();
  });
}
watchEffect(() => {
  const current = state();
  controller?.update(current);
});
watchEffect(syncNativeDialog, { flush: 'post' });
onUpdated(() => controller?.update(state()));
onMounted(async () => {
  stopTheme = observeGlisseTheme((theme) => {
    scopedTheme.value = theme;
  });
  try {
    const runtime = await loadGlisseRuntime();
    if (!alive || !host.value) return;
    if (nativeDialog.value?.open) {
      try {
        nativeDialog.value.close();
      } catch {
        nativeDialog.value.removeAttribute('open');
      }
    }
    controller = runtime.createSurface(host.value, state(), {
      open: (open) => {
        if (alive) emit('update:open', open);
      },
      target: (element) => {
        if (alive) target.value = element;
      },
      ready: () => {
        if (alive && !failed.value) {
          ready.value = true;
          emit('ready');
        }
      },
      failure,
    });
  } catch (error) {
    failure(error);
  }
});
onBeforeUnmount(() => {
  alive = false;
  stopTheme?.();
});
// Vue has now unmounted the Teleport's children; React may safely remove its
// empty mount target and clean up Glisse's springs, observers and listeners.
onUnmounted(() => {
  controller?.destroy();
  controller = undefined;
});
</script>

<template>
  <div
    class="glisse-surface-host"
    :class="attrs.class"
    :style="attrs.style as any"
    :data-theme="scopedTheme"
    :data-glisse-refraction="tint || kind !== 'glass' ? 'off' : undefined"
    :data-glisse-state="ready ? 'ready' : failed ? 'fallback' : 'loading'"
  >
    <div ref="host" class="glisse-surface-root" />
    <div v-if="kind === 'glass'" v-show="!ready" ref="nativeHost" class="glisse-surface-fallback" />
    <dialog
      v-else
      v-show="!ready"
      ref="nativeDialog"
      class="glisse-surface-fallback"
      :aria-label="label ?? title ?? tr('对话框')"
      @cancel.prevent="close"
      @click.self="close"
    >
      <header>
        <h2 v-if="title">{{ title }}</h2>
        <button
          v-if="props.closeButton"
          type="button"
          :aria-label="tr('关闭')"
          @click="closeButton"
        >
          {{ tr('关闭') }}
        </button>
      </header>
      <p v-if="description">{{ description }}</p>
      <div ref="nativeHost" />
    </dialog>
    <Teleport :to="destination" :disabled="!target && !nativeHost"><slot /></Teleport>
  </div>
</template>
