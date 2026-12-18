# OJSK Website 纵向谱面预览：源码与许可

本目录随 v58 网站补丁发布，修改日期为 **2026-11-01**。这里提供浏览器接收到的谱面解析器、适配层、绘制器的对应源码、构建方法和原始资源；不是只提供压缩后的产物。

v60 起，页面的源码下载为完整 [源码 ZIP](../../score58-source-v60.zip)，而不是本说明文件。解压后从包根目录的 `README.md` 开始；目录保留 `assets/score58/` 和 `tests/`，便于直接执行下面的构建/测试命令。

## 上游和随附原件

- 上游项目：[watagashi-uni / Uni-PJSK-Viewer-Frontend](https://github.com/watagashi-uni/Uni-PJSK-Viewer-Frontend)。
- 本次直接来源：用户提供的 `opensekaiimage/dist-package/renderer/source/sekai-sus2img/` 和 `renderer/static/notes_new/custom01/`，并非未经核实地从上游最新分支替换。具体 revision 未由附件提供。
- [customScoreJson.ts](upstream/customScoreJson.ts)、[model.ts](upstream/model.ts)、[fraction.ts](upstream/fraction.ts) 按原样保留；浏览器模型由它们和本适配层构建。
- [renderer.ts](upstream/renderer.ts) 按原样保留以供核对原始渲染语义；新 Canvas 模块不执行该 SVG/确认图渲染器。
- [custom01 贴图](../skins/custom01/) 保留 36 个原始 PNG。贴图不是随机或占位音符；每个音符由真实 `score.json` 解析结果决定。
- [原件 SHA-256 清单](upstream-integrity.json) 固定了随附件复制的源码、许可证、贴图内容；离线回归会校验，无需访问原用户电脑路径。

## 许可

保留随附件提供的完整 [GNU General Public License v3](../LICENSE.txt)。该实际许可证文件及上述上游仓库的 `LICENSE` 为 **GPL v3，不是 AGPL**；附件说明文字中的不同标注不替代实际许可证文本。保留上游原文件内容和所有现有著作权/许可说明。

新增适配层、绘制器及构建脚本以 GPL-3.0 发布；分发本组件时，须同时保留许可证、来源说明、对应源码和构建所需文件。不得仅部署 `score-model.js` 后隐藏这里的对应源码。站点其他内容是否构成组合作品应按实际分发情况单独评估；本说明不声称改变任何第三方资源的权利归属。

## 新增和修改部分

- [score-model.ts](score-model.ts)：输入上限/有效性校验、连接循环检测，调用原始解析器；12 道平面几何、时间索引、长条区间索引和可见窗口查询。默认补齐缺少的 tick=0 BPM 120 / 4 拍事件，不覆盖真实起点事件。
- [vertical-preview.js](../vertical-preview.js)：未经压缩的原始浏览器 Canvas 源码，局部贴图切片、12 道暗色轨道、长条/曲线、滑键/关键键/擦键/装饰、滚动/拖动/键盘、尺寸和生命周期管理。
- [score-model.js](../score-model.js)：未压缩 ES module 构建产物，可直接部署，无需浏览器/服务器安装 npm 包。
- [build.mjs](build.mjs) 和 [package.json](../package.json)：可重复构建的入口和固定构建依赖版本。

## 构建和测试

需要支持 ES2020 的 Node.js 和 esbuild **0.27.4**。构建命令（项目根目录）：

```sh
node assets/score58/source/build.mjs
node --check assets/score58/vertical-preview.js
node tests/score58.mjs
```

若构建机未安装 esbuild，可先在 `assets/score58/` 执行 `npm install --ignore-scripts`；生产站点不需要执行安装或构建。`build.mjs` 仅从此目录的可见源码生成 `score-model.js`，不读取任何密钥、数据库或附件外部目录。

源码 ZIP 内另带 `tests/score58.mjs` 和 `tests/score58-fixture.mjs`，但不会把测试脚本作为网站公开入口部署。后者仅为可复现回归数据，**不会作为正式页面的假谱面数据**。回归验证时间/拍号、连接/特殊音符、恶意/无效数据、100000 音符边界、绘制命令和销毁/中止等生命周期；实际浏览器视觉和媒体播放需另行验收。

## 使用接口

```js
import {mountVerticalPreview} from '/assets/score58/vertical-preview.js';

const preview = mountVerticalPreview(host, scoreJson, {
  secondsAhead: 4,
  signal: abortController.signal,
  onSeek(chartSeconds) {
    audio.currentTime = fillerSec + chartSeconds;
  }
});

// 播放器提供时钟；此模块从不再添加 fillerSec。
preview.setTime(Math.max(0, audio.currentTime - fillerSec));
preview.setWindow(6);
preview.destroy();
```

容器必须给出高度（推荐至少 240px）。返回 `duration` 为最后一个解析音符时间，而非音频总时长；`noteCount` 为有效原始 JSON 音符数量，不是游戏 combo 数；`warnings` 包含被跳过的坏记录/不完整连接。

`setTime` 仅合并调度一次重绘，不自行推进音频或开常驻循环。用户开启“减少动态效果”时，外部播放时钟改为每 0.25 秒最多重绘一次；手动浏览仍即时响应。可显式传入 `respectReducedMotion: false` 禁用此降动效策略。

## 设计边界

这是**纯纵向、平面 12 道**时间轴，不是透视 3D 游戏模拟器。BPM/拍号决定真实时间；滚速变化作为标记显示，不扭曲平面时间轴。数据来自传入的真实 `MusicScoreEventDataList` / `NoteList`；浏览器本地 Canvas 绘制，不请求服务端 PNG、截图或第三方图片渲染接口。

文本输入最多 8 MiB；最多 100000 个原始音符、10000 个事件，音符时间不超过 24 小时。对象输入按数量/数值做边界校验，字节上限须由调用方读取响应时同时执行。每帧最多 8000 音符 / 4000 长条区间 / 200 网格/滚速标记，超密片段会显示说明，而不是尝试无限制绘制。画布每边最多 2048 像素，DPR 最多 2；不生成整首超长巨型 Canvas。

初次解析仍为同步，极大谱面在低性能设备上会短暂占用主线程；AbortSignal 在挂载前/后有效，不能抢占已开始的同步 JavaScript。调用方应限制响应大小、提供加载状态和选曲取消，并在换曲/离开页面时调用 `destroy()`。滚轮、单指拖动和键盘能检查不同时间位置；不替代游戏判定、音效、视频或完整播放引擎。
