<script setup lang="ts">
import { onMounted } from 'vue';
import { tr } from '../../i18n';
import AppIcon from '../../components/AppIcon.vue';
import { markReleaseRead } from './releases';
onMounted(markReleaseRead);
</script>
<template>
  <ol class="release-timeline">
    <li>
      <time datetime="2026-12-31">2026.12.31</time>
      <h2>{{ tr('手感相似') }} · {{ tr('踩音检查') }} · {{ tr('工单') }}</h2>
      <p>{{ tr('谱面详情直接展示「手感相似」，可找纵连更少、节奏相近或低一级的谱面。') }}</p>
      <p>
        <RouterLink to="/settings#appearance">{{ tr('新年主题') }}</RouterLink>
        ·
        {{
          tr('元旦、春节自动换色。每天首次进广场必有拜年彩蛋，浏览时每次点击还有 20% 概率触发。')
        }}
      </p>
      <p>
        {{ tr('踩音检查可查看分段偏差，结果在当前浏览器保留 14 天。已提交的工单也能补充说明。') }}
      </p>
      <RouterLink to="/">{{ tr('谱面广场') }} <AppIcon name="arrow" :size="16" /></RouterLink>
    </li>
    <li>
      <time datetime="2026-12-29">2026.12.29</time>
      <h2>{{ tr('踩音检查') }} · {{ tr('活动曲目素材') }}</h2>
      <p>{{ tr('上传时自动比对音符和音频，可确认偏差后继续，或去制谱器校准。') }}</p>
      <p>{{ tr('限定曲目活动可试听、下载指定素材，也可以带入投稿或自备。') }}</p>
      <RouterLink to="/tools?tab=analysis"
        >{{ tr('检查踩音') }} <AppIcon name="arrow" :size="16"
      /></RouterLink>
    </li>
    <li>
      <time datetime="2026-12-27">2026.12.27</time>
      <h2>{{ tr('Sonolus 回放与单谱排行榜') }}</h2>
      <p>{{ tr('提交时默认私存回放，可取消。最多保留最近 50 局，旧成绩无法补录。') }}</p>
      <p>
        {{
          tr(
            '展开成绩即可逐帧复盘，查看触摸轨迹和判定偏差，点击失误跳转，设置 A/B 循环，也可在 Sonolus 打开。',
          )
        }}
      </p>
      <p>{{ tr('上榜需在提交时主动勾选。发评论可以附上自己的成绩，回放链接另选。') }}</p>
      <RouterLink to="/account#sonolus"
        >{{ tr('查看我的成绩') }} <AppIcon name="arrow" :size="16"
      /></RouterLink>
    </li>
    <li>
      <time datetime="2026-12-27">2026.12.27</time>
      <h2>{{ tr('Sonolus 成绩与 Rating') }}</h2>
      <p>
        {{
          tr(
            '绑定并认证后，从社区服务器游玩。结算时打开「回放 → 创建 → 下一步」，按提示提交，回到「我的」查看 B30、B50 和最近成绩。',
          )
        }}
      </p>
      <p>{{ tr('成绩明细仅自己可见。谱师主页与评论默认展示 Rating，可在「我的成绩」关闭。') }}</p>
      <RouterLink to="/account#sonolus"
        >{{ tr('查看我的成绩') }} <AppIcon name="arrow" :size="16"
      /></RouterLink>
    </li>
    <li>
      <time datetime="2026-12-27">2026.12.27</time>
      <h2>{{ tr('协作制谱与 AI 助手') }}</h2>
      <p>
        {{
          tr('邀请好友进入同一张谱面，实时查看落键、跟随视角或聊天。也可以用 MCP 配对 AI 助手。')
        }}
      </p>
      <RouterLink to="/tools?editor=1"
        >{{ tr('打开制谱器') }} <AppIcon name="arrow" :size="16"
      /></RouterLink>
      <a href="https://mcp.opensekai.com/" target="_blank" rel="noopener noreferrer"
        >{{ tr('接入 AI') }} <AppIcon name="external" :size="16"
      /></a>
    </li>
    <li>
      <time datetime="2026-12-26">2026.12.26</time>
      <h2>{{ tr('谱面分析与 Sonolus 游玩') }}</h2>
      <p>
        {{
          tr('预测谱面定数，检查难点与双色手序。上架区公开谱面默认同步到 Sonolus，谱师可自行关闭。')
        }}
      </p>
      <p>{{ tr('服务器地址') }} <code>sonolus.opensekai.com</code></p>
      <RouterLink to="/tools?tab=analysis"
        >{{ tr('谱面分析') }} <AppIcon name="arrow" :size="16"
      /></RouterLink>
      <a href="sonolus://sonolus.opensekai.com"
        >{{ tr('打开 Sonolus') }} <AppIcon name="external" :size="16"
      /></a>
    </li>
    <li>
      <time datetime="2026-12-20">2026.12.20</time>
      <h2>{{ tr('自动踩音与实录曲校准') }}</h2>
      <p>
        {{ tr('支持固定节拍和实录曲，识别逐拍变速后可以拖动拍线校准。制谱器内也可直接使用。') }}
      </p>
      <RouterLink to="/tools">{{ tr('自动踩音') }} <AppIcon name="arrow" :size="16" /></RouterLink>
    </li>
  </ol>
  <small>{{
    tr('创作工具按日统计成功操作次数与登录人数，不采集谱面、音频、聊天或房间码。')
  }}</small>
</template>
<style scoped>
.release-timeline {
  padding: 0;
  margin: 1rem 0.6rem 1.5rem;
  list-style: none;
  max-width: 58rem;
  overflow-wrap: anywhere;
}
.release-timeline li {
  position: relative;
  padding: 0 0.2rem 2rem clamp(1.35rem, 3vw, 2rem);
}
.release-timeline li:last-child {
  padding-bottom: 0.5rem;
}
.release-timeline li:before,
.release-timeline li:after {
  content: '';
  position: absolute;
  background: var(--color-primary);
}
.release-timeline li:before {
  inset: 1rem auto 0 -1px;
  width: 2px;
  opacity: 0.64;
}
.release-timeline li:not(:last-child):before {
  bottom: -0.35rem;
}
.release-timeline li:after {
  top: 0.28rem;
  left: -0.47rem;
  width: 0.94rem;
  height: 0.94rem;
  border: 2.5px solid var(--color-primary);
  border-radius: 50%;
  background: transparent;
}
.release-timeline li:first-child:after {
  background: var(--color-primary);
  box-shadow: 0 0 0 5px color-mix(in srgb, var(--color-primary) 13%, transparent);
}
.release-timeline time,
.release-timeline a {
  color: color-mix(in srgb, var(--color-primary) 82%, var(--color-base-content));
  font-weight: 670;
  font-size: 0.93rem;
}
.release-timeline time {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
}
.release-timeline a {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  margin: 0.45rem 1.4rem 0 0;
  min-height: 36px;
}
.release-timeline a:hover {
  text-decoration: underline;
}
.release-timeline h2 {
  font-size: clamp(1.18rem, 2.25vw, 1.5rem);
  line-height: 1.5;
  margin: 0.3rem 0 0.48rem;
  font-weight: 750;
}
.release-timeline p {
  line-height: 1.8;
  font-size: 1rem;
  opacity: 0.84;
}
small {
  display: block;
  line-height: 1.65;
  margin-inline-start: 2rem;
  opacity: 0.72;
}
</style>
