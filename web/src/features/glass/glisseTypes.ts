export type GlisseValue = string | number | boolean;
export type GlisseKind =
  | 'button'
  | 'checkbox'
  | 'progress'
  | 'switch'
  | 'slider'
  | 'select'
  | 'search'
  | 'segmented'
  | 'input';
export type GlisseTheme = 'light' | 'dark';
export interface GlisseItem {
  value: string | number;
  label: string;
  disabled?: boolean;
}
export interface GlisseControlState {
  kind: GlisseKind;
  modelValue?: GlisseValue;
  items: GlisseItem[];
  label: string;
  id: string;
  theme: GlisseTheme;
  icon?: string;
  iconOnly: boolean;
  variant: 'glass' | 'filled';
  size: 'sm' | 'md' | 'lg';
  disabled: boolean;
  loading: boolean;
  destructive: boolean;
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
  attrs: Record<string, unknown>;
  slotContent?: boolean;
}
export interface GlisseControlEvents {
  value(value: GlisseValue): void;
  activate(event: MouseEvent): void;
  keydown(event: KeyboardEvent): void;
  submit(event: KeyboardEvent): void;
  focus(event: FocusEvent): void;
  blur(event: FocusEvent): void;
  input(event: Event): void;
  change(event: Event): void;
  ready(): void;
  failure(error: unknown): void;
  content?(element: HTMLElement | null): void;
}
export interface GlisseControlController {
  update(state: GlisseControlState): void;
  destroy(): void;
  focus(options?: FocusOptions): void;
  element(): HTMLElement | null;
}
export interface GlisseSurfaceState {
  kind: 'glass' | 'modal' | 'sheet' | 'dialog';
  open: boolean;
  title?: string;
  description?: string;
  label?: string;
  theme: GlisseTheme;
  size: 'sm' | 'md' | 'lg';
  variant: 'regular' | 'clear';
  tint?: string;
  closeButton: boolean;
  dismissible: boolean;
  interactive: boolean;
  attrs: Record<string, unknown>;
}
export interface GlisseSurfaceEvents {
  open(value: boolean): void;
  target(element: HTMLElement | null): void;
  ready(): void;
  failure(error: unknown): void;
}
export interface GlisseSurfaceController {
  update(state: GlisseSurfaceState): void;
  destroy(): void;
}
export interface GlisseRuntime {
  createControl(
    host: HTMLElement,
    state: GlisseControlState,
    events: GlisseControlEvents,
  ): GlisseControlController;
  createSurface(
    host: HTMLElement,
    state: GlisseSurfaceState,
    events: GlisseSurfaceEvents,
  ): GlisseSurfaceController;
}

// This module is safe to import in the standard Vue interface. React and Glisse
// live exclusively across this dynamic boundary, shared by every island.
let pendingRuntime: Promise<GlisseRuntime> | undefined;
export function loadGlisseRuntime(): Promise<GlisseRuntime> {
  if (!pendingRuntime) {
    pendingRuntime = import('./glisseRuntime').catch((error: unknown) => {
      pendingRuntime = undefined;
      throw error;
    });
  }
  return pendingRuntime;
}

export function mappedGlisseTheme(): GlisseTheme {
  if (typeof document === 'undefined') return 'light';
  const theme = document.documentElement.dataset.theme;
  if (theme === 'ojsk-dark' || theme === 'ojsk-game') return 'dark';
  if (theme === 'ojsk-light') return 'light';
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

const themeListeners = new Set<(theme: GlisseTheme) => void>();
let themeObserver: MutationObserver | undefined;
let themeMedia: MediaQueryList | undefined;
function notifyTheme() {
  const theme = mappedGlisseTheme();
  for (const listener of themeListeners) listener(theme);
}
export function observeGlisseTheme(listener: (theme: GlisseTheme) => void): () => void {
  themeListeners.add(listener);
  listener(mappedGlisseTheme());
  if (
    !themeObserver &&
    typeof MutationObserver !== 'undefined' &&
    typeof document !== 'undefined'
  ) {
    themeObserver = new MutationObserver(notifyTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    if (typeof matchMedia === 'function') {
      themeMedia = matchMedia('(prefers-color-scheme: dark)');
      themeMedia.addEventListener?.('change', notifyTheme);
    }
  }
  return () => {
    themeListeners.delete(listener);
    if (!themeListeners.size) {
      themeObserver?.disconnect();
      themeObserver = undefined;
      themeMedia?.removeEventListener?.('change', notifyTheme);
      themeMedia = undefined;
    }
  };
}

const allowedAttributes = new Set([
  'id',
  'title',
  'role',
  'dir',
  'lang',
  'tabindex',
  'tabIndex',
  'autocomplete',
  'autoComplete',
  'inputmode',
  'inputMode',
  'enterkeyhint',
  'enterKeyHint',
  'pattern',
  'form',
  'formaction',
  'formAction',
  'formmethod',
  'formMethod',
  'formnovalidate',
  'formNoValidate',
  'autofocus',
  'autoFocus',
  'spellcheck',
  'spellCheck',
  'aria-label',
]);
export function safeGlisseAttributes(attrs: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (
      (allowedAttributes.has(key) || key.startsWith('aria-') || key.startsWith('data-')) &&
      (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    )
      safe[key] = value;
  }
  return safe;
}

export function coerceGlisseValue(
  value: GlisseValue,
  previous: GlisseValue | undefined,
): GlisseValue {
  if (typeof previous === 'number') {
    const numeric = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(numeric) ? numeric : previous;
  }
  if (typeof previous === 'boolean')
    return value === true || value === 'true' || value === 1 || value === '1';
  return typeof previous === 'string' ? String(value) : value;
}
