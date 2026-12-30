<script setup lang="ts" generic="T extends string | number | boolean">
import { tr } from '../../i18n';

import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUnmounted,
  onUpdated,
  ref,
  useAttrs,
  useId,
  useSlots,
  watchEffect,
} from 'vue';
import AppIcon from '../../components/AppIcon.vue';
import {
  coerceGlisseValue,
  loadGlisseRuntime,
  mappedGlisseTheme,
  observeGlisseTheme,
  safeGlisseAttributes,
  type GlisseControlController,
  type GlisseControlState,
  type GlisseItem,
  type GlisseKind,
  type GlisseValue,
} from './glisseTypes';

defineOptions({ inheritAttrs: false });
const props = withDefaults(
  defineProps<{
    kind: GlisseKind;
    modelValue?: T;
    items?: GlisseItem[];
    label: string;
    id?: string;
    icon?: string;
    iconOnly?: boolean;
    variant?: 'glass' | 'filled';
    size?: 'sm' | 'md' | 'lg';
    disabled?: boolean;
    loading?: boolean;
    destructive?: boolean;
    type?: string;
    min?: number;
    max?: number;
    step?: number | 'any';
    maxLength?: number;
    placeholder?: string;
    name?: string;
    required?: boolean;
    readonly?: boolean;
    clearable?: boolean;
  }>(),
  {
    items: () => [],
    iconOnly: false,
    variant: 'glass',
    size: 'lg',
    disabled: false,
    loading: false,
    destructive: false,
  },
);
const emit = defineEmits<{
  'update:modelValue': [value: T];
  activate: [event: MouseEvent];
  click: [event: MouseEvent];
  keydown: [event: KeyboardEvent];
  submit: [event: KeyboardEvent];
  focus: [event: FocusEvent];
  blur: [event: FocusEvent];
  input: [event: Event];
  change: [event: Event];
  ready: [];
  loadfailure: [error: unknown];
}>();
const attrs = useAttrs();
const slots = useSlots();
const contentTarget = ref<HTMLElement | null>(null);
const generatedId = `glisse-${useId()}`;
const host = ref<HTMLElement>();
const fallback = ref<HTMLElement>();
const ready = ref(false);
const failed = ref(false);
const scopedTheme = ref(mappedGlisseTheme());
let controller: GlisseControlController | undefined;
let alive = true;
let stopTheme: (() => void) | undefined;
function state(): GlisseControlState {
  return {
    ...props,
    id: props.id ?? generatedId,
    items: props.items.map((item) => ({ ...item })),
    theme: scopedTheme.value,
    attrs: safeGlisseAttributes(attrs),
    slotContent: props.kind === 'button' && Boolean(slots.default),
  };
}
function update(value: GlisseValue) {
  if (alive && !props.disabled && !props.loading)
    emit('update:modelValue', coerceGlisseValue(value, props.modelValue) as T);
}
function activate(event: MouseEvent) {
  if (!props.disabled && !props.loading) {
    emit('activate', event);
    emit('click', event);
  }
}
function keydown(event: KeyboardEvent) {
  emit('keydown', event);
  if (
    (props.kind === 'search' || props.kind === 'input') &&
    event.key === 'Enter' &&
    !event.isComposing &&
    !props.disabled &&
    !props.loading
  )
    emit('submit', event);
}
function input(event: Event) {
  update((event.target as HTMLInputElement).value);
  emit('input', event);
}
function change(event: Event) {
  update((event.target as HTMLSelectElement).value);
  emit('change', event);
}
function reportFailure(error: unknown) {
  if (!alive) return;
  ready.value = false;
  failed.value = true;
  contentTarget.value = null;
  emit('loadfailure', error);
  // Vue replaces any fallback first; then it is safe to discard the failed root.
  const previous = controller;
  controller = undefined;
  void nextTick(() => previous?.destroy());
}
function becameReady() {
  if (!alive || failed.value) return;
  const focused =
    typeof document !== 'undefined' && fallback.value?.contains(document.activeElement)
      ? (document.activeElement as HTMLInputElement)
      : null;
  const selection =
    focused && typeof focused.selectionStart === 'number'
      ? ([focused.selectionStart, focused.selectionEnd] as const)
      : null;
  ready.value = true;
  emit('ready');
  if (focused)
    void nextTick(() => {
      if (!alive) return;
      controller?.focus();
      const element = controller?.element();
      if (selection && element instanceof HTMLInputElement && element.type !== 'number') {
        try {
          element.setSelectionRange(selection[0], selection[1]);
        } catch {
          /* Unsupported input types keep focus. */
        }
      }
    });
}
watchEffect(() => {
  const current = state();
  controller?.update(current);
});
onUpdated(() => controller?.update(state()));
onMounted(async () => {
  stopTheme = observeGlisseTheme((theme) => {
    scopedTheme.value = theme;
  });
  try {
    const runtime = await loadGlisseRuntime();
    if (!alive || !host.value) return;
    controller = runtime.createControl(host.value, state(), {
      value: update,
      activate,
      keydown: (event) => emit('keydown', event),
      submit: (event) => emit('submit', event),
      focus: (event) => emit('focus', event),
      blur: (event) => emit('blur', event),
      input: (event) => emit('input', event),
      change: (event) => emit('change', event),
      ready: becameReady,
      failure: reportFailure,
      content: (element) => {
        if (alive) contentTarget.value = element;
      },
    });
  } catch (error) {
    reportFailure(error);
  }
});
onBeforeUnmount(() => {
  alive = false;
  stopTheme?.();
});
onUnmounted(() => {
  controller?.destroy();
  controller = undefined;
});
defineExpose({
  focus: (options?: FocusOptions) => {
    if (ready.value) controller?.focus(options);
    else fallback.value?.querySelector<HTMLElement>('button,input,select')?.focus(options);
  },
});
</script>

<template>
  <span
    class="glisse-control-host"
    :class="attrs.class"
    :style="attrs.style as any"
    :data-theme="scopedTheme"
    :data-glisse-kind="kind"
    :data-glisse-state="ready ? 'ready' : failed ? 'fallback' : 'loading'"
  >
    <span ref="host" class="glisse-control-root" />
    <span v-if="!ready" ref="fallback" class="glisse-control-fallback">
      <slot
        name="fallback"
        :model-value="modelValue"
        :update="update"
        :activate="activate"
        :keydown="keydown"
      >
        <button
          v-if="kind === 'button'"
          v-bind="safeGlisseAttributes(attrs)"
          :id="id ?? generatedId"
          :type="type === 'submit' || type === 'reset' ? type : 'button'"
          :disabled="disabled || loading"
          :aria-label="label"
          :aria-busy="loading || undefined"
          @click="activate"
          @keydown="keydown"
        >
          <AppIcon v-if="icon" :name="icon" /><span v-if="!iconOnly"
            ><slot>{{ label }}</slot></span
          ><span v-if="loading" role="status">{{ tr('处理中…') }}</span>
        </button>
        <input
          v-else-if="kind === 'checkbox'"
          v-bind="safeGlisseAttributes(attrs)"
          :id="id ?? generatedId"
          type="checkbox"
          :disabled="disabled || loading"
          :checked="Boolean(modelValue)"
          :aria-label="label"
          :name="name"
          :required="required"
          @change="update(($event.target as HTMLInputElement).checked)"
        />
        <progress
          v-else-if="kind === 'progress'"
          :id="id ?? generatedId"
          :value="typeof modelValue === 'number' ? modelValue : undefined"
          :max="max || 1"
          :aria-label="label"
        />
        <button
          v-else-if="kind === 'switch'"
          v-bind="safeGlisseAttributes(attrs)"
          :id="id ?? generatedId"
          type="button"
          role="switch"
          :disabled="disabled || loading"
          :aria-label="label"
          :aria-checked="Boolean(modelValue)"
          @click="
            update(!modelValue);
            activate($event);
          "
          @keydown="keydown"
        >
          {{ modelValue ? tr('开启') : tr('关闭') }}
        </button>
        <select
          v-else-if="kind === 'select'"
          v-bind="safeGlisseAttributes(attrs)"
          :id="id ?? generatedId"
          :aria-label="label"
          :value="modelValue"
          :disabled="disabled || loading"
          :name="name"
          :required="required"
          @change="change"
          @keydown="keydown"
        >
          <option
            v-for="item in items"
            :key="item.value"
            :value="item.value"
            :disabled="item.disabled"
          >
            {{ item.label }}
          </option>
        </select>
        <div
          v-else-if="kind === 'segmented'"
          v-bind="safeGlisseAttributes(attrs)"
          :id="id ?? generatedId"
          role="group"
          :aria-label="label"
        >
          <button
            v-for="item in items"
            :key="item.value"
            type="button"
            :aria-pressed="String(item.value) === String(modelValue)"
            :disabled="disabled || loading || item.disabled"
            @click="
              update(item.value);
              activate($event);
            "
            @keydown="keydown"
          >
            {{ item.label }}
          </button>
        </div>
        <input
          v-else
          v-bind="safeGlisseAttributes(attrs)"
          :id="id ?? generatedId"
          :aria-label="label"
          :type="kind === 'slider' ? 'range' : kind === 'search' ? 'search' : (type ?? 'text')"
          :value="modelValue"
          :disabled="disabled || loading"
          :min="min"
          :max="max"
          :step="step"
          :maxlength="maxLength"
          :placeholder="placeholder"
          :name="name"
          :required="required"
          :readonly="readonly"
          @input="input"
          @change="emit('change', $event)"
          @keydown="keydown"
          @focus="emit('focus', $event)"
          @blur="emit('blur', $event)"
        />
      </slot>
    </span>
    <Teleport v-if="contentTarget && kind === 'button'" :to="contentTarget"><slot /></Teleport>
  </span>
</template>
