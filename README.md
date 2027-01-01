<div align="center">

# DSH Chat Smooth

**为 DeepSeekRuntime 的对话区加上逐字符淡入、平滑跟随与消息飞入的动效插件。**

> 让答案像被写出来，而不是被贴上来。

源自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 的会话区动效，
并借鉴 [Laplace-bit/dsh-smooth-stream](https://github.com/Laplace-bit/dsh-smooth-stream) 的揭示与跟随引擎。详见 [鸣谢](#鸣谢)。

[![version](https://img.shields.io/badge/version-0.4.3-D97757?style=flat&label=version)](package.json)
[![dsh](https://img.shields.io/badge/dsh-%E2%89%A50.3.0--alpha.1%20%3C0.5.0-08C?style=flat&label=dsh)](package.json)
[![platform](https://img.shields.io/badge/platform-web-blue?style=flat&label=platform)](#安装)
[![license](https://img.shields.io/badge/license-MITNC--1.0-red?style=flat&label=license)](LICENSE)

</div>

## 动效

下面八项是动效，第九项是主题；另有全局 Claude 字体、Antigravity 底栏输入框外观、公式渲染缓存与一项性能助手见「设置」。动效只作用在宿主 DOM 上，不接管 React 树；已在 DSH 0.4.0-alpha.1 上完成核心契约核对与收益审查，并按 DSH 0.4.0-rc.1、0.4.0-rc.2、0.4.1-alpha.1 与 0.4.1-alpha.2 源码完成适配（0.4.1-alpha.2 为源码对照 + 离线契约检查）。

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
| Markdown 主题 `md-theme`（暂关） | 代码围栏、行内代码与表格的圆角、边框、留白 | 代码块/行内代码主题与表格主题当前分别由 `MARKDOWN_CODE_THEME_ENABLED = false`、`MARKDOWN_TABLE_THEME_ENABLED = false` 暂时停用，均不注入文档；规则保留在 `MD_CODE_THEME` 与 `MD_TABLE_THEME` 以便恢复。它是主题不是动效，减弱动效时仍然保留 |

另有一处不属于动效的兜底：**尾部恢复**。宿主在回答结束时替换滚动容器，新容器从零开始，本插件等待宿主自己的滚动或后备定时器，并在高度稳定两帧后把读者放回原来的位置——只在「读者原本就在末尾」时动手。等待期间不逐帧轮询。

跟随系统 `prefers-reduced-motion`：开启后所有动效（含折叠与成员行入场，实时切换同样生效）停止，主题保留。

性能助手只保留一个独立开关（默认开，不受 `prefers-reduced-motion` 影响），可用 `__DSH_CHAT_SMOOTH__.set({ longChatRender: false })` 实时切换，`__DSH_CHAT_SMOOTH__.extras()` 返回当前生效的助手：
- `longChatRender`：纯 CSS 离屏省渲染。只给 `[data-chat-flow]` 下的顶层 `[data-chat-flow-key]:not([hidden]):not([data-chat-empty])` 设置 `content-visibility: auto`（rc.1 用 `data-chat-empty` 标记未结束 Turn 的高度 0 占位行，不参与离屏跳过；rc.2 与 0.4.1-alpha.1 沿用） 与 `contain-intrinsic-block-size: auto 120px`（`auto` 由浏览器记忆上次渲染尺寸，无需 JS 测高、ResizeObserver 或 localStorage 缓存）；过程组 body 内的行及宿主正在折叠/揭示的行显式恢复 `content-visibility: visible`，避免嵌套占位与折叠冲突；流式思考正文只给 `contain: layout`。切换开关只挂/摘一个 body 标记。

收益审查：`lazyMedia` 在 0.4.0-alpha.1 宿主已原生为 Markdown 图片与 `ImagePreview` 写入 `loading="lazy"` / `decoding="async"`，插件侧只剩视频 `preload=metadata` 的边缘增量，故随本次改造移除；目录冷归档因不会释放磁盘、也不会清理 0.4.0-alpha.1 的 `sessionQuery` 会话索引与 write-behind 域缓存，且与宿主原生归档并存有状态漂移风险，同样移除。0.4.1-alpha.1 复审又移除三项负优化：水波纹字符背景（全屏 WebGL 画布、持续字符动画与整面 `backdrop-filter` 遮罩）、表格的 JS `:has()` 标记及其 document 级 MutationObserver（回到原生 `table:has(thead)`）、composer 的 `contain: style`（只隔离计数器/引号，不隔离布局回流）；保留 `longChatRender`、流式正文 `contain: layout`、公式渲染缓存、尾部恢复与只读体检。宿主侧只读体检（`scan`）保留。早期版本中出现过又经审查移除的会话列表节流、流窗口裁剪、样式失效改写、后台休眠、侧栏悬停拦截与测试性双门控也不再随包加载。

## 全局 Claude 字体

`claudeFont` 默认开启，把上游 Claude 的三套角色字体带到整个界面：界面用 Claude 无衬线、对话正文用衬线、代码用等宽。字体栈与 `@font-face` 规则来自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style)；上游随包分发的 Inter、Noto Serif、JetBrains Mono 及其西里尔字形按 SIL OFL 1.1 放在 `fonts/`（见 [fonts/OFL.txt](fonts/OFL.txt)）。

Anthropic Sans / Serif / Mono 不随本插件分发：它们是 Anthropic 的个人使用字体，不在 MIT 范围内。若你自己有这些字体文件，把 `AnthropicSansWebText.ttf`、`AnthropicSerifWebText.ttf`、`AnthropicMonoWeb.ttf` 放进 `$DSH_HOME/dsh-claude-style/fonts/`（或 `$DSH_HOME/dsh-chat-smooth/fonts/`），宿主只报告实际存在的文件，浏览器再声明对应 `@font-face`；没有时自动回落到随包的近似字体与系统中文字体。

适配 DeepSeekRuntime **0.3.0-rc.3 / 0.3.0-rc.4 / 0.3.0-rc.5 / 0.4.0-alpha.1 / 0.4.0-rc.1**：聊天列为 `[data-chat-flow]`，其顶层行带 `[data-chat-flow-key]`（或位于 `[data-slot="conversation.chat.flow"]` 槽位锚点内）；会话列表 store 为 `sessions.list` 的 `{ ids, byId, phase, projectionsBySession }` 快照，行字段为 `SessionSummary`。rc.3 在思考摘要与运行行里加了嵌套的 `data-streaming` 与 TextShimmer 装饰副本（揭示引擎只认最外层容器、跳过 `aria-hidden`/`inert` 副本），并在「下次发送时收起」下由宿主用 `[data-chat-motion]` 管理折叠过渡（本插件的逐行钉高、成员行淡入与行离场只在宿主真正折叠/揭示的那一行让位；列上的空作用域不会关掉长对话助手）。rc.4 的 bash 执行与回放允许调用省略 `description`（模型 schema 仍要求），rc.5 对 `pwsh` 同样接受执行期省略、模型 schema 仍要求；等待行的精确文案此时回退到 `command` 首行并保留原大小写，有 `description` 时仍优先用它。rc.5 同时让超时后转入后台任务的前台 shell 结果保持通用展示，本插件只读工具调用参数与运行状态，不受该终端卡片展示变化影响。rc.3/rc.4/rc.5 其余本插件读取的 DOM 属性、设置/插槽契约与 `SessionEventStream` 形状一致；rc.5 源码核对以 GitHub 标签 `dsh-v0.3.0-rc.5`（`42235f12`）为准。0.4.0-alpha.1（`e018ed8`）删除了 `ChatSnapshot.legacy`，等待行改从 `ChatSnapshot.nodes.values()` 中取 `tool-call` 节点未结算的 `data.root`（无 `kind` 字段且带数字 `turn`），按 `anchorSeq` 排序并跳过 `visibility: "hidden"`；其余 40+ `data-*` DOM 属性、`settings.section` 插槽、`clientModules.fetchBundle`、公式渲染器 `renderTexToReact`、`workspaceRegistry` 与 `connection.fetch.register` 均保持不变。0.4.0-rc.1（`a27af8b272`）把 `data-conversation-overscroll` 与 `data-conversation-scroll-anchor` 移到滚动口本身、把 `data-chat-steering-batch` 移到行节点、给未结束 Turn 的 `turn-process` 行加高度 0 的 `data-chat-empty`、在列子级与输入卡片内重置宽度变量、给输入栏的模型与附件插槽各加一层 `display: contents` 包装，并把「拖拽选区结束不折叠」的判断放进行点击。本插件读取的其余 DOM 标记、设置/插槽契约、`clientModules.fetchBundle` 与公式渲染器锚点未变；`longChatRender` 排除空占位行，表头表格宽度改按 Markdown 盒 100% 计算，折叠的捕获阶段点击先镜像选区保护，Antigravity 皮肤原本就锚定在插槽锚点与卡片行上，无需改动。0.4.0-rc.2（`29eacede0b60`）只调整 `--dsh-frame-leading-clearance` 的作用域、Windows 标题栏的样式作用域、右侧栏单栏滑出距离、turn-tail 的可分支门槛与 `[data-inbox-admitting]` 的相邻间距，本插件不读取这些变量、属性或门槛。0.4.1-alpha.1（`c66d0951286d`）把客户端核心的 Cordis 内部接口、圆角缩放 token、Markdown 排版与失败诊断展开更新，同时新增 `data-inbox-admitting` 与 `DisclosureRow` 的 `data-blank-expands` 空白点击区、把 `data-chat-steering-batch` 同时写到用户行；本插件键控的 flow/echo/disclosure/slot 标记、`settings.section`、`sessions.binding`、`sessionStats` 投影、`clientModules.fetchBundle`（`/plugins/.../client.js` 路由）与 `connection.fetch.register` 均仍在，`renderTexToReact` 的两种打包形态锚点也未变，无需改选择器。

## Antigravity 底栏输入框外观

`antigravityComposer` 默认开启，只取 [DawnFz/dsh-antigravity-theme](https://github.com/DawnFz/dsh-antigravity-theme)（v1.0.10，MIT）的底栏输入框部分：18px 双线托底卡片、欢迎页底部托盘与工作区行、36px 圆角附件条与浮动删除钮、工具栏顺序（`+` → 模型 → 左插件 → Plan；右插件 → 权限 → 语音 → 发送／停止）以及黑白反色发送键与珊瑚红停止键。

它不搬主题的其余界面，也不带上游自有的浅／深配色：表面、边框、阴影、焦点环、按钮对比、禁用与错误色全部映射到宿主 `--dsw-alias-*`、`--dsw-elevation-*` 与 `--dsw-focus-ring-color` 语义 token，跟随 DSH 浅色、深色及宿主主题覆盖。规则只作用在 `body[data-dsh-motion-smooth][data-dsh-motion-ag-composer]` 下，不碰嵌入式会话；关闭开关立即移除样式节点与 body 标记，回到宿主原样。它属于外观而不是动效，不受「减少动态效果」关闭；系统要求减少动态效果时只停它自己的过渡。

## 公式渲染缓存

`lib/render-perf.js` 从 [wendou-chen/dsh-render-perf](https://github.com/wendou-chen/dsh-render-perf)（v0.1.0，MIT）移植公式渲染缓存思路，并适配 rc.3 / rc.4 / rc.5 / 0.4.0-alpha.1 / 0.4.0-rc.1 / 0.4.0-rc.2 / 0.4.1-alpha.1：公式 React 渲染器现在位于 `@deepseek-ai/dsh-client-ui-primitives/lib/client.js`，经 client-modules 的 `/plugins/` 组合包响应发送（各版同一路径）；锚点同时兼容 `katex.renderToString` 与 CJS 互操作的 `katex.default.renderToString`。宿主半边包装 `clientModules.fetchBundle`，只在涉及该包的 JavaScript 响应里为 `renderTexToReact` 加缓存：键为 `displayMode` 与 LaTeX 源码，命中时直接复用已建好的 React 元素数组，跳过 KaTeX 编译、`DOMParser` 解析与逐节点映射；命中时刷新 LRU 位置，KaTeX 报错回退结果同样进缓存；补丁结果按源文本缓存并经 vm.Script 语法校验，响应带自有 ETag 与 `immutable`、支持 304 条件请求；LRU 上限 20000 条。

补丁只在内存中改写响应，不修改磁盘文件；补丁结果按源文本缓存，首次生成经 Node `vm.Script` 语法编译校验（不通过则原样回退）；改写响应带自有 `etag` 与 `immutable` 缓存头并支持条件请求 304，统计写到 `globalThis.__DSH_MOTION_MATH_CACHE__`（`hits` / `misses` / `evictions`）。锚点不匹配或补丁失败就原样返回原字节，卸载时恢复原来的 `fetchBundle`。更新后浏览器可能还缓存着旧的不可变组合包，请做一次硬刷新（Ctrl+Shift+R）或重启 DSH。


## 设置

DSH 设置侧栏里的「对话动效」页列出全部开关：动效组的 `messageEnter`、`smoothFollow`、`charFade`、`statusSweep`、`caretFollow`、`rowFade`；字体组的 `claudeFont`（全局 Claude 字体）；外观组的 `antigravityComposer`（Antigravity 底栏输入框外观）；「性能与无障碍」组的 `longChatRender`（纯 CSS 离屏省渲染）与 `reducedMotion`（减少动态效果）。不再有双层实验开关或“受阻”状态。改动先进入草稿，点「保存设置」才写入；保存后请自己刷新界面使其生效（`reducedMotion` 也可通过 `__DSH_CHAT_SMOOTH__.set` 实时生效）。页面也提供「恢复默认」和当前助手状态。设置页下方还有「性能维护」区：只读立即体检。

也可以在页面句柄里临时切换：

```js
__DSH_CHAT_SMOOTH__.set({ rowFade: false, longChatRender: false })
```

## 安装

需要 DeepSeekRuntime `>= 0.3.0-alpha.1 < 0.5.0`（覆盖 0.3.0-rc.3~rc.5 与 0.4.0-alpha.1 / 0.4.0-rc.1 / 0.4.0-rc.2 / 0.4.1-alpha.1）。本仓库以 `link:` 方式装进 profile：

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
  85-md-theme.js       Markdown 主题（代码块/行内代码与表格均暂关，规则保留）
  87-tail-restore.js   滚动容器被替换后的尾部恢复
  88-member-enter.js   成员行入场
  90-install.js        装配与开关
  91-settings.js       DSH 设置侧栏页面
  97-maintenance.js     性能维护面板（只读体检）
  98-claude-font.js     全局 Claude 字体与可选 Anthropic 字体加载
  99-antigravity-composer.js  Antigravity 底栏输入框外观（DSH 主题 token 适配）
vendor/src/            从上游移植的特性（见「鸣谢」）
  features/            caret、chat-follow、chat-rise、chat-wait
  engine/              帧管线、总线、弹簧、滚动所有权
scripts/               构建与校验
index.js               宿主半边入口：转发到 lib/host.js
lib/                   宿主端：体检扫描、字体路由与公式渲染缓存
  render-perf.js        公式渲染缓存响应改写（clientModules.fetchBundle）
fonts/                 随包分发的 OFL 字体与许可
```

浏览器半边的产物是一个 `factory(require)` 闭包，片段之间共享作用域、不各自成为模块；`vendor/bundle.js` 由 esbuild 单独打包后内联在它前面。

## 校验

在仓库根目录下运行：

```bash
npm run check     # 解析两个产物，不落盘
npm run verify    # 揭示（含混合 Markdown/代码块长文本场景与折叠静默）、尾部恢复（含旧容器断连换容器）、流式到达、密集流、保留助手与 CSS 离屏规则、折叠卸载清理与收起期间点击通过性、底栏外观、公式缓存 LRU/报错缓存/304、偏好重载与实时 reducedMotion、rc.3/rc.4/rc.5 契约（含 corner-dots 与 chat-follow 栈测量）、0.4.0-alpha.1 与 0.4.0-rc.1 契约（等待行 nodes 恢复、公式锚点两种打包形态、data-chat-empty 排除、表格宽度、折叠选区保护、输入栏包装层下的底栏选择器与指针焦点环）、上游 12-25 同步契约（等待行归属与吸附、20×20 圆点与 tool-call 默认态、发送捕获收窄与停用按钮排除、bus/match-plan 重构）、0.4.0-rc.2 / 0.4.1-alpha.1 契约（引擎范围、宿主迁移的变量与 Windows 属性不被读取、流动锚点、回声与 data-chat-motion 让位、原生 table:has(thead) 规则保留但代码块与表格主题均暂关、已移除的水波纹与无收益 containment、公式缓存仍有效、上游 a9743d02 的 corner-shape 满圆适配、折叠 hidden 判定、行内代码内边距）、0.4.1-alpha.2 契约（发送快照按索引路径解析嵌套滚动容器并钉住克隆草稿区高度、fitted bubble 内层绘制面、展开态 Enter 不捕获、Antigravity 可展开输入框与附件条避让及卡片收缩）、宿主只读体检/配置保护与字体路由检查
npm run smoke     # 客户端装配、设置页注册与卸载冒烟
npm run bench     # 文本索引重建 vs 复用的耗时对比
```

`.debug/` 下是一次性的探针脚本：用无头浏览器复现宿主 DOM 结构，加载真实产物测行为。它们不入库。

## 分支

| 分支 | 定位 | 版本号 |
| --- | --- | --- |
| `main` | 正式版，最稳定 | `0.3.3` |
| `dev` | 集成分支，合入已验证的 `ci` 改动 | `0.3.3-dev.N` |
| `ci` | 日常开发，改动最频繁 | `0.3.3-ci.N` |

稳定性：`main` > `dev` > `ci`。

## 文档
| 文档 | 说明 |
| --- | --- |
| [docs/DETAIL.md](docs/DETAIL.md) | 插件详情页文案 |
| [docs/devlog.md](docs/devlog.md) | 逐轮改动记录：改了什么、为什么、怎么验证的 |
| [vendor/NOTICE.md](vendor/NOTICE.md) | 移植来源的逐文件对照，以及移植时的改动 |

## 许可

本项目以 [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE) 授权，Copyright (c) 2026 ybtou。

该许可证采用 MIT 风格的宽松条款，但排除 Anthropic, PBC 及其关联方、代表其行事的人员与相关自动化系统，并保留针对这些主体的文本与数据挖掘权利；其余主体仍可使用、修改、再分发与商用。它属于 source-available，不是 OSI 认可的开源许可证，SPDX 标识为 `LicenseRef-MITNC-1.0`。

从 `dsh-claude-style`（MIT）移植的代码沿用其 MIT 许可，逐文件对照与上游声明见 [vendor/NOTICE.md](vendor/NOTICE.md) 与 [vendor/LICENSE](vendor/LICENSE)。

## 鸣谢

这个插件是站在两个项目肩上的二次创作：一个给了它身体，一个给了它呼吸。

### [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) —— 本插件的来源

DeepSeekRuntime 的 Claude Code 风格主题插件（MIT；其中钠渲染引擎为 PolyForm Shield 1.0.0，本插件未使用该引擎）。本仓库的会话区特性是从它抽离出来的：**揭示、折叠、跟随、发送飞入、光标、等待行、行淡入**，以及它们依赖的 `engine/` 基础设施（帧管线、总线、滚动所有权、皮肤挂载），都来自该项目，按本插件的作用域改写（`@dsh-claude-style/*` → `@dsh-smooth-chat/*`、页面印章改为 `data-dsh-smooth-chat`，与主题包同页时两套规则互不干扰）。逐文件对照与移植时的改动见 [vendor/NOTICE.md](vendor/NOTICE.md)。

上游自身也注明了它的来源：对话区的增强动效改自 [alm-allen/dsh-chat-ux](https://github.com/alm-allen/dsh-chat-ux)（MIT）。

### 同一上游的全局 Claude 字体

`src/98-claude-font.js` 与 `fonts/` 来自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 的 `theme/typography.css`、`contracts/typeface.ts` 与 `contracts/webfonts.ts`：界面无衬线、对话正文衬线、代码等宽三套字体栈，以及随包分发的 Inter / Noto Serif / JetBrains Mono 与西里尔字形（SIL OFL 1.1，许可原文见 `fonts/OFL.txt`）。Anthropic Sans / Serif / Mono 属于 Anthropic 的个人使用字体，上游不随 npm 包分发，本插件同样不打包；只有读者在 `$DSH_HOME/dsh-claude-style/fonts/`（或 `$DSH_HOME/dsh-chat-smooth/fonts/`）放入自己的副本时，宿主才报告并开放对应的 `@font-face` 路由。

### 同一上游近期同步的等待动画与跟随修复

`nwflower/dsh-claude-style` master `092f0e6`（2026-12-23）的近期改动也已同步到本插件：

- 等待行 `chat-wait` 采用上游 `94ddf8f` 的 corner-dots 合成器动画：六种活动状态（default/search/write/read/code/think）的循环关键帧只预计算并缓存一次，由 Web Animations 在合成器播放；状态切换在循环接缝处经 hub 收拢/绽放过渡。公式与关键帧实现上游取自 [sentacraft/corner-dots](https://github.com/sentacraft/corner-dots)（MIT，Copyright (c) 2026 SentaCraft），许可原文见 `vendor/src/features/chat-wait/LICENSE-corner-dots`。
- 折叠 `fold` 采用上游 `cd27ba8` 的按可见位移平方根缩放时长（最短 120ms、最长 200ms）并保留本插件此前的 `ease-out` 手感；高度动画期间在对话滚动容器上挂 `overflow-anchor: none`，避免 Chrome 滚动锚定拽动滚动位置。
- 跟随 `chat-follow` 采用上游 `d81a38f` 的回到底部按钮避让：测量整个输入区栈（含任务列表/待办等 dock 卡片）的顶部，并在栈尺寸变化时重新测量；本插件按 DSH 宿主的 `[data-composer-seat]` 结构适配，不依赖主题自写部件标记。

### 同一上游 2026-12-25 修复同步（master `252effb`）

`nwflower/dsh-claude-style` 在 12-25 的一批修复已按「是否适用于本插件已移植的特性」逐条评估，可用的已迁入（本机实机仍为 0.4.0-alpha.1，以下为源码对照 + 离线夹具验证）：

- 等待行 `chat-wait`（`ba6d9210`）：归属判断改为每个运行行监听整个 flow 槽（`OwnershipWatch`，`watch.verdict` 随 DOM 变化与时钟失效），内容调序或可见性变化时等待行重新判定是否吸附在末尾；`running-owner.ts` 要求替换文案的 `textContent` 非空，并在探测前后同步恢复本插件的隐藏标记。保留本插件 rc.3/rc.4 的 `markRunningParts` 与 `hostParts` 清理。
- 等待圆点（`68b7182f`）：loader 统一为 20×20，准备工具调用时使用 `default` 圆点状态而非 `think`。
- 折叠 `fold`（`8f1122da`）：收起动画期间只延后另一个折叠控件的点击并在动画结束后重放；链接、复制等操作保留原始点击（含修饰键与用户激活），不再被捕获阶段吞掉。
- 发送 `chat-send`（`422fcd58`）：只在按下的 composer 卡片内取输入框并做快照；Enter 仅在编辑区内触发捕获；rc.1 给独立停止按钮也加了 `_primary` 类，本插件按方形图标（`svg > rect`）排除它；快照的绘制面就是卡片时复用已测盒子。未搬上游的 `collect()`/`rectOf()` 重构（本地 `snapshotComposer` 结构不同）。
- 引擎（`a4994172` + `3af9a5da` + `5a744f7c`）：`bus.ts`、`match-plan.ts` 取上游 master 版本，新增 `engine/selector-features.ts`（选择器依赖提取、`indexableAttribute`、`partTokens`、`recordMatch`）；订阅改为单个插入有序 Set，观察选项按 target 原地更新并保留未送达批次。本地精简的 `host-seats.ts` 只用 `observeMatches` / `subscribeMutations`，无需改动。

未迁入：`35cdb911`（揭示容量统一）——本地揭示引擎是自研的队列式实现，`CHAT_REVEAL_ACTIVE_LIMIT = 12000` 且故意把超大到达切到队列容量而非整批放弃，与上游方向相反；`5c4e2021`（scroll-owner 重构）——本地已拆成 `engine/scroll/*` 模块化实现，功能等价且无 rc.1 兼容问题，属纯重构；`fb235e85`（stylesheet）本插件未 vendor；`fd5e8012`（插件扩展 API）与主题/品牌/模型/吉祥物/通知/数据刷新类提交不在本插件范围。


### 同一上游 2026-12-28/29 兼容修复同步（master `972d02a4`）

`nwflower/dsh-claude-style` 在 12-28 至 12-29 的提交按已移植特性筛选，可迁入的来自 `a9743d02`（适配 0.4.0-rc.2 与 0.4.1-alpha.1）：

- 等待圆点（`chat-wait`）：`.dsh-claude-chat-wait-dot` 在 `border-radius: 50%` 旁补 `corner-shape: round`；0.4.1-alpha.1 宿主在 `@supports` 下对 `*`、`::before`、`::after` 启用 `superellipse(1.5)`，圆点不再被拉成超椭圆。
- 折叠（`fold`，本插件 `src/84-fold.js` 自定义实现）：`rollShut` 的关闭确认除 `!body.isConnected` 外也接受 `body.hasAttribute('hidden')`，与上游 `fold-glide.ts` 的改动同义，避免宿主保留已隐藏 body 时确认循环等到超时。
- 行内代码（`85-md-theme.js`）：跟随上游 `typography.css` 把 `padding: 1px` 改为 `padding: 1px 4px`，适配 0.4.1-alpha.1 宿主的 inline code 排版。
- 行读取契约：`vendor/src/contracts/dom.ts` 新增 `INBOX_ADMITTING_SELECTOR`（`[data-inbox-admitting]`），`engine/chat-dom.ts` 的 `CHAT_READER_MESSAGE_ROW_SELECTOR` 把它与 pending steering、submission echo 一并纳入（本插件的消息淡入/发送路径仍按本地回声与 flow 行工作）。
- 本插件自己的满圆控件同步补 `corner-shape: round`：设置页开关轨道与圆钮、Antigravity 发送/停止键（对应上游的 primary button 与 scrollbar thumb）。

未迁入：`225272b7`（composer-markdown 提交期间保持草稿显示）——本插件未移植 composer-markdown 特性；`479f0fbe`（header-band 标题与控件簇）、`04028867`（effort Max 档位色）、`972d02a4`（session-panel 智能体文件输出追踪）同样是本插件未移植的上游功能；`a9743d02` 的其余部分（品牌 hero、权限确认、消息操作、sodium、进程列、主题其它选择器）不在本插件范围；数据刷新、发布版本号与 CI 调整不迁。

### DSH 0.4.1-alpha.2 适配（2026-01-01，上游标签 `dsh-v0.4.1-alpha.2` `361c7c02f1`）

对照 `alpha.1` 的客户端变化，保留本插件已移植特性的前提下完成以下适配（本机实机日志仍为 0.4.0-rc.2，alpha.2 为源码对照 + 离线契约检查）：

- 发送快照：`InputBar` 新增 `.draft` 包裹层，`[data-input-scroll]` 不再是 `[data-composer-card]` 的直接子元素；`snapshotComposer` 按上游 `bdc47849` 改为 `pathWithin(card, scroll)` 索引路径解析，并用 `chatSendElementAt(clone, scrollPath)` 取克隆滚动容器；克隆草稿区钉住实测高度（`height` / `min-height:0` / `max-height:none`），避免 hero 状态 `.hero .input` 最小高度丢失导致工具栏上移。飞入时仍恢复长草稿的滚动位置。
- 展开态输入：`InputBar` 给可展开卡片加 `data-composer-expandable` / `data-composer-expanded`，展开时普通 Enter 插入换行而不是提交；`chat-send` 的 Enter 捕获在 `data-composer-expanded` 卡片上跳过，发送按钮仍正常捕获。
- fitted 用户气泡：`UserMessageBubble` 为多数纯文本消息使用 `fit` 布局，外层 `[data-message-bubble]` 只负责裁剪，背景与内边距移到内层 `.lines`（可能带 `translateX` 偏移）。发送形态新增 `chatSendBubblePaint` / `chatSendPaintX`：外层仍作为落点几何与 `data-message-bubble` 身份，背景、内边距、行高文本探针与克隆文字改取实际绘制面，保证飞入颜色、留白、换行与落点一致。
- Antigravity 输入框：宿主新增展开/收起按钮；`src/99-antigravity-composer.js` 对 `[data-composer-card][data-composer-expandable]` 的输入与占位符保留 32px 右内边距，避免文字被新按钮压住；按上游 `093c14bb` 让附件条右侧避让 `--dsh-composer-attachment-clearance`，并按 `bdc47849` 给卡片加 `flex: 0 1 auto`，避免 alpha.2 的 `flex: 1 1 auto` 把卡片撑满 hero 列。
- 未改动项：`ui-chat` 的 `UserMessageBubble.Group` 只提供 React context，不增加 DOM 层级；`flow-motion` 的 `held` 调整与 `use-chat-viewport` 的 `data-input-fold` 不改变本插件读取的 `[data-chat-motion]` / 滚动锚点；`ui-tool` 新缩略图位于 `DisclosureRow` 的折叠触发区之外；`ui-workspace` 的删除会话与导航调整不在本插件范围；`ui-primitives` 的 Markdown 改动仅涉及图片排版，代码块/表格规则未变，且本插件的 Markdown 主题仍由两个开关暂时关闭。
- 测试：新增 `scripts/check-alpha2.mjs`（13 项）并接入 `npm run verify`，覆盖索引路径解析、克隆草稿区高度、fitted bubble 绘制面、展开态 Enter 与 Antigravity 右侧留白/附件条避让/卡片收缩。

### [wendou-chen/dsh-render-perf](https://github.com/wendou-chen/dsh-render-perf) —— 公式渲染缓存

MIT，参考版本 v0.1.0（Copyright (c) 2026 wendou-chen）。上游把缓存注入旧版 `assets/index-*.js` 的 KaTeX 渲染函数；rc.3 / rc.4 / rc.5 与 0.4.0-alpha.1 / 0.4.0-rc.1 / 0.4.0-rc.2 / 0.4.1-alpha.1 的 `renderTexToReact` 已位于 `@deepseek-ai/dsh-client-ui-primitives/lib/client.js`（同一 `/plugins/` 响应路径），由 client-modules 以组合包响应交付。`lib/render-perf.js` 改为包装 `clientModules.fetchBundle`，只改写含该包的 JavaScript 响应：保持 `(displayMode, LaTeX) → React 元素数组` 缓存与 20000 条 LRU，并适配 rc.3 / rc.4 / rc.5 的 `renderTexToReact` 新函数形状与反引号字符串；不改磁盘、锚点不匹配时原样返回，卸载恢复方法。

### [DawnFz/dsh-antigravity-theme](https://github.com/DawnFz/dsh-antigravity-theme) —— Antigravity 底栏输入框外观

MIT，参考版本 v1.0.10（`d345550`）。`src/99-antigravity-composer.js` 只取上游 CSS 第 5 节「Signature Antigravity Double-Bezel Composer & Toolbar Order」与会话根 Hero 布局中与底栏相关的规则：卡片圆角与阴影、欢迎页托盘、附件条、工具栏排序、发送／停止键以及模型菜单左对齐。选择器按 DSH 0.3.0-rc.4 的槽位包装（`[data-slot-item]`）与类名前缀子串保留；颜色不沿用上游的浅／深调色板，全部改接宿主 `--dsw-alias-*`、`--dsw-elevation-*` 与 `--dsw-focus-ring-color` 语义 token。模型的三层面版（根、模型列表、推理等级）统一以触发器左缘为左边界、共用底部向上锚点；宽度仍由宿主决定（根菜单 240px，其余 240–420px），没有沿用上游的 300–420px 根菜单加宽，避免窄对话列里弹层向左伸出对话区。没有搬上游的主题切换、标题栏、侧栏、聊天正文、设置面板等其余规则。

### 离屏渲染思路的取舍（历史参考：[dsh-scroll-boost](https://github.com/TWFU-wcy/dsh-scroll-boost) / [dsh-perf-boost](https://github.com/AlLHHH/dsh-perf-boost)）

早期版本曾参考上述 MIT 插件实现逐行高度缓存、ResizeObserver 钉高与 localStorage 持久化（`86-long-chat.js`）。经审查确认 CSS `contain-intrinsic-block-size: auto <fallback>` 本身即可让浏览器记忆尺寸后，已精简为纯 CSS 离屏规则（约 15 行），保留对离屏轮次与工具步骤组的布局/绘制跳过，去掉全部 JS 测高、宽度桶重算与同步本地存储写入。

### [jipika/dsh-plugin-polish](https://github.com/jipika/dsh-plugin-polish) —— `:has()` 消除与样式隔离

MIT，参考版本 0.7.0。早期曾参考它的 `parentState` 思路，把 `table:has(thead)` 改成 `table[data-dsh-motion-has-thead]`（由 `src/85-md-theme.js` 的 document MutationObserver 维护），并在 composer 上采用 `contain: style`。0.4.1-alpha.1 收益复审后两项均已移除：`:has()` 只在 table 元素上求值，宿主自带的 Markdown 样式本就大量使用 `:has()`，保留常驻观察器反而要为所有新增节点做 `querySelector` 扫描；`contain: style` 只隔离计数器与引号、不隔离布局回流，没有实际收益。现在 `85-md-theme.js` 保留纯 CSS 的 `table:has(thead)` 表格规则、无常驻观察器，但代码块/行内代码主题与表格主题当前分别由 `MARKDOWN_CODE_THEME_ENABLED = false` 与 `MARKDOWN_TABLE_THEME_ENABLED = false` 暂时停用、均不注入文档；没有搬它的主题、拖拽、motionScale 等非性能特性。

### [awa-123-cw/dsh-webui-perf](https://github.com/awa-123-cw/dsh-webui-perf) —— 代码块渲染的对照

参考版本 0.1.0（MIT，包内声明）。它的源码补丁里的未闭合围栏增量解析、流式增量高亮、视口门控，在 0.3.0-rc.3 已由宿主实现（`incremental.ts`、`StreamingHighlightSession`、`useViewportHighlighting`），不能重复搬。本插件只用纯 CSS `content-visibility` 做离屏跳过。它的 highlight / settled-Markdown 结果缓存与源码补丁位于宿主模块私有闭包或安装文件里，且 0.3.0-rc.3 的 `react/jsx-runtime` 对外是只读 getter 副本，客户端插件无法在不修改宿主的前提下替换 `CodeBlock`；这部分未迁移，也未强行改成全局补丁。公式缓存另由上面的 `dsh-render-perf` 思路经宿主资源响应迁入。

### [Laplace-bit/dsh-smooth-stream](https://github.com/Laplace-bit/dsh-smooth-stream) —— 揭示与跟随的引擎思路

一个把「内容呈现」与「视口运动」拆成两个独立状态机的流式渲染插件（MIT）。本插件借用了它两个引擎的做法：

- **动态自适应的揭示引擎**。淡入节奏不是一条固定曲线，而是跟着回答**实际到达的速度**走：`base × 1.08 + catchup`——比到达速度略快一点，队列因此会排空而不是越积越多；慢速回答逐字写出，高速回答不至于被压成几秒的积压。`useSmoothStreamContent` 的 `silky` 预设数值直接沿用，见 `src/70-reveal-scan.js`。
- **平滑跟随引擎**。早期版本借它的做法做逐帧补偿：在合成层用 `transform` 把宿主 pin 推上去的内容拉回来再缓动归零，连续分块不重置曲线。当前实际在跑的是上游 `dsh-claude-style` 的 WAAPI 滑动模型（D116：整列 `translateY` 动画，同帧给等待行与吸顶思考标题做反向抵消；密集输出时停用整列动画、交给宿主直接跟随）。`vendor/src/engine/spring.ts` 的临界阻尼弹簧（ω=28、限速 2400px/s、限加速 24000px/s²、1ms 积分）只用于滚动主人写 `scrollTop` 的缓动（`scroll-ease.ts`），不是整列跟随。

两者都在「每帧」而不是「每个到达事件」上做决定——这是本插件性能取舍的出发点：与其把计算搬到别的语言里，不如让每帧要做的事变少。

### 已移除的社区模块（收益审查记录）

- [TsubasaKotori/dsh-qingzhou](https://github.com/TsubasaKotori/dsh-qingzhou)（MIT）与 [xiaobu573040026/dsh-perf-doctor](https://github.com/xiaobu573040026/dsh-perf-doctor)（MIT）的 `lazyMedia`：0.4.0-alpha.1 宿主 `ui-primitives` 已原生为 Markdown 图片与 `ImagePreview` 写入 `loading="lazy"` / `decoding="async"`，原 `src/92-lazy-media.js` 的多数扫描工作变成重复覆盖，因此在本次收益审查中移除。
- [unifilitence/dsh-light-guard](https://github.com/unifilitence/dsh-light-guard)（MIT，0.10.1）的冷归档部分：原 `lib/archiver.js` 仅移动目录，不清理 0.4.0-alpha.1 的 `sessionQuery` 索引与 write-behind `session_projcache` 域缓存，与宿主官方归档并存会造成状态漂移，已移除；仅保留 `lib/scanner.js` 的只读体检与 `lib/config-store.js` 的 home 解析。
- 0.4.1-alpha.1 复审移除的本地上游特性：`rippleBackground`（`vendor/src/features/home-ripple/`，来自 `nwflower/dsh-claude-style`）：全屏 WebGL2 画布、持续半秒字符更新与整面 `backdrop-filter: blur(3px)` 遮罩的合成成本，与动效核心及 0.4.1-alpha.1 收窄 restyle 的方向相反，已整模块删除（含 `installRipple` 导出、构建脚本目录项、偏好默认值与设置页开关）。
- 0.4.1-alpha.1 复审移除的样式优化：composer 的 `contain: style`（无实际布局收益）与表格 `:has()` 的 JS 标记（回到原生 `table:has(thead)`，无常驻 MutationObserver）。
