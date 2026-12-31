import { initLanguage, tr } from './i18n';
import { createApp, watchEffect } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import { applicationHistoryBase } from './lib/appBase';
import { motion } from './lib/preferences';
import './styles.css';
import './features/game/game.css';
import './features/community/community.css';
import './features/account/account.css';

const router = createRouter({
  history: createWebHistory(
    applicationHistoryBase(window.location.pathname, import.meta.env.BASE_URL),
  ),
  routes: [
    {
      path: '/my-charts',
      component: () => import('./features/chart-workspace/WorkspacePage.vue'),
      meta: { title: '我的作品' },
    },
    {
      path: '/my-chart',
      component: () => import('./features/chart-workspace/WorkspaceDetailPage.vue'),
      meta: { title: '作品详情' },
    },
    {
      path: '/chart-history',
      component: () => import('./features/chart-history/HistoryPage.vue'),
      meta: { title: '版本记录' },
    },
    {
      path: '/replace-chart',
      component: () => import('./features/publishing/ReplacementPage.vue'),
      meta: { title: '更新谱面文件' },
    },
    {
      path: '/admin-events',
      component: () => import('./features/event-actions/EventReviewPage.vue'),
      meta: { title: '活动评审' },
    },
    {
      path: '/repair-artist',
      component: () => import('./features/artists/RepairArtistPage.vue'),
      meta: { title: '谱师主页检测' },
    },
    {
      path: '/admin-content',
      component: () => import('./features/content-admin/ContentAdminPage.vue'),
      meta: { title: '内容管理' },
    },
    {
      path: '/admin-translations',
      component: () => import('./features/chart-actions/TranslationReviewPage.vue'),
      meta: { title: '译名审核' },
    },
    {
      path: '/tickets',
      component: () => import('./features/tickets/TicketsPage.vue'),
      meta: { title: '工单' },
    },
    {
      path: '/listings',
      component: () => import('./features/listings/ListingsPage.vue'),
      meta: { title: '上架申请' },
    },
    {
      path: '/following',
      component: () => import('./features/social/FollowingPage.vue'),
      meta: { title: '关注的谱师' },
    },
    {
      path: '/admin',
      component: () => import('./features/admin/AdminPage.vue'),
      meta: { title: '管理后台' },
    },
    {
      path: '/inbox',
      component: () => import('./features/social/InboxPage.vue'),
      meta: { title: '站内信' },
    },
    {
      path: '/login',
      component: () => import('./features/account/LoginPage.vue'),
      meta: { title: '登录社区' },
    },
    {
      path: '/account',
      component: () => import('./features/account/AccountPage.vue'),
      meta: { title: '我的账户' },
    },
    {
      path: '/upload',
      component: () => import('./features/publishing/UploadPage.vue'),
      meta: { title: '发布谱面' },
    },
    {
      path: '/tools',
      component: () => import('./features/tools/ToolsPage.vue'),
      meta: { title: '制谱工具' },
    },
    {
      path: '/',
      component: () => import('./features/catalog/CatalogEntry.vue'),
      meta: { title: '谱面广场' },
    },
    {
      path: '/artists',
      component: () => import('./features/artists/ArtistsPage.vue'),
      meta: { title: '社区谱师' },
    },
    {
      path: '/artist',
      component: () => import('./features/artists/ArtistPage.vue'),
      meta: { title: '谱师主页' },
    },
    {
      path: '/chart',
      component: () => import('./features/charts/ChartPage.vue'),
      meta: { title: '谱面详情' },
    },
    {
      path: '/preview',
      component: () => import('./features/charts/PreviewEntry.vue'),
      meta: { title: '在线预览' },
    },
    {
      path: '/announcements',
      component: () => import('./features/community/AnnouncementsPage.vue'),
      meta: { title: '站点公告' },
    },
    {
      path: '/announcement',
      component: () => import('./features/community/AnnouncementPage.vue'),
      meta: { title: '公告详情' },
    },
    {
      path: '/events',
      component: () => import('./features/community/EventsPage.vue'),
      meta: { title: '社区活动' },
    },
    {
      path: '/event',
      component: () => import('./features/community/EventPage.vue'),
      meta: { title: '活动详情' },
    },
    {
      path: '/about',
      component: () => import('./features/community/AboutPage.vue'),
      meta: { title: '关于社区' },
    },
    {
      path: '/friends',
      component: () => import('./features/community/FriendsPage.vue'),
      meta: { title: '友情链接' },
    },
    {
      path: '/sponsors',
      component: () => import('./features/community/SponsorsPage.vue'),
      meta: { title: '赞助者' },
    },
    {
      path: '/settings',
      component: () => import('./features/settings/SettingsPage.vue'),
      meta: { title: '网站设置' },
    },
    {
      path: '/:pathMatch(.*)*',
      component: () => import('./components/NotFoundPage.vue'),
      meta: { title: '页面未找到' },
    },
  ],
  scrollBehavior(to, from, saved) {
    if (to.path === '/admin' && from.path === '/admin' && to.fullPath !== from.fullPath)
      return {
        el: '.admin-workspace',
        top: 80,
        behavior:
          motion.value === 'reduced' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
      };
    if (
      to.path === '/event' &&
      to.hash === '#event-content' &&
      document.getElementById('event-content')
    )
      return { el: '#event-content', top: 10 };
    if (to.hash === '#catalog-search' && document.getElementById('catalog-search'))
      return { el: '#catalog-search', top: 100 };
    if (/^#[a-z][\w-]*$/i.test(to.hash) && document.getElementById(to.hash.slice(1)))
      return { el: to.hash, top: 96 };
    return saved ?? (to.path !== from.path ? { top: 0 } : undefined);
  },
});
void initLanguage().then(() => {
  watchEffect(() => {
    const route = router.currentRoute.value;
    const title =
      route.path === '/preview' && route.query.replay !== undefined
        ? '回放与复盘'
        : String(route.meta.title ?? '页面未找到');
    document.title = `${tr(title)} · OpenSekai Community Web`;
  });
  createApp(App).use(router).mount('#app');
});
