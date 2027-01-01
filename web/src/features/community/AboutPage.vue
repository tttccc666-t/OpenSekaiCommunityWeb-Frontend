<script setup lang="ts">
import { tr } from '../../i18n';

import { vGlassPanel } from '../glass/glassPanel';
import UiLink from '../../components/UiLink.vue';
import sourceUrl from 'virtual:frontend-source';

import AppIcon from '../../components/AppIcon.vue';
import AboutTabs from './AboutTabs.vue';
const features = [
  {
    icon: 'music',
    get title() {
      return tr('分享与发现');
    },
    get body() {
      return tr('上传自制谱、浏览谱面确认图、试听音乐，并通过搜索和热度发现优秀作品。');
    },
  },
  {
    icon: 'users',
    get title() {
      return tr('创作者社区');
    },
    get body() {
      return tr('建立谱师主页，参与主题活动，在评论区交流游玩体验与制谱心得。');
    },
  },
  {
    icon: 'shield',
    get title() {
      return tr('社区治理');
    },
    get body() {
      return tr('通过举报、管理员审核与活动评审维护友善、有序的创作环境。');
    },
  },
];
const technologies = [
  {
    get label() {
      return tr('前端应用');
    },
    items: ['Vue 3', 'TypeScript', 'Vite', 'Vue Router'],
  },
  {
    get label() {
      return tr('界面样式');
    },
    items: ['Tailwind CSS 4', 'daisyUI 5', tr('Glisse · 可选液态玻璃')],
  },
  {
    get label() {
      return tr('玻璃组件运行时');
    },
    items: [tr('React 19 · 按需加载，主应用保留 Vue 3')],
  },
  {
    get label() {
      return tr('后端与数据');
    },
    items: ['PHP', 'SQLite'],
  },
  {
    get label() {
      return tr('媒体存储');
    },
    items: [tr('阿里云 OSS · 私有读写')],
  },
];
const resources = [
  {
    get name() {
      return tr('OpenSekai Community 官网');
    },
    get label() {
      return tr('社区版本官网');
    },
    url: 'https://ojskc.jsoftstudio.top/',
    get description() {
      return tr('应用下载链接、源代码仓库链接与 QQ 交流群组，前往官网查看。');
    },
    icon: 'external',
  },
  {
    name: 'Open Sekai',
    get label() {
      return tr('原版');
    },
    url: 'https://www.bilibili.com/video/BV1f6Vh6pECA/',
    get description() {
      return tr('前往哔哩哔哩视频，下载方式见视频简介');
    },
    icon: 'play',
  },
  {
    name: 'Open Sekai Community',
    get label() {
      return tr('社区版本');
    },
    url: 'https://www.bilibili.com/video/BV1u9Et61E8W',
    get description() {
      return tr('前往哔哩哔哩视频，下载方式见视频简介');
    },
    icon: 'play',
  },
];
</script>
<template>
  <AboutTabs />
  <header class="about-heading">
    <div class="about-emblem"><AppIcon name="music" :size="32" /></div>
    <div>
      <h1>{{ tr('为每一份自制谱，') }}<br />{{ tr('留下一块被发现的地方。') }}</h1>
      <p>{{ tr('Open Sekai Community 是面向 OJSK 谱师与玩家的非官方资源分享社区。') }}</p>
    </div>
  </header>
  <div class="about-features">
    <article v-for="feature in features" :key="feature.title" v-glass-panel class="community-panel">
      <AppIcon :name="feature.icon" :size="24" />
      <h2>{{ feature.title }}</h2>
      <p>{{ feature.body }}</p>
    </article>
  </div>
  <div class="about-site-grid">
    <section
      v-glass-panel
      class="community-panel technology-panel"
      aria-labelledby="site-technology-title"
    >
      <h2 id="site-technology-title">
        <AppIcon name="settings" :size="22" />{{ tr('网站技术栈') }}
      </h2>
      <p class="community-subtitle">{{ tr('以清晰、易维护的结构，持续完善社区体验。') }}</p>
      <dl class="technology-list">
        <div v-for="group in technologies" :key="group.label">
          <dt>{{ group.label }}</dt>
          <dd>{{ group.items.join(' / ') }}</dd>
        </div>
      </dl>
      <div class="frontend-source">
        <UiLink
          class="btn btn-outline"
          href="https://github.com/tttccc666-t/OpenSekaiCommunityWeb-Frontend"
          target="_blank"
          rel="noopener noreferrer"
          >{{ tr('前端仓库') }}<AppIcon name="external" :size="16"
        /></UiLink>
        <a class="btn btn-ghost" :href="sourceUrl" download>
          <AppIcon name="download" :size="16" />{{ tr('本版本源码 · AGPL-3.0') }}
        </a>
      </div>
    </section>
    <aside v-glass-panel class="community-panel webmaster-panel" aria-labelledby="webmaster-title">
      <img
        class="webmaster-symbol webmaster-avatar"
        src="https://avatars.githubusercontent.com/u/189510309?v=4"
        :alt="tr('Fsun_God 的头像')"
        width="56"
        height="56"
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
      />
      <div>
        <p class="webmaster-label">{{ tr('站长') }}</p>
        <h2 id="webmaster-title">Fsun_God</h2>
      </div>
      <div class="webmaster-links">
        <UiLink
          class="btn btn-outline webmaster-link"
          href="https://space.bilibili.com/3546658117781564"
          target="_blank"
          rel="noopener noreferrer"
          referrerpolicy="no-referrer"
          >{{ tr('哔哩哔哩主页') }}<AppIcon name="external" :size="16"
        /></UiLink>
        <UiLink
          class="btn btn-outline webmaster-link"
          href="https://xn--i2r.cc/"
          target="_blank"
          rel="noopener noreferrer"
          referrerpolicy="no-referrer"
          >{{ tr('博客页') }} · 喵.cc<AppIcon name="external" :size="16"
        /></UiLink>
      </div>
    </aside>
  </div>
  <section aria-labelledby="resources-heading">
    <div class="section-heading">
      <div>
        <h2 id="resources-heading">{{ tr('Open Sekai 下载资源') }}</h2>
        <p class="community-subtitle">
          {{ tr('社区版本官网提供下载、仓库与 QQ 交流群入口；视频下载方式见简介。') }}
        </p>
      </div>
    </div>
    <div class="about-resources">
      <a
        v-for="resource in resources"
        :key="resource.url"
        :href="resource.url"
        target="_blank"
        rel="noopener noreferrer"
        referrerpolicy="no-referrer"
        ><span class="resource-icon"><AppIcon :name="resource.icon" :size="22" /></span>
        <div>
          <small>{{ resource.label }}</small>
          <h3>{{ resource.name }}</h3>
          <p>{{ resource.description }}</p>
        </div>
        <AppIcon name="external" :size="18"
      /></a>
    </div>
  </section>
  <section class="community-notice independence">
    <AppIcon name="info" :size="22" />
    <div>
      <h2>{{ tr('独立站点声明') }}</h2>
      <p>
        {{
          tr(
            '本站与 OpenSekai 无任何合作、附属或官方关联，纯属玩家自制谱资源分享站点。站内内容由社区用户自行上传，其权利归各自权利人所有。',
          )
        }}
      </p>
    </div>
  </section>
</template>
<style scoped>
.frontend-source {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
  margin-top: 1rem;
}
.about-heading {
  display: flex;
  gap: 24px;
  align-items: center;
  margin: 36px 0;
}
.about-heading h1 {
  margin: 0 0 18px;
  font-size: clamp(1.5625rem, 3.3vw, 2.375rem);
  line-height: 1.5;
  letter-spacing: -0.02em;
}
.about-heading p {
  margin: 0;
  max-width: 580px;
  line-height: 1.9;
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}
.about-emblem {
  display: grid;
  place-items: center;
  flex: 0 0 76px;
  height: 76px;
  border-radius: 20px;
  background: var(--color-secondary);
  color: var(--color-primary);
}
.about-features {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
  margin-bottom: 40px;
}
.about-features article {
  padding: 24px;
}
.about-features .app-icon {
  color: var(--color-primary);
  margin-bottom: 12px;
}
.about-features h2 {
  margin: 0 0 12px;
}
.about-features p {
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.9;
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}
.about-site-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(230px, 1fr);
  gap: 18px;
  margin-bottom: 40px;
}
.technology-panel h2 {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
}
.technology-panel h2 .app-icon {
  color: var(--color-primary);
}
.technology-list {
  display: grid;
  gap: 0;
  margin: 22px 0 0;
}
.technology-list > div {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  gap: 14px;
  padding-block: 12px;
  border-top: 1px solid var(--color-base-300);
  line-height: 1.7;
  font-size: 0.8125rem;
}
.technology-list dt {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}
.technology-list dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.webmaster-panel {
  display: flex;
  flex-direction: column;
  align-items: start;
  gap: 18px;
  background: color-mix(in srgb, var(--color-primary) 3%, var(--color-base-100));
}
.webmaster-symbol {
  display: grid;
  place-items: center;
  flex: 0 0 48px;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--color-secondary);
  color: var(--color-primary);
}
.webmaster-avatar {
  object-fit: cover;
  aspect-ratio: 1;
  flex-shrink: 0;
}
.webmaster-label {
  margin: 0 0 4px;
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
}
.webmaster-panel h2 {
  margin: 0;
  font-size: 1.5rem;
  overflow-wrap: anywhere;
}
.webmaster-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: auto;
  max-width: 100%;
}
.webmaster-link {
  max-width: 100%;
  white-space: normal;
}
.about-resources {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.about-resources a:first-child {
  grid-column: 1 / -1;
}
.about-resources a {
  display: flex;
  gap: 18px;
  align-items: center;
  background: var(--color-base-100);
  border: 1px solid var(--color-base-300);
  border-radius: 12px;
  padding: 22px;
  transition:
    border-color 0.16s,
    background 0.16s;
}
.about-resources a:hover {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 3%, var(--color-base-100));
}
.about-resources a > div {
  flex: 1;
  min-width: 0;
}
.about-resources h3 {
  margin: 3px 0 6px;
  overflow-wrap: anywhere;
}
.about-resources small,
.about-resources p {
  margin: 0;
  font-size: 0.75rem;
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
}
.resource-icon {
  color: var(--color-primary);
}
.independence {
  margin-top: 28px;
}
.independence h2 {
  margin: 0 0 6px;
  font-size: 0.9375rem;
}
.independence p {
  margin: 0;
}
@media (max-width: 700px) {
  .about-site-grid,
  .about-resources {
    grid-template-columns: 1fr;
  }
  .webmaster-panel {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr);
    align-items: center;
    gap: 16px;
  }
  .webmaster-links {
    grid-column: 1 / -1;
    width: fit-content;
    margin-top: 0;
  }
  .about-features {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .about-heading {
    align-items: start;
    gap: 16px;
  }
  .about-emblem {
    flex-basis: 48px;
    height: 48px;
    border-radius: 14px;
  }
}
@media (max-width: 400px) {
  .technology-list > div {
    grid-template-columns: 1fr;
    gap: 3px;
  }
  .about-emblem {
    display: none;
  }
  .about-resources a {
    gap: 12px;
    padding: 18px;
  }
}
</style>
