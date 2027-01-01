# NOTICE

本插件的会话区特性移植自 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style)（MIT License），版本 0.22.6 至 master `e44138f`：

- `packages/client/src/features/chat-reveal/` → `src/features/chat-reveal/`
- `packages/client/src/features/chat-fold/` → `src/features/chat-fold/`
- `packages/client/src/features/chat-follow/` → `src/features/chat-follow/`
- `packages/client/src/features/caret/` → `src/features/caret/`
- `packages/client/src/features/chat-send/` → `src/features/chat-send/`
- `packages/engine/src/`（frame、bus、size-bus、scroll-ease、scroll-owner、chat-dom、host-seats、stylesheet、skin）→ `src/engine/`
The model picker, the reasoning-level slider and their vendor lockups were ported
from the same package and have since been removed: the host's own picker stands
in that seat again, so nothing of `packages/client/src/features/model/`,
`shared/popover.css` or `packages/assets/src/icons/combine/*.svg` remains in this
repository, and the lobe-icons attribution that went with it is no longer owed.

上游自身注明：对话区的增强动效改自 [alm-allen/dsh-chat-ux](https://github.com/alm-allen/dsh-chat-ux)（MIT）；reasoning-stream 改自 transitions.dev 的 "Reasoning stream"（MIT）。

移植时的改动（历史基线；当前状态见文末「上游对齐」，其中部分条目已被后来的对齐推翻）：

- 去掉了偏好系统与设置页；动画答案恒为「总是」，思考显示恒为「逐字跟随」。
- 去掉了 message-fold、process-summary、chat-anchor、turn-nav 等非本插件范围的特性，以及整个 scheduler 层（本插件没有需要调度 pass 的特性）。
- chat-send 只留了「飞行」这一个入口：上游的「原地生长」（`send-grow.ts`）没有移植，`startMorph` 的 `capped` 与 `chatSendTextWindows` 的 `held` 参数（依赖消息折叠）一并去掉。
- 元素级标记保留 `data-dsh-claude-*` 拼写（折叠、淡入、跟随通过它们协商），页面印章与样式表标签是本插件自己的 `data-dsh-smooth-chat` / `dsh-smooth-chat`，与主题包同页时两套规则互不干扰。

节奏（pacing）曾移植自 [timho1047/dsh-stream-focus](https://github.com/timho1047/dsh-stream-focus)（MIT License，Copyright (c) 2026 Tim HO）：`src/client/useSmoothStreamContent.ts` 的 `computeRevealStep` 曾是 `src/features/chat-tempo/pace.ts`。该特性后来因为每帧改写 `blocks[].text`、迫使宿主增量 Markdown 解析器每帧重解析而删除；现在完全跟随上游的做法，只由 `chat-reveal` 的 `::highlight()` 淡入新字符，不改文本。

## 上游对齐（当前状态）

本插件的会话区特性实现已按上游 `dsh-claude-style` 的 master `2c5f43ce` 提交对齐：

- 8 个共有特性（`chat-reveal`、`chat-fold`、`chat-follow`、`chat-send`、`caret`、`chat-wait`、`row-skip`、`chat-anchor`）的运行时源码采用上游实现，按本插件作用域适配（`@dsh-claude-style/*` → `@dsh-smooth-chat/*`、CSS 页面印章改为 `data-dsh-smooth-chat`）。此前历史基线里「未移植」的 `message-fold.ts`、`process-summary.ts`、`chat-anchor`、`send-grow.ts`、`follow-tail.ts` 等现已随上游实现带回。
- 上游的偏好系统、设置页、主题/皮肤/资产、品牌选择、i18n 表单绑定未引入；`src/core/prefs.ts` 把上游偏好字段投影到本插件自己的开关，`src/core/i18n.ts`、`src/core/scheduler.ts` 只保留会话特性运行所需的部分。manifest 不携带 `settingsRows`。
- 本地独有的 3 个特性保留：`chat-rise`、`chat-table`、`chat-table-tail`。
- 淡入档数以本地实况为准：`CHAT_REVEAL_STEPS = 16`（`src/05-styles.js`）。此前这里写的「跟随上游为 8」是移植时抄的上游值，与本地源码不符。上游没有 reveal 诊断计数，本地原有的 `reveal-tally.ts` / `window.__dshSmoothChatReveal` 也已删除；`CHAT_REVEAL_SKIP_SELECTOR` 当前源码不存在（历史文档曾提及，现已不生效）。
- 构建期虚拟模块已接入上游机制：`virtual:dsh-smooth-chat/generated` 由 `scripts/generated.mjs` 生成 `MOTION`、`STYLESHEET`、`FEATURE_STYLESHEETS`（含 reveal 的 8 档 step 规则，生成逻辑同上游 `scripts/build/feature-sheets.mjs`）；`shared/motion.ts`、`core/stylesheet.ts`、`chat-reveal.ts` 经该模块取 token 与表，不再在运行时拼 step 规则。上游的 settings/prefs/part-classes 主题体系未随之引入。
- 运行引擎 `bus/frame/scroll-owner` 等保持本地结构；为上游特性补齐的 host/dom/chat-dom 符号在对应 engine 模块内，未引入上游整页 scheduler 与皮肤 seam 之外的机制。

### 增量对齐（2026-12-15，上游 master `ebf6786c`）

- `1e2ad39a` + `03d7e6f2`（D116）：新增 `features/chat-follow/stream-arrival.ts`；`stream-slide.ts` 改用密集流判定（平滑间隔 ≤40ms 连续两次进入密集，密集期取消并停建整列与抵消动画，单次停顿 ≥100ms 或连续两次慢增长后恢复）。除 `@dsh-claude-style/*` → `@dsh-smooth-chat/*` 的别名外与上游逐行一致。
- `4c6e8eb7`（#596）：`scroll/submission.ts` 的 `noteBodyChanges` 改为返回本批是否武装了提交暂停；`scroll-owner.ts` 的 `noteSubmission` 在提交行增删时调用 `holds.releaseReader(conversationScroller())`；`stream-slide.ts` 的 `holdGrowth` 守卫加上 `submissionHeld()`。
- `ebf6786c`（测试）：上游把 `dense-stream-slide.spec.mjs` 的密集流断言改为容忍帧间隔抖动（不再假设每帧落在计时阈值内，改为要求动画计数持续平台期 `longestStill >= 8` 并在停顿后恢复）。本仓库没有上游的浏览器行为测试框架，按同样的四条断言在 `scripts/check-dense-stream.mjs` 里用 Node 假 DOM 驱动真实的 `createStreamSlide` 复现；为此 `vendor/entry.ts` 多导出了 `createStreamSlide` 供离线校验（不属于客户端公开 API）。

### 增量对齐（2026-12-15，上游 master `2e1d5202` 的性能优化）

- `951b5776` + `0808f5e3`（engine）：`batch-select.ts`、`bus.ts`、`match-plan.ts` 取上游最新版（仅别名替换）；`chat-dom.ts`、`host-seats.ts` 按上游最终形态手工适配到本地精简版（`SeatReset` / `registerSeatReset` 用 `WeakRef` 登记，`closeHostSeats` 调 `resetSeats`，`cacheFirstMatch` 改状态对象，另把本地 `createProcessTurnReader` 的 flows Map 一并登记）。未移植同提交的 `scheduler.ts`（本地无整页 scheduler）。
- `0410804e`（shared）：`shared/motion.ts`、`shared/swapping-text.ts` 取上游最新版（别名替换）；`shared/swapping-text.css` 取上游最新版并保留本地页面印章 `data-dsh-smooth-chat`。同提交的水波纹/effort/mascot/reasoning-stream 未移植。
- `5a3da47a`（caret、chat-wait）：`features/caret/{caret.ts,caret-measure.ts,caret.css}`、`features/chat-wait/{chat-wait.ts,wait-loader.ts}` 取上游最新版（别名/印章替换）。新增 `core/page-visibility.ts` 本地精简实现（仅 `pageHidden`/`subscribePageHidden`，懒挂 `visibilitychange`，不带上游 `ASLEEP_ATTR` 与 `engine/notify` 依赖）。同提交的 chat-reveal/composer/chat-send/message-fold 部分未移植。
- `6cf55555`（wait-loader）：随上游最新版带入 `resyncWaitLoader` 的 `state.handOvers += 1`。
- `e28a1506`（chat-reveal/sodium）未移植：本地揭示引擎为自研 `src/70/71`，已有三阶段批量读色与按帧发布；慢帧处理与本地设计相反。

### 增量对齐（2026-12-16，长对话性能助手，适配 DSH 0.3.0-rc.2）

- 来源：[AlLHHH/dsh-perf-boost](https://github.com/AlLHHH/dsh-perf-boost)（MIT，Copyright (c) 2026 AlL；本仓库参考的版本 `360ea42` / 0.2.5）。
- `src/86-long-chat.js`：长对话省渲染。参考其「容器挂 class、子项交给 CSS」的 `content-visibility: auto` + `contain-intrinsic-size` 做法，重写为按 0.3.0-rc.2 的聊天列 `[data-chat-flow]` 与顶层行 `[data-chat-flow-key]`（含 `[data-slot="conversation.chat.flow"]` 槽位锚点）选取；仅 ≥24 行时生效，末尾 4 行与 `aria-busy` 行保持渲染，`pre` 单独 300px 估算；平均高度取前 30 行实测。
- `src/89-session-gate.js`：会话列表节流。参考其 `sessions.list` 的 `set` 门控思路，按 0.3.0-rc.2 的 `SessionListState`（`ids`、`byId`、`phase`、`projectionsBySession`）与 `SessionSummary` 字段重写：比较可见字段（忽略 `projectionValues`，`retainedBy` 按值浅比较），纯投影变化最多 1 秒 flush 一次，可见变化立即发布；`getSnapshot` 在有待发状态时返回待发值，卸载时恢复原方法。未照搬其 `__dpbGate` 兼容判断以外的旧字段。
- `src/35-idle.js`：空闲调度。参考其 `idleRun` 的 `requestIdleCallback` + 超时兜底、滚动与 `longtask` 后 250ms 让路、流式时最多推迟 6 次（约 9 秒）再执行；本插件版本额外登记定时器与 idle 句柄，卸载时可全部取消，并改用本插件的 `reportError`。
- 未移植 dsh-perf-boost 的全局 `requestAnimationFrame`/`setInterval` 接管、媒体懒加载、后台回收内存与大会话预热（超出本插件范围，且全局接管会与动效帧管线冲突）。


## 长对话与代码块渲染（2026-12-16，适配 DSH 0.3.0-rc.2）

本轮性能实现参考了以下三个 MIT 项目（仅参考思路并针对本插件重写，未整包拷贝其运行时代码）：

- [TWFU-wcy/dsh-scroll-boost](https://github.com/TWFU-wcy/dsh-scroll-boost) 0.8.8（MIT）：逐行真实内容盒高度与宽度桶缓存、ResizeObserver 校正、批量读写与空闲分片、长思考正文按块跳过、PTC 过程组按 step 跳过、流式正文仅 contain: layout、未虚拟化轨迹表的静态规则。对应 `src/86-long-chat.js`。未搬其第三方插件白名单、设置面板、will-change 合成提示与通用容器盲猜。
- [jipika/dsh-plugin-polish](https://github.com/jipika/dsh-plugin-polish) 0.7.0（MIT）：parentState 的 :has() 消除思路与 composer 的 contain: style。曾对应 `src/85-md-theme.js` 的 `table[data-dsh-motion-has-thead]` 标记与 `src/05-styles.js` 的 composer 规则；两项均已在 2026-12-29 的 0.4.1-alpha.1 收益复审中移除（见文末）。未搬其主题、拖拽与 motionScale。
- [awa-123-cw/dsh-webui-perf](https://github.com/awa-123-cw/dsh-webui-perf) 0.1.0（package.json 声明 MIT）：仅作代码块渲染优化的对照，未直接复制运行时代码。其补丁中的未闭合围栏增量解析、流式增量高亮与视口门控在 DSH 0.3.0-rc.2 已由宿主实现；其「大代码块 content-visibility / 延迟高亮」思路体现在 `src/86-long-chat.js` 对代码块 `pre` 的分块跳过。highlight / KaTeX / settled-Markdown 的私有结果缓存与源码补丁无法从客户端插件安全触达，未迁移。

## 全局 Claude 字体（2026-12-17）

- 来源：[nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 的 `packages/client/src/theme/typography.css`、`packages/contracts/src/typeface.ts`、`packages/contracts/src/webfonts.ts`、`packages/client/src/shared/webfonts.ts` 与 `packages/host/src/routes.ts`。
- `src/98-claude-font.js`：按上游的三套角色栈（界面无衬线、正文衬线、代码等宽）重写，字体 URL 改为本插件的 `/api/dsh-chat-smooth/fonts/` 路由；宿主 `lib/host.js` 的 `webfonts` 与白名单字体路由提供可选 Anthropic 字体与随包 OFL 字体。
- `fonts/`：上游 `packages/assets/src/fonts/` 的 `InterVariable.woff2`、`InterCyrillicVariable.woff2`、`NotoSerifVariable.woff2`、`NotoSerifCyrillicVariable.woff2`、`JetBrainsMonoVariable.woff2`、`JetBrainsMonoItalicVariable.woff2` 与 `OFL.txt`（SIL OFL 1.1）。
- Anthropic Sans / Serif / Mono 不随包分发；仅当读者在 `$DSH_HOME/dsh-claude-style/fonts/`（或 `$DSH_HOME/dsh-chat-smooth/fonts/`）放入自己的副本时由宿主报告并开放。

## 等待动画与跟随修复同步（2026-12-23，上游 master 092f0e6）

- 等待行：同步 nwflower/dsh-claude-style master `092f0e6` 中 `94ddf8f` 的实现，`vendor/src/features/chat-wait/` 新增 `corner-dots.ts`、`corner-dots-player.ts`、`LICENSE-corner-dots`，并更新 `wait-loader.ts`、`chat-wait.ts`、`turn-activity.ts`、`chat-wait.css`。`corner-dots` 公式与状态参数来自 [sentacraft/corner-dots](https://github.com/sentacraft/corner-dots)（MIT，Copyright (c) 2026 SentaCraft，许可原文随文件保留）；本插件只把模块别名改为 `@dsh-smooth-chat/*`，并让 `IntersectionObserver` 在首个 loader 挂载时懒创建、所有 loader 释放时断开，避免加载 bundle 即创建浏览器对象。旧的 `wait-loader-sampler.ts` 与四车道 CSS 已移除。
- 折叠：同步 nwflower/dsh-claude-style `cd27ba8` 的按可见位移平方根缩放时长与滚动锚定挂起思路，在 `src/84-fold.js` 的自定义实现中保持 `ease-out`，通过 `data-dsh-motion-fold-rolling` 写到对话滚动容器上并配合样式 `overflow-anchor: none`。上游的模块化 `fold-glide.ts` 未直接引入。
- 跟随：同步 nwflower/dsh-claude-style `d81a38f` 的输入区栈避让。`vendor/src/features/chat-follow/follow-tail.ts` 改为测量 `[data-composer-seat]` 的顶部，`chat-follow.ts` 通过 `observeSize` 跟随栈高度变化；上游主题自写部件标记 `data-dsh-claude-part~="composer-stack"` 在本插件中由宿主的 `data-composer-seat` 代替。
- 本轮同步按 GitHub 标签 `dsh-v0.3.0-rc.5`（提交 `42235f12`）的 DeepSeekRuntime 源码核对：rc.5 允许 `pwsh` 执行期省略 `description`，并让超时转后台的 shell 结果保持通用终端展示；`vendor/src/features/chat-wait/turn-activity.ts` 的 `callDescription` 对 `pwsh` 继续回退到命令首行，新增 `activityChoice` 将调用活动映射到 corner-dots 状态。

## 0.4.0-alpha.1 收益审查与模块移除（2026-12-24）

依据 GitHub `deepseek-ai/deepseek-harness` 标签 `dsh-v0.4.0-alpha.1`（`e018ed8`）核对宿主源码后，移除以下原移植模块：
- `src/92-lazy-media.js`（原参考 TsubasaKotori/dsh-qingzhou 与 xiaobu573040026/dsh-perf-doctor）：宿主 `ui-primitives` 已原生设置 Markdown 图片与 `ImagePreview` 的 `loading="lazy"` / `decoding="async"`。
- `lib/archiver.js` 与 `/archive/*` 路由（原参考 unifilitence/dsh-light-guard 的冷归档）：不释放磁盘且不与 alpha.1 的 `sessionQuery` 索引及 write-behind `session_projcache` 域缓存同步；仅保留 `lib/scanner.js` 的只读体检。

## 2026-12-27 上游增量同步（master `252effb`）

自 `092f0e6` 起评估并迁入 nwflower/dsh-claude-style 的 2026-12-25 修复；上游仍为 MIT，无新增第三方代码。

- `features/chat-wait/chat-wait.ts`、`running-owner.ts`（`ba6d9210`）：每个运行行监听整个 flow 槽（`OwnershipWatch` / `watch.verdict`），内容调序与可见性变化时重判归属和吸附；`running-owner.ts` 要求替换文案 `textContent` 非空并在探测后同步恢复本插件标记。`chat-wait.ts` 以 `ba6d9210^` 为基线三方合并，保留本地 `markRunningParts`、`hostParts` 与内联 `release`；`running-owner.ts` 取上游新版，保留 CRLF。
- `features/chat-wait/corner-dots-player.ts`、`chat-wait.css`、`turn-activity.ts`（`68b7182f`）：loader 统一为 20×20（`LOADER_SIZE = 20`，CSS 宽高 20px），准备工具调用（`newest === 'tool-call'`）使用 `default` 圆点状态。
- `src/84-fold.js`（`8f1122da`，本地自定义折叠实现）：收起动画期间只把另一个折叠控件的点击排入 `queued` 并延后重放，链接、复制等点击不拦截、不重放；`foldControlAt` 与 rc.1 选区保护排在 `shutting` 判断之前。
- `src/40-dom.js`、`src/83-send-flight.js`、`src/80-send-snapshot.js`（`422fcd58`，按本地实现适配）：`findComposerInput(scope)` 按按下的 composer 卡片取输入框；Enter 仅在 `[data-composer-input]` 内触发；点击仍按宿主 `button[class*="_primary"]`，但排除带 `:scope > svg > rect` 的停止键（rc.1 的独立停止按钮也带 `_primary`）；绘制面即卡片时复用 `box`。上游 `collect()`/`rectOf()` 重构未搬。
- `engine/bus.ts`、`engine/match-plan.ts`、`engine/selector-features.ts`（`a4994172` + `3af9a5da` + `5a744f7c`）：取上游 master 版本（别名无需改写）。选择器依赖提取统一到 `selectorFeatures`，`indexableAttribute` 拒绝混合大小写与下划线开头的属性名而交给 `Element.matches`，`partTokens` 要求双引号词元，`recordMatch` 导出；`mutationSubscriptions` 改为单个插入有序 Set，观察选项按 target 原地 `observe`，`takePendingMutations` 保留未送达记录，合并选择器注册与批次分发。本地精简的 `engine/host-seats.ts` 不使用这些内部符号，未改。
- `vendor/entry.ts` 新增仅离线测试用的 `foreignRunningLineOwns` 导出；新增 `scripts/check-upstream.mjs` 覆盖上述静态契约与归属判定行为。

未迁入：`35cdb911`（揭示容量统一）——本地自研揭示引擎保留 `CHAT_REVEAL_BURST_LIMIT = 10000`、`CHAT_REVEAL_ACTIVE_LIMIT = 12000` 与 `pendingRuns` 队列，故意把超大到达切到队列容量而非整批放弃，方向相反；`5c4e2021`（scroll-owner 重构）——本地已拆为 `engine/scroll/*` 模块化实现，功能等价，纯重构；`fb235e85`（stylesheet/sheet-rewrite）本插件未 vendor 这两个文件；`fd5e8012`（插件扩展 API）、`565a62c6`（删 `corner-dots.ts` 未用导出）、`dc536c9a`（清理导出）、`7e036d44`（page-scale，依赖未 vendor 的 scaled-layer）、`537b8992`（scheduler，本地已裁剪）、`04787bf5`（host-services，本地精简无相关绑定）不适用。

## 0.4.0-rc.2 与 0.4.1-alpha.1 收益复审（2026-12-29）

- 核对基线：`deepseek-ai/deepseek-harness` 标签 `dsh-v0.4.0-rc.2`（`29eacede0b60be1d4943f53ab40854d55a207ffd`）与 `dsh-v0.4.1-alpha.1`（`c66d0951286d8351e85186dc50d660ae2703ba4c`）。两版都保留本插件读取的全部 DOM 标记、槽位锚点、类名前缀与服务方法；无需改选择器。
- 移除原本地特性 `rippleBackground`：删除 `vendor/src/features/home-ripple/` 的 6 个文件（上游 `nwflower/dsh-claude-style` v0.23.4 的 `home-ripple`，MIT）、`vendor/entry.ts` 的 `installRipple` 导入/导出、`scripts/build-vendor.mjs` 的目录读取、`src/00-scope.js` 的默认值、`src/90-install.js` 的安装器与 `src/91-settings.js` 的开关及文案。原因是全屏 WebGL2 画布、半秒字符重排、持续 rAF 与整面 `backdrop-filter: blur(3px)` 遮罩的合成成本，与 0.4.1-alpha.1 收窄 restyle 范围的宿主方向相反。
- 移除两项样式优化：`src/85-md-theme.js` 的 `table[data-dsh-motion-has-thead]` 标记与 document 级 MutationObserver（回到原生 `table:has(thead)`；`:has()` 只在 table 上求值，宿主 0.4.1-alpha.1 的 Markdown 样式本就大量使用 `:has()`）；`src/05-styles.js` 的 composer `contain: style`（不隔离布局回流，无实际收益）。
- 复审保留：纯 CSS `longChatRender`（宿主仍无会话行虚拟化/离屏跳过）、流式 compact Markdown 的 `contain: layout`、公式渲染缓存（rc.2 与 0.4.1-alpha.1 的 `katex.tsx`、`renderTexToReact` 与 `/plugins/.../client.js` 路由未变）、滚动容器替换后的尾部恢复、只读体检、全局 Claude 字体与 Antigravity 底栏外观。
- 新增 `scripts/check-rc2.mjs`（20 项）并接入 `npm run verify`；`scripts/check-prefs.mjs`、`scripts/check-perf.mjs`、`scripts/check-rc1.mjs` 同步更新已移除项与仍保留的契约。

## 2026-12-30 上游增量同步（master `972d02a4`）

自 `252effb` 起评估 15 个上游提交；迁入来自 `a9743d02` 的 0.4.1-alpha.1 兼容细节：

- `features/chat-wait/chat-wait.css`：圆点 `.dsh-claude-chat-wait-dot` 增加 `corner-shape: round`，对抗 0.4.1-alpha.1 宿主全局 `corner-shape: superellipse(1.5)` 对满圆的形变。
- `src/84-fold.js`（本地折叠实现）：`rollShut` 的关闭确认接受 `body.hasAttribute('hidden')`，与上游 `fold-glide.ts` 同义。
- `src/85-md-theme.js`：行内代码 `padding: 1px` → `1px 4px`，跟随上游 `typography.css`。
- `vendor/src/contracts/dom.ts` 与 `engine/chat-dom.ts`：新增 `INBOX_ADMITTING_SELECTOR` 并纳入 `CHAT_READER_MESSAGE_ROW_SELECTOR`（本地裁剪版，当前无调用方）。
- 本插件满圆控件同步补 `corner-shape: round`：设置页开关轨道/圆钮、Antigravity 发送/停止按钮。
- 未迁入：`225272b7`（composer-markdown）、`479f0fbe`（header-band）、`04028867`（effort 档位色）、`972d02a4`（session-panel 文件输出追踪）以及 `a9743d02` 的品牌/权限/消息操作/sodium/进程列等未移植特性；数据刷新、发布与 CI 提交不适用。
- 测试：`scripts/check-rc2.mjs` 增加 5 项断言（共 25 项）。

## 0.4.1-alpha.2 宿主契约复核（2027-01-01）

- 核对基线：`deepseek-ai/deepseek-harness` 标签 `dsh-v0.4.1-alpha.2`（`361c7c02f1cdfd9afb63042cbbdf7f909d127754`）。本轮没有修改 `vendor/src` 下的任何文件；宿主变化由插件自身的 `src/80-send-snapshot.js`、`81-send-shape.js`、`82-send-morph.js`、`83-send-flight.js` 与 `99-antigravity-composer.js` 适配（嵌套 `.draft` 滚动容器、`pathWithin` 索引路径与克隆草稿区高度钉住、fitted bubble 内层绘制面、展开态 Enter、可展开输入框/附件条右侧避让与卡片 `flex: 0 1 auto`）。
- `vendor/src/contracts/dom.ts` 与 `engine/chat-dom.ts` 仍保留 alpha.1 的 `INBOX_ADMITTING_SELECTOR` 契约；`ui-tool` 新增的 `headerAccessory` 缩略图位于 `DisclosureRow` 折叠触发区之外，不影响本插件折叠逻辑。
- 新增 `scripts/check-alpha2.mjs`（13 项）并接入 `npm run verify`；跟进上游 `bdc47849` / `093c14bb` 的 composer 适配。
