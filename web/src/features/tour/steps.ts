export interface TourStep {
  label: string;
  icon: string;
  title: string;
  body: string;
  targets: string[];
}

const menu = '[aria-label="打开导航"], [aria-label="打开社区导航"], .game-menu-toggle';
const settings: TourStep = {
  label: '外观',
  icon: 'settings',
  title: '选一种喜欢的风格',
  body: '在设置里切换游戏风格、主题色或液态玻璃。想再看一遍？点「新手引导」就能重播。',
  targets: ['a[href$="/settings"]', menu],
};
const publish: TourStep = {
  label: '发布',
  icon: 'upload',
  title: '让大家听到你的作品',
  body: '登录后上传谱面，未上架也能被大家看到。想进入上架区，在「上架申请」中选择自己的作品。',
  targets: ['a[href$="/upload"]', menu],
};

const plaza: TourStep[] = [
  {
    label: '找谱',
    icon: 'search',
    title: '找到喜欢的谱面',
    body: '搜曲名、谱师或 #标签。还没想好玩哪首？试试随机推荐，或用「筛选」限定难度和定数。',
    targets: ['.catalog-search-form', '[aria-label="搜索社区"]', '.recommend-actions'],
  },
  {
    label: '试听',
    icon: 'play',
    title: '先试听，再选谱',
    body: '点封面或曲名看详情。在那里可以试听、放大确认图，还能用「在线预览」看音符怎样落下。',
    targets: ['.recommend-grid .chart-cover', '.chart-grid .chart-cover'],
  },
  publish,
  settings,
];

const gamePlaza: TourStep[] = [
  {
    label: '选曲',
    icon: 'search',
    title: '挑一首想玩的歌',
    body: '搜曲名、谱师或 #标签，也可以按难度筛选。想换换口味，切到「随机推荐」试试。',
    targets: ['.game-search', '.game-glass-search', '.game-mode-tabs', '[aria-label="搜索社区"]'],
  },
  {
    label: '试听',
    icon: 'music',
    title: '选中歌曲，试听一段',
    body: '点一首歌展开资料，再点一次播放或暂停。在「音频与预览」中可开启选曲后自动试听。',
    targets: ['.game-song.selected', '.game-song-select'],
  },
  {
    label: '预览',
    icon: 'play',
    title: '跟着音符看谱',
    body: '小屏上点「预览」跳到谱面。拖动纵向谱面可以调整进度，点「3D 预览」会在新标签页打开。',
    targets: [
      '.game-pane-jump',
      '.game-chart-actions',
      '.game-chart-panel > header',
      '.game-chart-panel canvas',
    ],
  },
  {
    label: '菜单',
    icon: 'menu',
    title: '找到更多社区入口',
    body: '在菜单里发布谱面、申请上架或查看消息。回到设置，还可以切换界面材质或重播引导。',
    targets: [menu, 'a[href$="/upload"]', '.game-settings'],
  },
];

function preference(hash: string) {
  return ['#' + hash + '-title', '.settings-nav a[href$="#' + hash + '"]', '.settings-glass-nav'];
}
const preferences: TourStep[] = [
  {
    label: '外观',
    icon: 'sun',
    title: '选一种喜欢的风格',
    body: '切换明暗、游戏风格和界面材质。想看看怎样选谱和试听？可以去广场看演示。',
    targets: ['.theme-options', '.theme-option.chosen', ...preference('appearance')],
  },
  {
    label: '浏览',
    icon: 'grid',
    title: '优先看原名还是译名？',
    body: '在「浏览」里选择优先显示的曲名，开启记住筛选条件，下次逛广场时接着找。',
    targets: preference('browsing'),
  },
  {
    label: '试听',
    icon: 'volume',
    title: '从想听的地方开始',
    body: '在「音频与预览」里调整音量、跳过开头空白，或让游戏广场在选曲后自动试听。',
    targets: preference('playback'),
  },
  {
    label: '通知',
    icon: 'bell',
    title: '不错过新消息',
    body: '在「通知」里进入消息中心。登录后，可以选择邮件通知或私密 RSS 订阅。',
    targets: preference('notifications'),
  },
];

const landing: Record<string, TourStep> = {
  '/artists': {
    label: '谱师',
    icon: 'users',
    title: '发现喜欢的谱师',
    body: '用昵称或简介搜索，也可以只看黄 V 谱师。点进主页浏览作品，登录后还能关注对方。',
    targets: [
      '.artists-filters',
      '.artists-filters .search-field',
      '.artists-glass-search',
      '.artists-verified-filter',
    ],
  },
  '/events': {
    label: '活动',
    icon: 'trophy',
    title: '参加一场谱面征集',
    body: '按主题或活动状态查找征集。打开活动看规则，报名时选择自己已发布的谱面。',
    targets: ['.community-filters', '.event-card h2 a'],
  },
  '/announcements': {
    label: '公告',
    icon: 'bell',
    title: '看看社区最近的变化',
    body: '按关键词查找公告，打开标题阅读更新说明和社区提醒。',
    targets: ['.community-filters', '.announcement-list a'],
  },
};
const about: TourStep = {
  label: '社区',
  icon: 'info',
  title: '认识社区',
  body: '在「关于社区」找下载入口，或切换到「友情链接」和「赞助者」认识支持社区的朋友。',
  targets: ['.community-tabs', '.community-tabs .current'],
};

export function tourSteps(path: string, game: boolean): TourStep[] {
  if (path === '/settings') return preferences;
  if (path === '/') return game ? gamePlaza : plaza;
  return [
    landing[path] ?? about,
    {
      label: '广场',
      icon: 'music',
      title: '去广场找谱面',
      body: '打开谱面广场，搜索曲名、谱师或 #标签。找到喜欢的作品后，就能试听和预览。',
      targets: ['.navigation-link[href$="/"]', 'nav a[href$="/"]', '[aria-label="搜索社区"]', menu],
    },
    publish,
    settings,
  ];
}
