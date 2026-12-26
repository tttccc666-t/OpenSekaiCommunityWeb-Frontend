# OpenSekai Community Web · 前端

[OpenSekai Community Web](https://opensekai.com/) 是面向自制谱玩家和谱师的非官方资源分享网站。这里发布的是 **Vue 3 网站前端**，不是 OpenSekai 游戏客户端，也不包含服务端、私有仓库历史或用户上传的内容。

## 开始开发

使用 Node.js 24 和 npm，在仓库根目录执行：

```sh
npm ci --ignore-scripts
npm run dev
```

打开 Vite 提示的本地地址（路径为 `/next/`）。[制谱工具](web/src/features/tools/)支持在浏览器中使用示例音频体验自动踩音和音频补白。需要社区数据、登录和上传的页面依赖独立的 `/web-api/` 服务，前端构建本身不需要服务器密钥或数据库。

## 在线制谱与 AI 协作

[制谱器](https://opensekai.com/tools?editor=1)中的「协作 → AI 协作」可与 [OpenSekai MCP](https://mcp.opensekai.com/) 配对，允许指定客户端查看时间轴、编辑或请求在本地执行分析。只授权你信任的客户端；展示的名称和图标不是认证标识。制谱时可跟随头像观看，正式投稿仍需使用者自己确认，AI 署名也可关闭。

- [安装提示词](https://mcp.opensekai.com/prompt.txt) · [接入文档](https://mcp.opensekai.com/connect.md) · [制谱 Skill](https://mcp.opensekai.com/SKILL.md)
- 仓库附带纯前端回放和定数分析的回归用例。执行 `npm run check` 可检查格式和类型、运行这些测试并构建。测试与格式规则不参与对应源码包的生成。

## 构建与核验

```sh
npm run typecheck
npm run build
node scripts/frontend-source.mjs --check
```

产物位于 `web/dist/`。源码包由 Vite 构建时生成；网站「关于」页可下载与当前运行版本对应的 ZIP。仓库内的 [构建说明](SOURCE-README.md) 与 [输入文件摘要](FRONTEND-SOURCE-MANIFEST.json) 来自对应源码包。此快照不提供全站测试和部署脚本。不要把私有 API、访问令牌或用户数据提交到这里。

## 许可

- Agent 品牌图标来自 [Lobe Icons](https://github.com/lobehub/lobe-icons)（MIT），用于辨识客户端，不表示任何官方合作关系。

- 本站自有前端代码按 [GNU AGPL-3.0-only](LICENSE) 发布，不提供担保。修改并通过网络提供服务时，请保留向用户提供该运行版本完整对应源码的入口。
- [纵向谱面渲染器](web/src/features/game/vendor/source/README.md) 保留原有 [GPLv3](web/src/features/game/vendor/LICENSE.txt) 及来源记录。音符贴图等资源不因本仓库的许可证而重新授权。
- [踩音引擎及其上游声明](web/src/features/tools/engine/NOTICE.txt)、[音频编解码器声明](web/src/features/tools/audioFiller-NOTICES.txt)、[Noto Sans CJK 字体许可](web/src/assets/fonts/OFL.txt) 和第三方依赖的原有许可继续适用。

本仓库的许可不涵盖网站后端、游戏客户端、用户上传的谱面、曲绘、音频或视频。
