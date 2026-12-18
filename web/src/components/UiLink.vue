<script lang="ts">
import { defineComponent, h, normalizeClass, type PropType } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import { surfaceStyle } from '../lib/preferences';
import GlisseSurface from '../features/glass/GlisseSurface.vue';

export default defineComponent({
  name: 'UiLink',
  inheritAttrs: false,
  props: {
    to: [String, Object] as PropType<RouteLocationRaw>,
    href: String,
    variant: String as PropType<'glass' | 'filled'>,
    layoutClass: String,
  },
  setup(props, { attrs, slots }) {
    return () => {
      if (surfaceStyle.value !== 'glass')
        return props.to
          ? h(RouterLink, { ...attrs, to: props.to }, slots)
          : h('a', { ...attrs, href: props.href }, slots.default?.());
      const { class: legacyClass, style: legacyStyle, ...linkAttrs } = attrs;
      const filled =
        props.variant === 'filled' ||
        normalizeClass(legacyClass).split(/\s+/).includes('btn-primary');
      const anchor = (href: string, navigate?: (event: MouseEvent) => void) =>
        h(
          'a',
          {
            ...linkAttrs,
            href,
            class: ['ui-link', { 'ui-link-primary': filled }, props.layoutClass],
            onClick: (event: MouseEvent) => {
              (linkAttrs.onClick as ((event: MouseEvent) => void) | undefined)?.(event);
              if (!event.defaultPrevented && !('download' in linkAttrs)) navigate?.(event);
            },
          },
          h(
            GlisseSurface,
            {
              kind: 'glass',
              interactive: true,
              tint: filled ? 'var(--ui-glass-accent)' : undefined,
            },
            {
              default: () => h('span', { class: 'ui-link-content' }, slots.default?.()),
            },
          ),
        );
      return props.to
        ? h(
            RouterLink,
            { to: props.to, custom: true },
            {
              default: ({
                href,
                navigate,
              }: {
                href: string;
                navigate: (event: MouseEvent) => void;
              }) => anchor(href, navigate),
            },
          )
        : anchor(props.href ?? '');
    };
  },
});
</script>
