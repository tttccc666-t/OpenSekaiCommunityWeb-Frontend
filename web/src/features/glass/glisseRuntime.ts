import {
  createElement,
  useCallback,
  useLayoutEffect,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  Button,
  Checkbox,
  Dialog,
  Glass,
  Input,
  Modal,
  Progress,
  SearchField,
  SegmentedControl,
  Select,
  Sheet,
  Slider,
  Switch,
} from 'glisse';
import { iconPathProps } from '../../components/iconPaths';
import {
  safeGlisseAttributes,
  type GlisseControlController,
  type GlisseControlEvents,
  type GlisseControlState,
  type GlisseSurfaceController,
  type GlisseSurfaceEvents,
  type GlisseSurfaceState,
} from './glisseTypes';

function icon(name: string | undefined): ReactNode {
  if (!name) return undefined;
  return createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
    },
    createElement('path', iconPathProps(name)),
  );
}

const reactAttributeNames: Record<string, string> = {
  tabindex: 'tabIndex',
  autocomplete: 'autoComplete',
  inputmode: 'inputMode',
  enterkeyhint: 'enterKeyHint',
  autofocus: 'autoFocus',
  spellcheck: 'spellCheck',
  formaction: 'formAction',
  formmethod: 'formMethod',
  formnovalidate: 'formNoValidate',
};
function domAttributes(attrs: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(safeGlisseAttributes(attrs)).map(([key, value]) => [
      reactAttributeNames[key] ?? key,
      value,
    ]),
  );
}
function native<E extends Event>(event: SyntheticEvent): E {
  return event.nativeEvent as E;
}

function ControlView({
  state,
  events,
  element,
}: {
  state: GlisseControlState;
  events: GlisseControlEvents;
  element: (node: HTMLElement | null) => void;
}) {
  useLayoutEffect(() => {
    events.ready();
  }, [events]);
  const content = useCallback((node: HTMLSpanElement | null) => events.content?.(node), [events]);
  const inactive = state.disabled || state.loading;
  const common = {
    ...domAttributes(state.attrs),
    id: state.id,
    'aria-label': state.label,
    'data-theme': state.theme,
    onClick: (event: SyntheticEvent) => {
      if (!inactive) events.activate(native<MouseEvent>(event));
    },
    onKeyDown: (event: SyntheticEvent) => {
      const keyboard = native<KeyboardEvent>(event);
      events.keydown(keyboard);
      if (
        (state.kind === 'search' || state.kind === 'input') &&
        keyboard.key === 'Enter' &&
        !keyboard.isComposing &&
        !inactive
      )
        events.submit(keyboard);
    },
    onFocus: (event: SyntheticEvent) => events.focus(native<FocusEvent>(event)),
    onBlur: (event: SyntheticEvent) => events.blur(native<FocusEvent>(event)),
    onInput: (event: SyntheticEvent) => events.input(native<Event>(event)),
    onChangeCapture: (event: SyntheticEvent) => events.change(native<Event>(event)),
    ref: element,
  };
  const value = state.modelValue;
  const setValue = (next: string | number | boolean) => {
    if (!inactive) events.value(next);
  };
  if (state.kind === 'button')
    return createElement(
      Button,
      {
        ...common,
        disabled: state.disabled,
        type: state.type === 'submit' || state.type === 'reset' ? state.type : 'button',
        icon: icon(state.icon),
        variant: state.variant,
        size: state.size,
        destructive: state.destructive,
        loading: state.loading,
      },
      state.slotContent
        ? createElement('span', { ref: content, 'data-glisse-button-content': '' })
        : state.iconOnly
          ? undefined
          : state.label,
    );
  if (state.kind === 'checkbox')
    return createElement(Checkbox, {
      ...common,
      disabled: inactive,
      checked: Boolean(value),
      required: state.required,
      name: state.name,
      onCheckedChange: setValue,
    });
  if (state.kind === 'progress')
    return createElement(Progress, {
      ...common,
      value:
        typeof value === 'number' && Number.isFinite(value)
          ? Math.min(1, Math.max(0, value / (state.max && state.max > 0 ? state.max : 1)))
          : undefined,
    });
  if (state.kind === 'switch')
    return createElement(Switch, {
      ...common,
      disabled: inactive,
      checked: Boolean(value),
      onCheckedChange: setValue,
    });
  if (state.kind === 'slider')
    return createElement(Slider, {
      ...common,
      disabled: inactive,
      value: typeof value === 'number' ? value : Number(value ?? state.min ?? 0),
      min: state.min,
      max: state.max,
      step: state.step === 'any' ? undefined : state.step,
      name: state.name,
      onValueChange: setValue,
    });
  if (state.kind === 'select')
    return createElement(Select, {
      ...common,
      disabled: inactive,
      value: value === undefined ? '' : String(value),
      size: state.size,
      name: state.name,
      required: state.required,
      items: state.items.map((item) => ({ ...item, value: String(item.value) })),
      onValueChange: setValue,
    });
  if (state.kind === 'segmented') {
    const blocked = (event: SyntheticEvent) => {
      if (inactive) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    return createElement(SegmentedControl, {
      ...common,
      'aria-disabled': inactive || undefined,
      value: value === undefined ? null : String(value),
      size: state.size,
      items: state.items.map((item) => ({ value: String(item.value), label: item.label })),
      onPointerDownCapture: blocked,
      onClickCapture: blocked,
      onKeyDownCapture: blocked,
      onValueChange: (next: string) => {
        if (!state.items.find((item) => String(item.value) === next)?.disabled) setValue(next);
      },
    });
  }
  const field = {
    ...common,
    disabled: inactive,
    value: value === undefined ? '' : String(value),
    size: state.size,
    name: state.name,
    required: state.required,
    readOnly: state.readonly,
    min: state.min,
    max: state.max,
    step: state.step,
    maxLength: state.maxLength,
    placeholder: state.placeholder,
    clearable: state.clearable,
    ...(state.icon ? { icon: icon(state.icon) } : {}),
    onValueChange: setValue,
  };
  return state.kind === 'search'
    ? createElement(SearchField, field)
    : createElement(Input, { ...field, type: state.type ?? 'text' });
}

function SurfaceView({
  state,
  events,
}: {
  state: GlisseSurfaceState;
  events: GlisseSurfaceEvents;
}) {
  useLayoutEffect(() => {
    events.ready();
  }, [events]);
  const target = useCallback((node: HTMLDivElement | null) => events.target(node), [events]);
  const child = createElement('div', { ref: target, 'data-glisse-vue-slot': '' });
  const common = {
    ...domAttributes(state.attrs),
    'data-theme': state.theme,
    ...(state.label !== undefined ? { 'aria-label': state.label } : {}),
  };
  if (state.kind === 'glass')
    return createElement(
      Glass,
      { ...common, variant: state.variant, interactive: state.interactive, tint: state.tint },
      child,
    );
  if (state.kind === 'dialog')
    return createElement(Dialog, {
      ...common,
      open: state.open,
      title: state.title,
      description: state.description,
      dismissible: state.dismissible,
      onOpenChange: events.open,
      actions: child,
    });
  const dialog = {
    ...common,
    open: state.open,
    title: state.title,
    closeButton: state.closeButton,
    dismissible: state.dismissible,
    onOpenChange: events.open,
  };
  return state.kind === 'modal'
    ? createElement(Modal, { ...dialog, size: state.size }, child)
    : createElement(Sheet, dialog, child);
}

function managedRoot(host: HTMLElement, failure: (error: unknown) => void): Root {
  return createRoot(host, { onUncaughtError: failure });
}
export function createControl(
  host: HTMLElement,
  state: GlisseControlState,
  events: GlisseControlEvents,
): GlisseControlController {
  let destroyed = false;
  let node: HTMLElement | null = null;
  const root = managedRoot(host, events.failure);
  const element = (value: HTMLElement | null) => {
    node = value;
  };
  const controller: GlisseControlController = {
    update(next) {
      if (!destroyed) root.render(createElement(ControlView, { state: next, events, element }));
    },
    destroy() {
      if (!destroyed) {
        destroyed = true;
        root.unmount();
        node = null;
      }
    },
    focus(options) {
      node?.focus(options);
    },
    element: () => node,
  };
  controller.update(state);
  return controller;
}
export function createSurface(
  host: HTMLElement,
  state: GlisseSurfaceState,
  events: GlisseSurfaceEvents,
): GlisseSurfaceController {
  let destroyed = false;
  const root = managedRoot(host, events.failure);
  const controller: GlisseSurfaceController = {
    update(next) {
      if (!destroyed) root.render(createElement(SurfaceView, { state: next, events }));
    },
    destroy() {
      if (!destroyed) {
        destroyed = true;
        root.unmount();
      }
    },
  };
  controller.update(state);
  return controller;
}
