import { tr } from '../i18n';
export interface Entry {
  to: string;
  label: string;
  icon: string;
  aliases?: string[];
}
export const community: Entry[] = [
  {
    to: '/',
    get label() {
      return tr('谱面广场');
    },
    icon: 'layers',
    aliases: ['/chart', '/preview'],
  },
  {
    to: '/artists',
    get label() {
      return tr('谱师');
    },
    icon: 'users',
    aliases: ['/artist'],
  },
  {
    to: '/events',
    get label() {
      return tr('活动');
    },
    icon: 'calendar',
    aliases: ['/event'],
  },
  {
    to: '/announcements',
    get label() {
      return tr('公告');
    },
    icon: 'bell',
    aliases: ['/announcement'],
  },
  {
    to: '/following',
    get label() {
      return tr('关注');
    },
    icon: 'heart',
  },
  {
    to: '/inbox',
    get label() {
      return tr('站内信');
    },
    icon: 'mail',
  },
];
export const creation: Entry[] = [
  {
    to: '/upload',
    get label() {
      return tr('发布谱面');
    },
    icon: 'add-square',
  },
  {
    to: '/tools',
    get label() {
      return tr('制谱工具');
    },
    icon: 'waveform',
  },
  {
    to: '/my-charts',
    get label() {
      return tr('作品与共创');
    },
    icon: 'music',
    aliases: ['/my-chart', '/replace-chart', '/chart-history'],
  },
  {
    to: '/listings',
    get label() {
      return tr('上架申请');
    },
    icon: 'check',
  },
];
export const more: Entry[] = [
  {
    to: '/friends',
    get label() {
      return tr('友情链接');
    },
    icon: 'users',
  },
  {
    to: '/sponsors',
    get label() {
      return tr('赞助者');
    },
    icon: 'heart',
  },
  {
    to: '/tickets',
    get label() {
      return tr('工单');
    },
    icon: 'mail',
  },
  {
    to: '/about',
    get label() {
      return tr('关于');
    },
    icon: 'info',
  },
  {
    to: '/settings',
    get label() {
      return tr('设置');
    },
    icon: 'settings',
  },
];
export const adminEntry: Entry = {
  to: '/admin',
  get label() {
    return tr('管理后台');
  },
  icon: 'shield',
  aliases: ['/admin-events', '/admin-content', '/admin-translations', '/repair-artist'],
};
export function navigationGroups(admin: boolean) {
  return [
    {
      get label() {
        return tr('社区');
      },
      entries: community,
    },
    {
      get label() {
        return tr('创作');
      },
      entries: creation,
    },
    {
      get label() {
        return tr('更多');
      },
      entries: admin ? [...more, adminEntry] : more,
    },
  ];
}
export function active(entry: Entry, path: string) {
  return path === entry.to || entry.aliases?.includes(path) === true;
}

// Window size, not user agent: split view can return to the phone layout.
// A large touch screen still benefits from the rail in landscape.
export const tabletQuery =
  '(700px <= width < 1200px), (1200px <= width < 1400px) and (any-pointer: coarse)';

export function tabletShortcuts(authenticated: boolean) {
  return {
    browse: community.map((item) =>
      item.to === '/'
        ? {
            ...item,
            get label() {
              return tr('广场');
            },
          }
        : item,
    ),
    create: creation
      .filter((item) => ['/upload', '/tools', '/listings'].includes(item.to))
      .map((item) =>
        item.to === '/upload'
          ? {
              ...item,
              get label() {
                return tr('发布');
              },
            }
          : item,
      ),
    personal: [
      ...more.filter((item) => item.to === '/settings'),
      authenticated
        ? {
            to: '/account',
            get label() {
              return tr('我的');
            },
            icon: 'user',
          }
        : {
            to: '/login',
            get label() {
              return tr('登录');
            },
            icon: 'login',
          },
    ],
  };
}
