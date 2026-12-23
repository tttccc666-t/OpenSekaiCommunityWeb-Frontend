export interface Entry {
  to: string;
  label: string;
  icon: string;
  aliases?: string[];
}
export const community: Entry[] = [
  { to: '/', label: '谱面广场', icon: 'layers', aliases: ['/chart', '/preview'] },
  { to: '/artists', label: '谱师', icon: 'users', aliases: ['/artist'] },
  { to: '/events', label: '活动', icon: 'calendar', aliases: ['/event'] },
  { to: '/announcements', label: '公告', icon: 'bell', aliases: ['/announcement'] },
  { to: '/following', label: '关注', icon: 'heart' },
  { to: '/inbox', label: '站内信', icon: 'mail' },
];
export const creation: Entry[] = [
  { to: '/upload', label: '发布谱面', icon: 'add-square' },
  { to: '/tools', label: '制谱工具', icon: 'waveform' },
  {
    to: '/my-charts',
    label: '作品与共创',
    icon: 'music',
    aliases: ['/my-chart', '/replace-chart', '/chart-history'],
  },
  { to: '/listings', label: '上架申请', icon: 'check' },
];
export const more: Entry[] = [
  { to: '/friends', label: '友情链接', icon: 'users' },
  { to: '/sponsors', label: '赞助者', icon: 'heart' },
  { to: '/tickets', label: '工单', icon: 'mail' },
  { to: '/about', label: '关于', icon: 'info' },
  { to: '/settings', label: '设置', icon: 'settings' },
];
export const adminEntry: Entry = {
  to: '/admin',
  label: '管理后台',
  icon: 'shield',
  aliases: ['/admin-events', '/admin-content', '/admin-translations', '/repair-artist'],
};
export function navigationGroups(admin: boolean) {
  return [
    { label: '社区', entries: community },
    { label: '创作', entries: creation },
    { label: '更多', entries: admin ? [...more, adminEntry] : more },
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
    browse: community.map((item) => (item.to === '/' ? { ...item, label: '广场' } : item)),
    create: creation
      .filter((item) => ['/upload', '/tools', '/listings'].includes(item.to))
      .map((item) => (item.to === '/upload' ? { ...item, label: '发布' } : item)),
    personal: [
      ...more.filter((item) => item.to === '/settings'),
      authenticated
        ? { to: '/account', label: '我的', icon: 'user' }
        : { to: '/login', label: '登录', icon: 'login' },
    ],
  };
}
