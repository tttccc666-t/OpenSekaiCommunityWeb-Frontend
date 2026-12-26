import { tr } from '../../i18n';
export interface TourStep {
  label: string;
  icon: string;
  title: string;
  body: string;
  targets: string[];
}

const menu = '[data-tour-menu], .community-menu-trigger, .game-menu-toggle';
const settings: TourStep = {
  get label() {
    return tr('外观');
  },
  icon: 'settings',
  get title() {
    return tr('选一种喜欢的风格');
  },
  get body() {
    return tr('在设置里切换游戏风格、主题色或液态玻璃。想再看一遍？点「新手引导」就能重播。');
  },
  targets: ['a[href$="/settings"]', menu],
};
const publish: TourStep = {
  get label() {
    return tr('发布');
  },
  icon: 'upload',
  get title() {
    return tr('让大家听到你的作品');
  },
  get body() {
    return tr(
      '登录后上传谱面，未上架也能被大家看到。想进入上架区，在「上架申请」中选择自己的作品。',
    );
  },
  targets: ['a[href$="/upload"]', menu],
};

const plaza: TourStep[] = [
  {
    get label() {
      return tr('找谱');
    },
    icon: 'search',
    get title() {
      return tr('找到喜欢的谱面');
    },
    get body() {
      return tr('搜曲名、谱师或 #标签。还没想好玩哪首？试试随机推荐，或用「筛选」限定难度和定数。');
    },
    targets: ['.catalog-search-form', '[data-tour-search]', '.recommend-actions'],
  },
  {
    get label() {
      return tr('试听');
    },
    icon: 'play',
    get title() {
      return tr('先试听，再选谱');
    },
    get body() {
      return tr(
        '点封面或曲名看详情。在那里可以试听、放大确认图，还能用「在线预览」看音符怎样落下。',
      );
    },
    targets: ['.recommend-grid .chart-cover', '.chart-grid .chart-cover'],
  },
  publish,
  settings,
];

const gamePlaza: TourStep[] = [
  {
    get label() {
      return tr('选曲');
    },
    icon: 'search',
    get title() {
      return tr('挑一首想玩的歌');
    },
    get body() {
      return tr('搜曲名、谱师或 #标签，也可以按难度筛选。想换换口味，切到「随机推荐」试试。');
    },
    targets: ['.game-search', '.game-glass-search', '.game-mode-tabs', '[data-tour-search]'],
  },
  {
    get label() {
      return tr('试听');
    },
    icon: 'music',
    get title() {
      return tr('选中歌曲，试听一段');
    },
    get body() {
      return tr('点一首歌展开资料，再点一次播放或暂停。在「音频与预览」中可开启选曲后自动试听。');
    },
    targets: ['.game-song.selected', '.game-song-select'],
  },
  {
    get label() {
      return tr('预览');
    },
    icon: 'play',
    get title() {
      return tr('跟着音符看谱');
    },
    get body() {
      return tr(
        '小屏上点「预览」跳到谱面。拖动纵向谱面可以调整进度，点「3D 预览」会在新标签页打开。',
      );
    },
    targets: [
      '.game-pane-jump',
      '.game-chart-actions',
      '.game-chart-panel > header',
      '.game-chart-panel canvas',
    ],
  },
  {
    get label() {
      return tr('菜单');
    },
    icon: 'menu',
    get title() {
      return tr('找到更多社区入口');
    },
    get body() {
      return tr('在菜单里发布谱面、申请上架或查看消息。回到设置，还可以切换界面材质或重播引导。');
    },
    targets: [menu, 'a[href$="/upload"]', '.game-settings'],
  },
];

function preference(hash: string) {
  return ['#' + hash + '-title', '.settings-nav a[href$="#' + hash + '"]', '.settings-glass-nav'];
}
const preferences: TourStep[] = [
  {
    get label() {
      return tr('外观');
    },
    icon: 'sun',
    get title() {
      return tr('选一种喜欢的风格');
    },
    get body() {
      return tr('切换明暗、游戏风格和界面材质。想看看怎样选谱和试听？可以去广场看演示。');
    },
    targets: ['.theme-options', '.theme-option.chosen', ...preference('appearance')],
  },
  {
    get label() {
      return tr('浏览');
    },
    icon: 'grid',
    get title() {
      return tr('优先看原名还是译名？');
    },
    get body() {
      return tr('在「浏览」里选择优先显示的曲名，开启记住筛选条件，下次逛广场时接着找。');
    },
    targets: preference('browsing'),
  },
  {
    get label() {
      return tr('试听');
    },
    icon: 'volume',
    get title() {
      return tr('从想听的地方开始');
    },
    get body() {
      return tr('在「音频与预览」里调整音量、跳过开头空白，或让游戏广场在选曲后自动试听。');
    },
    targets: preference('playback'),
  },
  {
    get label() {
      return tr('通知');
    },
    icon: 'bell',
    get title() {
      return tr('不错过新消息');
    },
    get body() {
      return tr('在「通知」里进入消息中心。登录后，可以选择邮件通知或私密 RSS 订阅。');
    },
    targets: preference('notifications'),
  },
];

const landing: Record<string, TourStep> = {
  '/artists': {
    get label() {
      return tr('谱师');
    },
    icon: 'users',
    get title() {
      return tr('发现喜欢的谱师');
    },
    get body() {
      return tr('用昵称或简介搜索，也可以只看黄 V 谱师。点进主页浏览作品，登录后还能关注对方。');
    },
    targets: [
      '.artists-filters',
      '.artists-filters .search-field',
      '.artists-glass-search',
      '.artists-verified-filter',
    ],
  },
  '/events': {
    get label() {
      return tr('活动');
    },
    icon: 'trophy',
    get title() {
      return tr('参加一场谱面征集');
    },
    get body() {
      return tr('按主题或活动状态查找征集。打开活动看规则，报名时选择自己已发布的谱面。');
    },
    targets: ['.community-filters', '.event-card h2 a'],
  },
  '/announcements': {
    get label() {
      return tr('公告');
    },
    icon: 'bell',
    get title() {
      return tr('看看社区最近的变化');
    },
    get body() {
      return tr('按关键词查找公告，打开标题阅读更新说明和社区提醒。');
    },
    targets: ['.community-filters', '.announcement-list a'],
  },
};
const about: TourStep = {
  get label() {
    return tr('社区');
  },
  icon: 'info',
  get title() {
    return tr('认识社区');
  },
  get body() {
    return tr('在「关于社区」找下载入口，或切换到「友情链接」和「赞助者」认识支持社区的朋友。');
  },
  targets: ['.community-tabs', '.community-tabs .current'],
};

export function tourSteps(path: string, game: boolean): TourStep[] {
  if (path === '/settings') return preferences;
  if (path === '/') return game ? gamePlaza : plaza;
  return [
    landing[path] ?? about,
    {
      get label() {
        return tr('广场');
      },
      icon: 'music',
      get title() {
        return tr('去广场找谱面');
      },
      get body() {
        return tr('打开谱面广场，搜索曲名、谱师或 #标签。找到喜欢的作品后，就能试听和预览。');
      },
      targets: ['.navigation-link[href$="/"]', 'nav a[href$="/"]', '[data-tour-search]', menu],
    },
    publish,
    settings,
  ];
}
