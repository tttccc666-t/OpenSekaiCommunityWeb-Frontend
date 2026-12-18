<script lang="ts">
import { defineComponent, h, normalizeClass, type PropType } from 'vue';
import { surfaceStyle } from '../lib/preferences';
import GlisseControl from '../features/glass/GlisseControl.vue';
import { contentText, flatContent, splitIcon } from './uiContent';

export default defineComponent({
  name: 'UiButton',
  inheritAttrs: false,
  props: {
    type: String as PropType<'button' | 'submit' | 'reset'>,
    disabled: Boolean,
    loading: Boolean,
    destructive: Boolean,
    variant: String as PropType<'glass' | 'filled'>,
    icon: String,
    label: String,
    size: { type: String as PropType<'sm' | 'md' | 'lg'>, default: 'lg' },
    layoutClass: String,
  },
  emits: { click: (_event: MouseEvent) => true },
  setup(props, { attrs, slots, emit, expose }) {
    let current: { focus?: (options?: FocusOptions) => void } | null = null;
    expose({ focus: (options?: FocusOptions) => current?.focus?.(options) });
    return () => {
      const nodes = slots.default?.() ?? [];
      const classes = normalizeClass(attrs.class).split(/\s+/);
      const destructive = props.destructive || classes.includes('btn-error');
      const filled =
        props.variant ??
        (classes.includes('btn-primary') ||
        classes.includes('btn-active') ||
        classes.includes('active') ||
        classes.includes('selected')
          ? 'filled'
          : 'glass');
      const click = (event: MouseEvent) => {
        if (!props.disabled && !props.loading) emit('click', event);
      };
      if (surfaceStyle.value !== 'glass')
        return h(
          'button',
          {
            ...attrs,
            type: props.type,
            disabled: props.disabled || props.loading,
            'aria-busy': props.loading || undefined,
            onClick: click,
            ref: (value: unknown) => {
              current = value as HTMLButtonElement | null;
            },
          },
          nodes,
        );
      const { icon, content } = splitIcon(flatContent(nodes));
      const { class: _class, style: _style, ...safe } = attrs;
      const visible = contentText(content);
      return h(
        GlisseControl,
        {
          ...safe,
          kind: 'button',
          type: props.type ?? 'submit',
          disabled: props.disabled,
          loading: props.loading,
          destructive,
          variant: filled,
          size: props.size,
          icon: props.icon ?? icon,
          iconOnly: !content.length,
          label: String(attrs['aria-label'] ?? props.label ?? (visible || attrs.title || '')),
          class: ['ui-action', props.layoutClass],
          onClick: click,
          ref: (value: unknown) => {
            current = value as typeof current;
          },
        },
        content.length ? { default: () => content } : undefined,
      );
    };
  },
});
</script>
