<div align="center">

# DSH Chat Smooth

**为 DeepSeekRuntime 的对话区加上逐字符淡入、平滑跟随与消息飞入的动效插件。**

> 让答案像被写出来，而不是被贴上来。

源自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 的会话区动效，
并借鉴 [Laplace-bit/dsh-smooth-stream](https://github.com/Laplace-bit/dsh-smooth-stream) 的揭示与跟随引擎。详见 [鸣谢](#鸣谢)。

[![version](https://img.shields.io/badge/version-0.3.5--ci.10-D97757?style=flat&label=version)](package.json)
[![dsh](https://img.shields.io/badge/dsh-%E2%89%A50.3.0--alpha.1-08C?style=flat&label=dsh)](package.json)
[![platform](https://img.shields.io/badge/platform-web-blue?style=flat&label=platform)](#安装)
[![license](https://img.shields.io/badge/license-MIT-green?style=flat&label=license)](LICENSE)

</div>

## 动效

下面八项是动效，第九项是主题；另有全局 Claude 字体、Antigravity 底栏输入框外观、水波纹字符背景、公式渲染缓存、侧栏悬停预览拦截、两项性能助手，以及五项实验性优化（媒体按需加载、后台休眠、宿主样式失效修补、轻量护航离屏、流窗口裁剪）见「设置」。动效只作用在宿主 DOM 上，不接管 React 树；流窗口裁剪只在前端折叠过大的显示载荷，不改落盘日志与模型上下文。

| 动效 | 做什么 | 实现要点 |
| --- | --- | --- |
| 逐字符淡入 `chat-reveal` | 新到的字符从无色渐显到自己的颜色 | CSS `::highlight()` + `StaticRange`，16 档；档位与字符颜色都由样式表给出，脚本只换 range。到达节奏取 1.5s 滑动窗口平均并保留约 0.55s 的队列缓冲（观察到更长间隔时自适应升到最多 1.2s）；低于一字符／帧时按小数额度均匀推进，短停顿按原节奏消耗缓冲，队列排空重置帧预算 |
| 平滑跟随 `chat-follow` | 内容增长时列不硬跳，而是滑过去 | WAAPI 在合成层给整列做 `translateY` 滑动（replace 模式，时长取到达间隔、上限 240ms），同帧给等待行与吸顶思考标题做反向动画抵消；滑动路径不写滚动位置。高吞吐密集增长（平滑间隔 ≤40ms 连续两次）时停用整列动画、由宿主直接跟随，单次停顿 ≥100ms 或连续两次慢增长后恢复 |
| 折叠 `fold` | 运行命令／编辑／上下文注入／思考 四类行展开与收起 | 展开与折叠按可见位移的平方根缩放 120–200ms `ease-out` 高度动画（至少露出 400px 的正文保持 200ms 上限）；动画对象是 body 而非被 `contain:size` 钉死的外层 root，期间在对话滚动容器上挂起原生 `overflow-anchor`；播完即 `cancel`，不常驻 `fill`；打开途中再次点击从已绘制高度直接起一段收起动画，不取消仍在进行的展开动画 |
| 消息飞入 `chat-send` | 发送时输入卡的一份副本飞入对话区 | 快照 → 形变 → 飞行三段，落点是宿主行的真实盒子 |
| 等待行扫光 `chat-wait` | 运行中的状态行：loader、文案、时钟、扫光带 | loader 为六态 corner-dots 合成动画，按活动在 search/write/read/code/think/default 间以 hub 过渡切换；每态循环关键帧只预计算并缓存一次，交给 WAAPI 在合成器播放，没有每帧重算；扫光是一道渐变遮罩，随状态行吸顶 |
| 跟随光标 `caret` | 输入框里绘制一个跟随插入点的光标 | 由内容镜像测量位置，输入法组合期间不动 |
| 行淡入 `chat-rise` | 过程组、调用里新到的行淡入 | 行被宿主卸载时补一段离场，避免下方的行跳一格 |
| 成员行入场 `member-enter` | 运行命令／编辑／上下文注入／思考 出现时淡入 | 只动 `opacity`：运行中的状态行本身是跟随引擎写 `transform` 的那一行，两者不能抢同一属性 |
| 代码块与表格主题 `md-theme` | 围栏与表格的圆角、边框、留白 | `overflow: clip` 让圆角真正裁掉表头底色；它是主题不是动效，减弱动效时仍然保留 |

另有一处不属于动效的兜底：**尾部恢复**。宿主在回答结束时替换滚动容器，新容器从零开始，本插件等待宿主自己的滚动或后备定时器，并在高度稳定两帧后把读者放回原来的位置——只在「读者原本就在末尾」时动手。等待期间不逐帧轮询。

跟随系统 `prefers-reduced-motion`：开启后所有动效停止，主题保留。

两项性能助手各自独立开关（`longChatRender`、`sessionListGate`，默认开），不受 `prefers-reduced-motion` 影响，可用 `__DSH_CHAT_SMOOTH__.set({ longChatRender: false })` 关闭；`__DSH_CHAT_SMOOTH__.extras()` 返回当前生效的助手。另有从社区插件移植并按 0.3.0-rc.3 / rc.4 / rc.5 适配的五个实验性助手：`lazyMedia`（媒体按需加载）、`backgroundSleep`（后台休眠）、`cssDefuse`（宿主样式失效修补）、`lightGuardCss`（轻量护航离屏）与 `streamTrim`（流窗口裁剪），各自由同名开关或对应测试开关门控。

## 全局 Claude 字体

`claudeFont` 默认开启，把上游 Claude 的三套角色字体带到整个界面：界面用 Claude 无衬线、对话正文用衬线、代码用等宽。字体栈与 `@font-face` 规则来自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style)；上游随包分发的 Inter、Noto Serif、JetBrains Mono 及其西里尔字形按 SIL OFL 1.1 放在 `fonts/`（见 [fonts/OFL.txt](fonts/OFL.txt)）。

Anthropic Sans / Serif / Mono 不随本插件分发：它们是 Anthropic 的个人使用字体，不在 MIT 范围内。若你自己有这些字体文件，把 `AnthropicSansWebText.ttf`、`AnthropicSerifWebText.ttf`、`AnthropicMonoWeb.ttf` 放进 `$DSH_HOME/dsh-claude-style/fonts/`（或 `$DSH_HOME/dsh-chat-smooth/fonts/`），宿主只报告实际存在的文件，浏览器再声明对应 `@font-face`；没有时自动回落到随包的近似字体与系统中文字体。

适配 DeepSeekRuntime **0.3.0-rc.3 / 0.3.0-rc.4 / 0.3.0-rc.5**：聊天列为 `[data-chat-flow]`，其顶层行带 `[data-chat-flow-key]`（或位于 `[data-slot="conversation.chat.flow"]` 槽位锚点内）；会话列表 store 为 `sessions.list` 的 `{ ids, byId, phase, projectionsBySession }` 快照，行字段为 `SessionSummary`。rc.3 在思考摘要与运行行里加了嵌套的 `data-streaming` 与 TextShimmer 装饰副本（揭示引擎只认最外层容器、跳过 `aria-hidden`/`inert` 副本），并在「下次发送时收起」下由宿主用 `[data-chat-motion]` 管理折叠过渡（本插件的逐行钉高、成员行淡入与行离场只在宿主真正折叠/揭示的那一行让位；列上的空作用域不会关掉长对话助手）。rc.4 的 bash 执行与回放允许调用省略 `description`（模型 schema 仍要求），rc.5 对 `pwsh` 同样接受执行期省略、模型 schema 仍要求；等待行的精确文案此时回退到 `command` 首行并保留原大小写，有 `description` 时仍优先用它。rc.5 同时让超时后转入后台任务的前台 shell 结果保持通用展示，本插件只读工具调用参数与运行状态，不受该终端卡片展示变化影响。rc.3/rc.4/rc.5 其余本插件读取的 DOM 属性、设置/插槽契约与 `SessionEventStream` 形状一致；rc.5 源码核对以 GitHub 标签 `dsh-v0.3.0-rc.5`（`42235f12`）为准。

## Antigravity 底栏输入框外观

`antigravityComposer` 默认开启，只取 [DawnFz/dsh-antigravity-theme](https://github.com/DawnFz/dsh-antigravity-theme)（v1.0.10，MIT）的底栏输入框部分：18px 双线托底卡片、欢迎页底部托盘与工作区行、36px 圆角附件条与浮动删除钮、工具栏顺序（`+` → 模型 → 左插件 → Plan；右插件 → 权限 → 语音 → 发送／停止）以及黑白反色发送键与珊瑚红停止键。

它不搬主题的其余界面，也不带上游自有的浅／深配色：表面、边框、阴影、焦点环、按钮对比、禁用与错误色全部映射到宿主 `--dsw-alias-*`、`--dsw-elevation-*` 与 `--dsw-focus-ring-color` 语义 token，跟随 DSH 浅色、深色及宿主主题覆盖。规则只作用在 `body[data-dsh-motion-smooth][data-dsh-motion-ag-composer]` 下，不碰嵌入式会话；关闭开关立即移除样式节点与 body 标记，回到宿主原样。它属于外观而不是动效，不受「减少动态效果」关闭；系统要求减少动态效果时只停它自己的过渡。

## 水波纹字符背景

`rippleBackground` 默认开启，从 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 的 `home-ripple` 功能迁入：代码字体的数字与字母铺成 7×15px 的字符网格，在缓慢漂移的云层下每半秒换一批字符，只在云层较薄处隐约可见。在页面按下鼠标或触摸，从落点向外荡开由阻尼波动方程驱动的波纹，波前把字符染成链接蓝，波后留下灰色余辉并逐渐消退。

上游只在 hero 新会话页挂载；本插件把画布挂到可见的主对话内容容器 `[data-conversation-content][data-conversation-variant="main"]`，因此**新会话页与正在对话的页面都会生效**，嵌入式会话不受影响。画布在内容之下、不拦截指针，字符与云层用 WebGL2 绘制，优先使用 `--dsh-claude-font-code`（Claude 字体关闭时回落到等宽字体）。字符色与波前色映射到宿主 `--dsw-alias-label-secondary` 与 `--dsw-alias-link`，随浅／深主题切换。

为保护正文可读性，画布与内容之间多了一层磨砂玻璃：`backdrop-filter: blur(3px)` 柔化后面的字符，再叠 20% 的 `--dsw-alias-bg-base` 底色；这层由脚本随画布一起挂载与移除，不接收指针事件。系统或设置要求减少动态效果时，背景仍保留但波纹静止、不再触发点击水波；页面隐藏时暂停帧与字符计时，关闭 `rippleBackground` 立即移除画布、模糊层与标记。

## 公式渲染缓存

`lib/render-perf.js` 从 [wendou-chen/dsh-render-perf](https://github.com/wendou-chen/dsh-render-perf)（v0.1.0，MIT）移植公式渲染缓存思路，并适配 rc.3 / rc.4 / rc.5：公式 React 渲染器现在位于 `@deepseek-ai/dsh-client-ui-primitives/lib/client.js`，经 client-modules 的 `/plugins/` 组合包响应发送（rc.3 / rc.4 / rc.5 同一路径）。宿主半边包装 `clientModules.fetchBundle`，只在涉及该包的 JavaScript 响应里为 `renderTexToReact` 加缓存：键为 `displayMode` 与 LaTeX 源码，命中时直接复用已建好的 React 元素数组，跳过 KaTeX 编译、`DOMParser` 解析与逐节点映射；LRU 上限 20000 条。

补丁只在内存中改写响应，不修改磁盘文件；收到的组合包响应改成 `cache-control: no-store`，并把可读取的统计写到 `globalThis.__DSH_MOTION_MATH_CACHE__`（`hits` / `misses` / `evictions`）。锚点不匹配或补丁失败就原样返回原字节，卸载时恢复原来的 `fetchBundle`。更新后浏览器可能还缓存着旧的不可变组合包，请做一次硬刷新（Ctrl+Shift+R）或重启 DSH。

## 侧栏悬停预览拦截

`hoverPreviewGuard` 默认开启，从 [liyolin/dsh-we-scroll-guard](https://github.com/liyolin/dsh-we-scroll-guard)（v0.2.0，MIT）迁入悬停卡片防护：rc.3 / rc.4 / rc.5 的 `HoverCard` 在侧栏行上由 React `onPointerEnter` 打开，卡片出现后会反复测量几何。本插件在 document 捕获阶段拦截侧栏 `[data-row-key]` 行内的 `pointerover`，不再让 `HoverCard` 打开；触摸、输入框／可编辑区、点击、键盘聚焦与 CSS `:hover` 均不受影响。关闭 `hoverPreviewGuard` 或卸载会摘掉监听并恢复预览，`__DSH_CHAT_SMOOTH_HOVER_GUARD__.blocked()` 可查看拦截次数。

## 设置

DSH 设置侧栏里的「对话动效」页列出全部开关：六项对话动效、逐字符淡入与等待行等分组，外观分组的 `claudeFont`（全局 Claude 字体）、`antigravityComposer`（Antigravity 底栏输入框外观）与 `rippleBackground`（水波纹字符背景），性能组另含 `hoverPreviewGuard`（侧栏悬停预览拦截），助手 `longChatRender` / `sessionListGate`，以及测试性优化组：`testPerfBoost`（`9416233`）、`testRenderPerf`（`aa84736`）、`testLazyMedia`（媒体按需加载，合并 qingzhou M6 与 perf-doctor lazyMedia）、`testBackgroundSleep`（后台休眠，合并 qingzhou deep sleep 与 perf-doctor pauseHidden）、`cssDefuse`（宿主 CSS 失效修补，dsh-perf-freeze）、`lightGuardCss`（轻量护航离屏）、`streamTrim`（流窗口裁剪）。测试组关闭时，对应的优化不会启动，即使下面的功能开关仍打开。改动先进入草稿，点「保存设置」才写入；保存后请自己刷新界面使其生效。页面也提供「恢复默认」和当前助手状态。设置页下方还有「性能维护」区：立即体检、预览/执行冷归档、查看/还原已归档会话。

也可以在页面句柄里临时切换：

```js
__DSH_CHAT_SMOOTH__.set({ rowFade: false, testRenderPerf: false })
```

## 安装

需要 DeepSeekRuntime `>= 0.3.0-alpha.1 < 0.4.0-0`。本仓库以 `link:` 方式装进 profile：

```bash
# profile 名跟随你的安装（web 或 desktop），路径指向本仓库根目录
dsh plugin --profile desktop add link:<仓库绝对路径>
```

改完源码必须重新构建，再让宿主重新组合（刷新页面，或把该行禁用再启用）：

```bash
npm install
npm run build          # 产出 client.js（浏览器半边）与 vendor/bundle.js
```

公式渲染缓存在宿主启动时包装 `clientModules.fetchBundle`；更新到包含它的版本后请重启 DSH（或重载宿主插件），再做一次硬刷新（Ctrl+Shift+R）。客户端设置改动仍按设置页提示刷新即可。

## 结构

以下路径相对仓库根：

```
src/                   浏览器半边：本插件自己的动效
  70-reveal-scan.js    文本索引、扫描、视口裁剪
  71-reveal.js         揭示的帧循环与高亮注册
  80-83-send-*.js      消息飞入：快照、形变、飞行
  84-fold.js           折叠
  85-md-theme.js       代码块与表格主题
  87-tail-restore.js   滚动容器被替换后的尾部恢复
  88-member-enter.js   成员行入场
  89-session-gate.js   会话列表节流
  90-install.js        装配与开关
  91-settings.js       DSH 设置侧栏页面与测试性优化门控
  92-lazy-media.js     媒体按需加载（实验）
  93-background-sleep.js 后台休眠（实验）
  94-css-defuse.js     宿主 CSS 失效修补（实验）
  95-light-guard-css.js 离屏渲染规则（实验）
  96-stream-trim.js     流窗口裁剪（实验）
  97-maintenance.js     性能维护面板（体检与冷归档）
  98-claude-font.js     全局 Claude 字体与可选 Anthropic 字体加载
  99-antigravity-composer.js  Antigravity 底栏输入框外观（DSH 主题 token 适配）
  100-hover-guard.js   侧栏悬停预览拦截（HoverCard 防反复测量）
vendor/src/            从上游移植的特性（见「鸣谢」）
  features/            caret、chat-follow、chat-rise、chat-wait、home-ripple
  engine/              帧管线、总线、弹簧、滚动所有权
scripts/               构建与校验
index.js               宿主半边入口：转发到 lib/host.js
lib/                   宿主端：体检扫描、冷归档、路由与公式渲染缓存
  render-perf.js        公式渲染缓存响应改写（clientModules.fetchBundle）
fonts/                 随包分发的 OFL 字体与许可
```

浏览器半边的产物是一个 `factory(require)` 闭包，片段之间共享作用域、不各自成为模块；`vendor/bundle.js` 由 esbuild 单独打包后内联在它前面。

## 校验

在仓库根目录下运行：

```bash
npm run check     # 解析两个产物，不落盘
npm run verify    # 揭示、尾部恢复、流式到达、密集流、性能助手与设置页、底栏外观、水波纹样式、悬停预览拦截、公式缓存、偏好重载、rc.3/rc.4/rc.5 契约（含 corner-dots 与 chat-follow 栈测量）、宿主冷归档/体检与字体路由检查
npm run smoke     # 客户端装配、设置页注册与卸载冒烟
npm run bench     # 文本索引重建 vs 复用的耗时对比
```

`.debug/` 下是一次性的探针脚本：用无头浏览器复现宿主 DOM 结构，加载真实产物测行为。它们不入库。

## 文档

| 文档 | 说明 |
| --- | --- |
| [docs/DETAIL.md](docs/DETAIL.md) | 插件详情页文案 |
| [docs/devlog.md](docs/devlog.md) | 逐轮改动记录：改了什么、为什么、怎么验证的 |
| [vendor/NOTICE.md](vendor/NOTICE.md) | 移植来源的逐文件对照，以及移植时的改动 |

## 许可

本项目以 [MIT License](LICENSE) 授权，Copyright (c) 2026 ybtou。

从 `dsh-claude-style`（MIT）移植的代码沿用其 MIT 许可，逐文件对照与上游声明见 [vendor/NOTICE.md](vendor/NOTICE.md) 与 [vendor/LICENSE](vendor/LICENSE)。

## 鸣谢

这个插件是站在两个项目肩上的二次创作：一个给了它身体，一个给了它呼吸。

### [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) —— 本插件的来源

DeepSeekRuntime 的 Claude Code 风格主题插件（MIT；其中钠渲染引擎为 PolyForm Shield 1.0.0，本插件未使用该引擎）。本仓库的会话区特性是从它抽离出来的：**揭示、折叠、跟随、发送飞入、光标、等待行、行淡入**，以及它们依赖的 `engine/` 基础设施（帧管线、总线、滚动所有权、皮肤挂载），都来自该项目，按本插件的作用域改写（`@dsh-claude-style/*` → `@dsh-smooth-chat/*`、页面印章改为 `data-dsh-smooth-chat`，与主题包同页时两套规则互不干扰）。逐文件对照与移植时的改动见 [vendor/NOTICE.md](vendor/NOTICE.md)。

上游自身也注明了它的来源：对话区的增强动效改自 [alm-allen/dsh-chat-ux](https://github.com/alm-allen/dsh-chat-ux)（MIT）。

### 同一上游的全局 Claude 字体

`src/98-claude-font.js` 与 `fonts/` 来自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 的 `theme/typography.css`、`contracts/typeface.ts` 与 `contracts/webfonts.ts`：界面无衬线、对话正文衬线、代码等宽三套字体栈，以及随包分发的 Inter / Noto Serif / JetBrains Mono 与西里尔字形（SIL OFL 1.1，许可原文见 `fonts/OFL.txt`）。Anthropic Sans / Serif / Mono 属于 Anthropic 的个人使用字体，上游不随 npm 包分发，本插件同样不打包；只有读者在 `$DSH_HOME/dsh-claude-style/fonts/`（或 `$DSH_HOME/dsh-chat-smooth/fonts/`）放入自己的副本时，宿主才报告并开放对应的 `@font-face` 路由。

### 同一上游的水波纹字符背景

`vendor/src/features/home-ripple/` 来自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) v0.23.4（`a0f0219`，MIT）的 `home-ripple`：`ripple-field.ts`（WebGL2 字形图集、字符与云层数据纹理、片元着色）、`ripple-wave.ts`（阻尼波动方程与多点击波速场）、`ripple-noise.ts`（值噪声）、`ripple-params.ts`（节奏与波参数）保留上游实现；`home-ripple.ts` 改为挂载到主对话内容容器，使新会话页与对话页都生效，并按本插件生命周期接入偏好与可见性；`home-ripple.css` 新增磨砂模糊层（`backdrop-filter: blur(3px)` + 20% 背景底色）保护正文可读性，颜色 token 改用 `--dsh-motion-ripple-*` 并映射到宿主 `--dsw-alias-label-secondary` / `--dsw-alias-link`，避免与上游主题的 `--dsh-claude-ripple-*` 令牌相撞。

### 同一上游近期同步的等待动画与跟随修复

`nwflower/dsh-claude-style` master `092f0e6`（2026-12-23）的近期改动也已同步到本插件：

- 等待行 `chat-wait` 采用上游 `94ddf8f` 的 corner-dots 合成器动画：六种活动状态（default/search/write/read/code/think）的循环关键帧只预计算并缓存一次，由 Web Animations 在合成器播放；状态切换在循环接缝处经 hub 收拢/绽放过渡。公式与关键帧实现上游取自 [sentacraft/corner-dots](https://github.com/sentacraft/corner-dots)（MIT，Copyright (c) 2026 SentaCraft），许可原文见 `vendor/src/features/chat-wait/LICENSE-corner-dots`。
- 折叠 `fold` 采用上游 `cd27ba8` 的按可见位移平方根缩放时长（最短 120ms、最长 200ms）并保留本插件此前的 `ease-out` 手感；高度动画期间在对话滚动容器上挂 `overflow-anchor: none`，避免 Chrome 滚动锚定拽动滚动位置。
- 跟随 `chat-follow` 采用上游 `d81a38f` 的回到底部按钮避让：测量整个输入区栈（含任务列表/待办等 dock 卡片）的顶部，并在栈尺寸变化时重新测量；本插件按 DSH 宿主的 `[data-composer-seat]` 结构适配，不依赖主题自写部件标记。

### [wendou-chen/dsh-render-perf](https://github.com/wendou-chen/dsh-render-perf) —— 公式渲染缓存

MIT，参考版本 v0.1.0（Copyright (c) 2026 wendou-chen）。上游把缓存注入旧版 `assets/index-*.js` 的 KaTeX 渲染函数；rc.3 / rc.4 / rc.5 的 `renderTexToReact` 已位于 `@deepseek-ai/dsh-client-ui-primitives/lib/client.js`，由 client-modules 以组合包响应交付。`lib/render-perf.js` 改为包装 `clientModules.fetchBundle`，只改写含该包的 JavaScript 响应：保持 `(displayMode, LaTeX) → React 元素数组` 缓存与 20000 条 LRU，并适配 rc.3 / rc.4 / rc.5 的 `renderTexToReact` 新函数形状与反引号字符串；不改磁盘、锚点不匹配时原样返回，卸载恢复方法。

### [liyolin/dsh-we-scroll-guard](https://github.com/liyolin/dsh-we-scroll-guard) —— 侧栏悬停预览拦截

MIT，参考版本 v0.2.0（Copyright (c) 2026 liyulin）。迁入其核心的悬停卡片防护：rc.3 / rc.4 / rc.5 的 `HoverCard` 由 React `onPointerEnter`（合成自 `pointerover`）打开，`src/100-hover-guard.js` 在 document 捕获阶段停掉侧栏 `[data-row-key]` 行的 `pointerover`，避免预览卡出现后反复几何测量；触摸与输入框／可编辑区放行，点击、键盘聚焦和原生 `:hover` 不受影响，关闭开关即摘除监听。没有搬 wallpaper-engine 毛玻璃滚动降级、全局 `querySelectorAll` / `elementsFromPoint` 缓存、帧采样与诊断浮层；这些依赖 wallpaper-engine 或属于侵入式全局拦截。

### [DawnFz/dsh-antigravity-theme](https://github.com/DawnFz/dsh-antigravity-theme) —— Antigravity 底栏输入框外观

MIT，参考版本 v1.0.10（`d345550`）。`src/99-antigravity-composer.js` 只取上游 CSS 第 5 节「Signature Antigravity Double-Bezel Composer & Toolbar Order」与会话根 Hero 布局中与底栏相关的规则：卡片圆角与阴影、欢迎页托盘、附件条、工具栏排序、发送／停止键以及模型菜单左对齐。选择器按 DSH 0.3.0-rc.4 的槽位包装（`[data-slot-item]`）与类名前缀子串保留；颜色不沿用上游的浅／深调色板，全部改接宿主 `--dsw-alias-*`、`--dsw-elevation-*` 与 `--dsw-focus-ring-color` 语义 token。模型的三层面版（根、模型列表、推理等级）统一以触发器左缘为左边界、共用底部向上锚点；宽度仍由宿主决定（根菜单 240px，其余 240–420px），没有沿用上游的 300–420px 根菜单加宽，避免窄对话列里弹层向左伸出对话区。没有搬上游的主题切换、标题栏、侧栏、聊天正文、设置面板等其余规则。

### [AlLHHH/dsh-perf-boost](https://github.com/AlLHHH/dsh-perf-boost) —— 长对话性能助手的思路来源

一个 DSH 桌面端性能优化插件（MIT，Copyright (c) 2026 AlL）。本插件的 `src/86-long-chat.js`（`content-visibility` 长对话省渲染）、`src/89-session-gate.js`（会话列表节流）与 `src/35-idle.js`（空闲调度、流式/滚动/长任务让路）参考了它的做法并按 0.3.0-rc.3 的 DOM 与 `sessions.list` 形状重写：容器选择改用本插件的合同选择器，没有照搬它的旧宿主类名与全局 rAF/定时器接管。

### [TWFU-wcy/dsh-scroll-boost](https://github.com/TWFU-wcy/dsh-scroll-boost) —— 逐行 content-visibility 与分块跳过的做法

MIT，参考版本 0.8.8。`src/86-long-chat.js` 按 0.3.0-rc.3 的聊天 DOM 重写了它最核心的几层：逐行真实内容盒高度（按 `data-chat-flow-key` + 宽度桶缓存）、批量读写与空闲分片、ResizeObserver 高度校正、宽度变化解除钉高重测、长思考正文按块跳过、PTC 过程组按 step 跳过、流式正文只给 `contain: layout`、代码块 pre 分块、未虚拟化轨迹表的静态规则。没有搬它的第三方插件白名单、设置面板、`will-change` 合成提示（会改文字抗锯齿）和通用容器盲猜。

### [jipika/dsh-plugin-polish](https://github.com/jipika/dsh-plugin-polish) —— `:has()` 消除与样式隔离

MIT，参考版本 0.7.0。采用它的 `parentState` 思路：把 CSS 侧 `:has()` 的判定交给 JS 一次，写成宿主元素上的属性/类名。本插件把 `table:has(thead)` 改成 `table[data-dsh-motion-has-thead]`（`src/85-md-theme.js` 的 MutationObserver 维护），并采用它实测更省的 composer `contain: style`（只用 style，不用 layout/paint，避免 fixed 浮层的包含块变化）。没有搬它的主题、拖拽、motionScale 等非性能特性。

### [awa-123-cw/dsh-webui-perf](https://github.com/awa-123-cw/dsh-webui-perf) —— 代码块渲染的对照

参考版本 0.1.0（MIT，包内声明）。它的源码补丁里的未闭合围栏增量解析、流式增量高亮、视口门控，在 0.3.0-rc.3 已由宿主实现（`incremental.ts`、`StreamingHighlightSession`、`useViewportHighlighting`），不能重复搬。它给大代码块 **content-visibility** 与延迟高亮的思路，体现在本插件 `86-long-chat.js` 对已落定代码块 `pre` 的分块跳过（真实高度、离屏才跳过）。它的 highlight / settled-Markdown 结果缓存与源码补丁位于宿主模块私有闭包或安装文件里，且 0.3.0-rc.3 的 `react/jsx-runtime` 对外是只读 getter 副本，客户端插件无法在不修改宿主的前提下替换 `CodeBlock`；这部分未迁移，也未强行改成全局补丁。公式缓存另由上面的 `dsh-render-perf` 思路经宿主资源响应迁入。

### [Laplace-bit/dsh-smooth-stream](https://github.com/Laplace-bit/dsh-smooth-stream) —— 揭示与跟随的引擎思路

一个把「内容呈现」与「视口运动」拆成两个独立状态机的流式渲染插件（MIT）。本插件借用了它两个引擎的做法：

- **动态自适应的揭示引擎**。淡入节奏不是一条固定曲线，而是跟着回答**实际到达的速度**走：`base × 1.08 + catchup`——比到达速度略快一点，队列因此会排空而不是越积越多；慢速回答逐字写出，高速回答不至于被压成几秒的积压。`useSmoothStreamContent` 的 `silky` 预设数值直接沿用，见 `src/70-reveal-scan.js`。
- **平滑跟随引擎**。早期版本借它的做法做逐帧补偿：在合成层用 `transform` 把宿主 pin 推上去的内容拉回来再缓动归零，连续分块不重置曲线。当前实际在跑的是上游 `dsh-claude-style` 的 WAAPI 滑动模型（D116：整列 `translateY` 动画，同帧给等待行与吸顶思考标题做反向抵消；密集输出时停用整列动画、交给宿主直接跟随）。`vendor/src/engine/spring.ts` 的临界阻尼弹簧（ω=28、限速 2400px/s、限加速 24000px/s²、1ms 积分）只用于滚动主人写 `scrollTop` 的缓动（`scroll-ease.ts`），不是整列跟随。

两者都在「每帧」而不是「每个到达事件」上做决定——这是本插件性能取舍的出发点：与其把计算搬到别的语言里，不如让每帧要做的事变少。

### [TsubasaKotori/dsh-qingzhou](https://github.com/TsubasaKotori/dsh-qingzhou) —— 媒体按需加载与后台休眠

MIT（Copyright (c) 2026 dsh-qingzhou contributors；源自 dsh-light-guard）。本插件按其 v1.2.1 的 M6（图片 `loading=lazy` / `decoding=async`、后台暂停视频）与 deep-sleep 思路（页面隐藏 45 秒后停用观察器、清空 resource timing）重写为 `src/92-lazy-media.js` 与 `src/93-background-sleep.js`，并合并进 `testLazyMedia`、`testBackgroundSleep` 两个实验开关。没有搬它的设置面板、代码块限高与行级/组级 `content-visibility`（与 `86-long-chat.js` 同类，已由 `testRenderPerf` 统一门控）。冷归档、Host 路由与 `[data-chat-turn]` / `[data-step-process]` 离屏规则后来直接从 dsh-light-guard 迁入，见下两节。

### [baobao1994/dsh-perf-freeze](https://github.com/baobao1994/dsh-perf-freeze) —— 宿主 CSS 失效修补

MIT，参考版本 0.3.0（Copyright (c) 2026 gww）。`src/94-css-defuse.js` 移植其 `defuseInvalidatingSelectors()`：通过 CSSOM 改写 theme `FontSettingsGroup` 的 `:nth-child(2) > :last-child`、settings-general `GeneralSection` 的 `:has(...)` 规则，以及第三方 `ds-harness-remote` 的 `.dshRemoteServiceAddress:has(form) > span`；用 `MutationObserver` 跟踪后续插入的样式，卸载时恢复原 selector。没有搬它的设置页、版本更新路由与动画冻结规则。

### [unifilitence/dsh-light-guard](https://github.com/unifilitence/dsh-light-guard) —— 离屏、流窗口裁剪、冷归档与体检

MIT，参考版本 0.10.1（Copyright (c) 2026 unifilitence）。本插件迁入四部分：`src/95-light-guard-css.js` 的 `[data-chat-turn]:not([hidden])` / `[data-step-process]:not([hidden])` 离屏规则（排除已由 `86-long-chat.js` 逐行钉高的行及其后代，避免嵌套占位冲突）；`src/96-stream-trim.js` 的 `SessionEventStream.follow` / `readPage` 窗口钳制与显示载荷裁剪（最大 100 条、工具 schema 120000 字符、工具输出 49152 字符、调用参数 16384 字符，仅改前端内存，不改落盘日志与模型上下文）；`lib/scanner.js` 的只读体检；`lib/archiver.js`、`lib/config-store.js`、`lib/host.js` 的冷归档与宿主路由（归档目录 `sessions-archive`，索引写入 `storages/dsh-chat-smooth/archive-index.json`，只移动不删除）。没有搬它的完整驾驶舱 UI、预设、快照、内存归因、软刷新与冷归档之外的宿主维护功能。

### [xiaobu573040026/dsh-perf-doctor](https://github.com/xiaobu573040026/dsh-perf-doctor) —— 媒体懒加载与隐藏页暂停

MIT（Copyright (c) 2026 xiaobu573040026）。参考其 0.9.1 的 `lazyMedia`（图片懒加载/异步解码、视频 `preload=metadata`）与 `pauseHidden`（隐藏页暂停动画与过渡），分别并入上面的两个实验开关；其 `content-visibility` + 中位数占位、自动降级与 LoAF 帧预算/全局补丁互斥检测未移植（前者与 `testRenderPerf` 重叠，后者属诊断面板；该仓库已归档，README 自述 12 项能力依赖的 DOM 契约在新版 DSH 失效）。
