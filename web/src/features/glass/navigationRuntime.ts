import { tr } from '../../i18n';
import {
  createContext,
  createElement as h,
  Fragment,
  forwardRef,
  useContext,
  useEffect,
  useRef,
  type AnchorHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import {
  Button,
  Glass,
  ScrollArea,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  TabBar,
  Toolbar,
  ToolbarTitle,
  useSidebar,
} from 'glisse';
import { iconPathProps } from '../../components/iconPaths';
import { active, community, navigationGroups, type Entry } from '../../lib/navigation';

export interface NavigationState {
  path: string;
  fullPath: string;
  game: boolean;
  railTrigger?: HTMLElement;
  theme: 'light' | 'dark';
  authenticated: boolean;
  admin: boolean;
  href: (to: string) => string;
  navigate: (to: string) => void;
}
export interface NavigationHandle {
  update: (state: NavigationState) => void;
  destroy: () => void;
}
const destinations = navigationGroups(true)
  .flatMap((group) => group.entries)
  .map((entry) => entry.to)
  .concat('/account', '/login', '/#catalog-search');
const Bridge = createContext<NavigationState | null>(null);
function useBridge() {
  const state = useContext(Bridge);
  if (!state) throw new Error('Navigation bridge is unavailable.');
  return state;
}
function icon(name: string) {
  return h(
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
    h('path', iconPathProps(name)),
  );
}
export function isPlainNavigation(
  event: Pick<
    MouseEvent,
    'button' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'defaultPrevented'
  >,
) {
  return (
    event.button === 0 &&
    !event.defaultPrevented &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  );
}
function routeForHref(state: NavigationState, href: string) {
  return destinations.find((to) => state.href(to) === href);
}
const RouterAnchor = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement>>(
  function RouterAnchor({ href, onClick, target, ...props }, ref) {
    const state = useBridge();
    const sidebar = useSidebar();
    return h('a', {
      ...props,
      ref,
      href,
      target,
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (!href || (target && target !== '_self') || !isPlainNavigation(event)) return;
        const to = routeForHref(state, href);
        if (!to) return;
        event.preventDefault();
        sidebar.setOpenMobile(false);
        state.navigate(to);
      },
    });
  },
);

function tabLayout(count: number): CSSProperties {
  // Glisse uses one measure for the links, lens and its mirrored labels.
  // Keeping them on that same measure also keeps drag positions in sync.
  return {
    '--lg-tab-width': `min(72px, calc((100vw - var(--nav-left) - var(--nav-right) - 8px) / ${count}))`,
  } as CSSProperties;
}
function menu(entries: Entry[], state: NavigationState) {
  return h(
    SidebarMenu,
    null,
    entries.map((entry) =>
      h(
        SidebarMenuItem,
        { key: entry.to },
        h(
          SidebarMenuButton,
          {
            value: entry.to,
            size: state.railTrigger ? 'lg' : 'default',
            isActive: active(entry, state.path),
            render: h(RouterAnchor, { href: state.href(entry.to) }),
          },
          icon(entry.icon),
          h('span', { className: 'community-nav-label' }, entry.label),
        ),
      ),
    ),
  );
}
function NavigationContents() {
  const state = useBridge();
  const sidebar = useSidebar();
  const panelRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!sidebar.isMobile || !sidebar.openMobile) return;
    const panel = panelRef.current;
    const boundary = panel?.closest<HTMLElement>('.lg-sidebar') ?? panel;
    const background = Array.from(
      document.querySelectorAll<HTMLElement>('.app-main, .tablet-rail, .preview-dock'),
    ).map((element) => ({ element, inert: element.getAttribute('inert') }));
    const previousOverflow = document.body.style.overflow;
    for (const { element } of background) element.setAttribute('inert', '');
    document.body.style.overflow = 'hidden';
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !boundary || !panel) return;
      // Include all native drawer controls, without capturing the toolbar
      // opener that remains outside the drawer's keyboard boundary.
      const controls = Array.from(
        boundary.querySelectorAll<HTMLElement>(
          'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]',
        ),
      ).filter(
        (element) =>
          element.tabIndex >= 0 &&
          !element.closest('[inert],[hidden],[data-lg-collapsed]') &&
          element.getClientRects().length > 0,
      );
      controls.sort((a, b) =>
        a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      );
      const first = controls[0],
        last = controls.at(-1);
      if (!first || !last) {
        event.preventDefault();
        panel.focus({ preventScroll: true });
        return;
      }
      if (
        !boundary.contains(document.activeElement) ||
        (event.shiftKey && document.activeElement === first) ||
        (!event.shiftKey && document.activeElement === last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', trap, true);
    return () => {
      document.removeEventListener('keydown', trap, true);
      document.body.style.overflow = previousOverflow;
      for (const { element, inert } of background) {
        if (inert === null) element.removeAttribute('inert');
        else element.setAttribute('inert', inert);
      }
    };
  }, [sidebar.isMobile, sidebar.openMobile, state.railTrigger]);
  useEffect(() => {
    sidebar.setOpenMobile(false);
  }, [state.fullPath, state.theme, state.game, state.railTrigger]);
  useEffect(() => {
    const close = () => sidebar.setOpenMobile(false);
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [sidebar.setOpenMobile]);
  const accountTo = state.authenticated ? '/account' : '/login';
  const accountLabel = state.authenticated ? tr('我的账户') : tr('登录社区');
  const tabs: Entry[] = [
    community[0]!,
    community[1]!,
    {
      to: '/upload',
      get label() {
        return tr('发布');
      },
      icon: 'add-square',
    },
    {
      to: '/inbox',
      get label() {
        return tr('消息');
      },
      icon: 'bell',
    },
    {
      to: accountTo,
      get label() {
        return tr('我的');
      },
      icon: 'user',
      aliases: ['/account', '/login'],
    },
  ];
  const tabItems = tabs.map((entry, index) => ({
    value: entry.to,
    href: state.href(entry.to),
    label: index === 0 ? tr('广场') : entry.label,
    icon: icon(index === 0 ? 'home' : entry.icon),
  }));
  const gameTabs = community.slice(0, 4);
  const toolbarClick = (event: MouseEvent<HTMLDivElement>) => {
    const anchor =
      event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!anchor || (anchor.target && anchor.target !== '_self') || !isPlainNavigation(event))
      return;
    const to = routeForHref(state, anchor.getAttribute('href') ?? '');
    if (!to) return;
    event.preventDefault();
    sidebar.setOpenMobile(false);
    state.navigate(to);
  };
  const trigger = h(SidebarTrigger, {
    key: 'menu',
    icon: icon('menu'),
    size: 'lg',
    className: 'community-menu-trigger',
    'aria-label': tr('打开社区导航'),
  });
  const toolbar = h(Toolbar, {
    'aria-label': tr('社区工具栏'),
    onClickCapture: toolbarClick,
    items: [
      trigger,
      h(
        Glass,
        { key: 'title', className: 'glisse-navigation-title', variant: 'regular' },
        h(ToolbarTitle, { title: 'Open Sekai', subtitle: 'Community Web' }),
      ),
      'spacer',
      [
        {
          get label() {
            return tr('搜索社区');
          },
          href: state.href('/#catalog-search'),
          icon: icon('search'),
        },
        ...(state.game
          ? [
              {
                get label() {
                  return tr('网站设置');
                },
                href: state.href('/settings'),
                icon: icon('settings'),
              },
            ]
          : [{ label: accountLabel, href: state.href(accountTo), icon: icon('user') }]),
      ],
    ],
  });
  return h(
    Fragment,
    null,
    h(
      Sidebar,
      { ref: panelRef, value: state.path, 'aria-label': tr('社区导航') },
      h(
        SidebarHeader,
        { className: 'glisse-navigation-sidebar-header' },
        h(
          RouterAnchor,
          {
            href: state.href('/'),
            className: 'glisse-navigation-brand',
            'aria-label': tr('Open Sekai Community Web 首页'),
          },
          icon('music'),
          h('span', null, h('b', null, 'Open Sekai'), h('small', null, 'Community Web')),
        ),
        sidebar.isMobile
          ? h(Button, {
              size: 'lg',
              icon: icon('close'),
              'aria-label': tr('关闭社区导航'),
              onClick: () => sidebar.setOpenMobile(false),
            })
          : null,
      ),
      h(
        ScrollArea,
        { bar: 66, foot: 72, className: 'glisse-navigation-scroll' },
        h(
          SidebarContent,
          null,
          navigationGroups(state.admin).map((group) =>
            h(
              SidebarGroup,
              { key: group.label },
              h(SidebarGroupLabel, null, group.label),
              h(SidebarGroupContent, null, menu(group.entries, state)),
            ),
          ),
        ),
      ),
      h(
        SidebarFooter,
        null,
        h(
          SidebarMenu,
          null,
          h(
            SidebarMenuItem,
            null,
            h(
              SidebarMenuButton,
              {
                size: 'lg',
                isActive: ['/account', '/login'].includes(state.path),
                render: h(RouterAnchor, { href: state.href(accountTo) }),
              },
              icon(state.authenticated ? 'user' : 'login'),
              h('span', { className: 'community-nav-label' }, accountLabel),
            ),
          ),
        ),
      ),
    ),
    h(SidebarInset, { className: 'glisse-navigation-inset', 'aria-hidden': true }),
    // Place only the trigger in the shared rail. The drawer stays in its
    // SidebarProvider so Glisse owns dismissal, focus and backdrop stacking.
    state.railTrigger
      ? createPortal(trigger, state.railTrigger)
      : h(
          'header',
          {
            className: state.game ? 'glisse-navigation-game-header' : 'glisse-navigation-topbar',
            // Fixed chrome needs the live page beneath it, not a cutout of the wallpaper.
            'data-glisse-refraction': 'off',
          },
          toolbar,
          state.game
            ? h(TabBar, {
                'aria-label': tr('主导航'),
                link: RouterAnchor,
                items: gameTabs.map((entry) => ({
                  value: entry.to,
                  href: state.href(entry.to),
                  label: entry.label,
                  icon: icon(entry.icon),
                })),
                value: gameTabs.find((entry) => active(entry, state.path))?.to ?? null,
                className: 'glisse-navigation-game-tabs glisse-navigation-responsive-tabs',
                style: tabLayout(4),
              })
            : null,
        ),
    !state.game && !state.railTrigger
      ? h(
          'nav',
          {
            className: 'glisse-navigation-tabs',
            'aria-label': tr('快捷导航'),
            'data-glisse-refraction': 'off',
          },
          h(TabBar, {
            className: 'glisse-navigation-responsive-tabs',
            style: tabLayout(5),
            items: tabItems,
            link: RouterAnchor,
            value: tabs.find((entry) => active(entry, state.path))?.to ?? null,
          }),
        )
      : null,
  );
}
export function mountNavigation(
  host: HTMLElement,
  state: NavigationState,
  onError?: (reason: unknown) => void,
): NavigationHandle {
  const root = createRoot(host, { onUncaughtError: (reason) => onError?.(reason) });
  const render = (next: NavigationState) => {
    const providerProps = {
      breakpoint: next.game || next.railTrigger ? Number.MAX_SAFE_INTEGER : 901,
      open: !next.game,
      shortcut: false as const,
      'data-theme': next.theme,
      className: 'glisse-navigation-provider',
      style: {
        '--lg-sidebar-width': 'var(--sidebar-width)',
        fontFamily: 'inherit',
      } as CSSProperties,
    };
    root.render(
      h(Bridge.Provider, { value: next }, h(SidebarProvider, providerProps, h(NavigationContents))),
    );
  };
  render(state);
  return { update: render, destroy: () => root.unmount() };
}
