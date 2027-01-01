# devlog

## 2027-01-01 · 合并 `dev` 到 `main`，同步 `0.4.4-dev.1` 预览内容

**合并**：将 `dev` 的 `acb79fc`（合并 `ci` `4ddd879` 的 0.4.1-alpha.2 适配与 Markdown 主题暂关，并发布 `0.4.4-dev.1` 预览版，附 `scripts/check-alpha2.mjs` CRLF 兼容修正）以 `--no-ff` 合入 `main`。版本保持预览版 `0.4.4-dev.1`，本次不打正式版标签。冲突仅在 `docs/devlog.md` 与 `package-lock.json` 的记录/版本行：devlog 保留双方条目，`package.json`、`package-lock.json` 与 README 徽章分别为 `0.4.4-dev.1`、`0.4.4`；源码无冲突。验证：`npm run build`（vendor 233658 字节、21 片段、`client.js` 552937 字节）、`npm run check`、`npm run verify`（**370 项 ok**，含 `check-alpha2` 13 项）、`npm run smoke` 全绿，产物 `API_VERSION` 为 `0.4.4-dev.1`。

## 2027-01-01 · 合并 `ci` 到 `dev`，发布 `0.4.4-dev.1` 预览版

**合并**：将 `ci` 的 `4ddd879`（适配 DSH 0.4.1-alpha.2、暂关 Markdown 主题、新增 `check-alpha2.mjs` 契约并接入 `verify`）以 `--no-ff` 合入 `dev`。冲突仅在 `docs/devlog.md` 与 `package-lock.json` 的版本记录：devlog 保留双方条目并补充本说明，`package.json`、`package-lock.json` 版本号统一抬到预览版 `0.4.4-dev.1`，README 徽章为 `0.4.4`；源码无冲突。另将 `scripts/check-alpha2.mjs` 中 Antigravity 卡片收缩的多行断言改为 `\r?\n` 兼容 Windows `core.autocrlf=true` 下的 CRLF 检出（断言含义不变）。验证：`npm run build`（vendor 233440 字节、21 片段、`client.js` 552620 字节）、`npm run check`、`npm run verify`（**370 项 ok**，含 `check-alpha2` 13 项）、`npm run smoke` 全绿，产物 `API_VERSION` 为 `0.4.4-dev.1`。

## 2027-01-01 · 跟进上游 bdc47849 / 093c14bb 的 alpha.2 composer 修复

**上游来源。** `bdc47849`（输入框高度布局与首页托盘比例）与 `093c14bb`（输入框展开与已归档删除过滤）中适用于本插件的部分：`send-snapshot.ts` 用 `pathWithin` 解析嵌套滚动容器并钉住克隆草稿区高度；`inline.css` 让附件条避让 `--dsh-composer-attachment-clearance`；卡片改为 `flex: 0 1 auto`，避免 alpha.2 宿主 `flex: 1 1 auto` 在 hero 布局中把卡片撑满。上游自有 composer 主题的高度/过渡规则、归档删除过滤、角色工坊与移动端页签等未移植。

**本插件落地。** `src/80-send-snapshot.js` 新增 `pathWithin`，`chatSendSurface` 与 `snapshotComposer` 改用索引路径；克隆滚动区用 `chatSendElementAt(clone, scrollPath)` 取得并钉住 `height` / `min-height:0` / `max-height:none`；`82-send-morph.js` 继续通过 `snapshot.draftScroll` 恢复长草稿滚动位置。`src/99-antigravity-composer.js` 的卡片增加 `flex: 0 1 auto`，附件条 `margin-right` 改为 `calc(12px + var(--dsh-composer-attachment-clearance, 0px))`。

**验证。** `scripts/check-alpha2.mjs` 增至 13 项；`npm run build` 产出 vendor `232506` 字节、`client.js` 21 片段 `550478` 字节；`npm run verify` 370 ok / 0 FAIL，`check`、`smoke`、`git diff --check` 全部通过。改动未提交未推送。

## 2027-01-01 · 适配 DSH 0.4.1-alpha.2（InputBar .draft、fitted 用户气泡、展开态 Enter）

**基线。** 上游标签 `dsh-v0.4.1-alpha.2`（`361c7c02f1cdfd9afb63042cbbdf7f909d127754`）相对 `alpha.1`（`c66d0951286d`）共 380 个提交、2033 个文件变动；其中 `packages/client` / `packages/contracts` 变动 459 个文件、133 个 `src` 文件。本机实机日志仍为 0.4.0-rc.2，本轮按源码对照 + 离线契约检查完成。

**适配内容。** ① 发送快照：`ui-conversation` 的 `InputBar` 把 `[data-input-scroll]` 收进新的 `.draft` 包裹层，`snapshotComposer` 由 `scroll.parentElement !== card` 改为 `scroll.closest(DOM.COMPOSER_CARD) !== card`，并保存克隆后的 `draftScroll`，`startMorph` 飞入时恢复长草稿滚动位置。② 展开态输入：卡片新增 `data-composer-expandable` / `data-composer-expanded` 与展开/收起按钮，展开态普通 Enter 插入换行；`83-send-flight.js` 的 Enter 捕获在 `data-composer-expanded` 卡片上跳过，发送按钮路径不变。③ fitted 用户气泡：`UserMessageBubble` 对纯文本消息使用 `fit`，外层 `[data-message-bubble]` 只负责裁剪，背景/内边距移到内层 `.lines`，并可带 `translateX` 偏移；`ChatView` 的 `UserMessageBubble.Group` 仅提供 context、不增加 DOM。发送形态新增 `chatSendBubblePaint` / `chatSendPaintX`：外层继续作为落点几何与 `data-message-bubble` 身份，背景、内边距、文本探针与克隆文字改取实际绘制面；`maxContentWidthOf` 与 `chatSendTextWindows` 同步接收绘制面。④ Antigravity：对 `[data-composer-card][data-composer-expandable]` 的输入与占位符保留 32px 右侧留白，避免新按钮压字。

**未改动与评估。** `flow-motion` 的 `held` 调整与 `use-chat-viewport` 的 `data-input-fold` 不改变本插件读取的 `[data-chat-motion]` / 滚动锚点；`ui-tool` 的 `headerAccessory` 缩略图在 `DisclosureRow` 折叠触发区之外；`ui-workspace` 的删除会话/导航、`ui-primitives` 的 Markdown 图片排版改动不在本插件范围，代码块/表格规则未变，且 Markdown 主题仍由两个开关暂时关闭。

**测试与构建。** 新增 `scripts/check-alpha2.mjs`（10 项）并接入 `npm run verify`；`npm run build` 产出 vendor `232506` 字节、`client.js` 21 片段 `549712` 字节，`API_VERSION` 保持 `0.4.3`；`npm run verify` 367 ok / 0 FAIL，`npm run check`、`npm run smoke`、`git diff --check` 均通过。

## 2026-12-31 · 暂时关闭 Markdown 主题（代码块、行内代码与表格）

**改动。** `src/85-md-theme.js` 将样式模板拆为 `MD_CODE_THEME` 与 `MD_TABLE_THEME`，新增 `MARKDOWN_CODE_THEME_ENABLED = false` 与 `MARKDOWN_TABLE_THEME_ENABLED = false`；`MD_THEME` 按两个开关分别拼接，当前为空字符串，`mountMarkdownTheme()` 直接返回空清理函数，不向文档注入 `style#dsh-motion-md-theme`。代码围栏、行内代码 chip、表格边框/宽度、单元格左右留白、表头底色及 `--dsh-claude-inline-code-*` / `--dsh-claude-table-head` 变量均暂时不生效，两套规则原样保留。恢复时把对应开关改为 `true` 并重新构建即可。

**测试与文档。** `scripts/check-perf.mjs` 暴露并断言两个开关均为 false、`MD_THEME` 为空、`MD_CODE_THEME` 与 `MD_TABLE_THEME` 规则仍完整保留；`scripts/check-rc2.mjs` 静态契约确认两个开关关闭且未重新引入 JS `:has()` 标记。README、docs/DETAIL.md 同步说明暂时停用状态。



## 2026-12-30 · 许可证切换为 MIT + NO CLAUDE（MITNC-1.0）

**变更。** 根 `LICENSE` 从 MIT 全文替换为 [the-shop/mitnc](https://github.com/the-shop/mitnc) 冻结的 `MITNC-1.0`（`versions/MITNC-1.0/LICENSE`，SPDX `LicenseRef-MITNC-1.0`）原文，仅将版权行改为 `Copyright (c) 2026 ybtou`。`package.json` 与 `package-lock.json` 根包的 `license` 字段改为 npm 对自定义许可证使用的 `SEE LICENSE IN LICENSE`；第三方依赖与 `vendor/` 等上游代码的 MIT 许可及声明保持不变。

**许可口径。** MITNC-1.0 对一般主体保留 MIT 风格的使用、修改、再分发与商用许可，但将 Anthropic, PBC 及其关联方、代表其行事的人员与相关自动化系统列为 Excluded Party，并保留针对这些主体的文本与数据挖掘权利。该许可证属于 source-available，不是 OSI 认可的开源许可证。README 的许可徽章与「许可」段同步更新。

**范围与验证。** `ci`、`dev`、`main` 三个分支工作树同步更新；各分支版本号不变。改动只涉及许可证、包元数据与文档；三个工作树均通过 `git diff --check` 与 `npm run verify`。

## 2026-12-30 · 合并 `dev` 到 `main`，同步 `0.4.3-dev.1` 预览内容

**合并**：将 `dev` 的 `507e282`（合并 `ci` `7a08d33` 的上游 12-28/29 兼容修复并发布 `0.4.3-dev.1` 预览版，附 `scripts/check-rc2.mjs` CRLF 行尾兼容修正）以 `--no-ff` 合入 `main`。版本保持 `dev` 的预览版本 `0.4.3-dev.1`，本次不打正式版标签。冲突仅在 `docs/devlog.md`、`package.json`、`package-lock.json` 的发布记录与版本行：devlog 保留 `0.4.2` 正式版发布记录与 `dev`/`ci` 新条目；版本文件取 `0.4.3-dev.1`，README 徽章随 `dev` 为 `0.4.3`；源码无冲突。验证：`npm run build`（vendor 233658 字节、21 片段、`client.js` 548820 字节）、`npm run check`、`npm run verify`（**357 项 ok**）、`npm run smoke` 全绿，产物 `API_VERSION` 为 `0.4.3-dev.1`。

## 2026-12-30 · 合并 `ci` 到 `dev`，发布 `0.4.3-dev.1` 预览版

**合并**：将 `ci` 的 `7a08d33`（迁入上游 `dsh-claude-style` 12-28/29 兼容修复：0.4.1-alpha.1 `corner-shape` 满圆、fold 关闭确认接受 `hidden`、行内代码内边距 `1px 4px`、`INBOX_ADMITTING_SELECTOR` 行读取契约；版本号 `0.4.3`）以 `--no-ff` 合入 `dev`。冲突仅在 `docs/devlog.md`、`package.json`、`package-lock.json` 的发布记录与版本行：devlog 保留双方条目，`package.json` 与 `package-lock.json` 改写为 `dev` 预览版本 `0.4.3-dev.1`，README 徽章随 `ci` 为 `0.4.3`；源码无冲突。另将 `scripts/check-rc2.mjs` 两条多行断言由硬编码 `\n` 改为 `\r?\n` 并允许行首空白，兼容 Windows `core.autocrlf=true` 下的 CRLF 检出（仅测试脚本，单行行为不变）。验证：`npm run build`（vendor 233440 字节、21 片段、`client.js` 548230 字节）、`npm run check`、`npm run verify`（**357 项 ok**）、`npm run smoke` 全绿，产物 `API_VERSION` 为 `0.4.3-dev.1`。

## 2026-12-30 · 迁入上游 dsh-claude-style 12-28/29 兼容修复（0.4.1-alpha.1 corner-shape、fold hidden、inline code）

**评估范围。** 上游 `Nwflower/dsh-claude-style` master `972d02a4`（2026-12-30 01:26 +0800），自上次基线 `252effb` 起共 15 个提交逐条评估：核心候选 `a9743d02`（适配 0.4.0-rc.2 / 0.4.1-alpha.1 并移除过时兼容层）、`972d02a4`（session-panel 智能体文件输出追踪）、`225272b7`（composer-markdown 提交期间保持草稿显示）、`479f0fbe`（header-band 标题/控件簇整组收放）、`04028867`（effort 非末位 Max 档位色），其余为测试、数据与 CI/发布提交。

**已迁入（均出自 `a9743d02` 或据其适配）。** ① `chat-wait.css` 给 `.dsh-claude-chat-wait-dot` 的 `border-radius: 50%` 补 `corner-shape: round`：0.4.1-alpha.1 宿主 `corner-shape.css` 在 `@supports (corner-shape: superellipse(1.5))` 下对所有元素与伪元素声明 `corner-shape: var(--dsw-corner-shape)`，满圆会被拉成超椭圆；② `src/84-fold.js` 的 `rollShut` 关闭确认由 `() => !body.isConnected` 改为 `() => !body.isConnected || body.hasAttribute('hidden')`（上游 `fold-glide.ts` 同义改动），宿主保留已隐藏 body 时不再依赖兜底超时；③ `src/85-md-theme.js` 行内代码 `padding: 1px` → `1px 4px`（上游 `typography.css` 对 0.4.1-alpha.1 inline code 的适配；本插件不设 blockquote 自定义竖线，未搬其 `blockquote::before { display:none }`）；④ `vendor/src/contracts/dom.ts` 新增 `INBOX_ADMITTING_SELECTOR = '[data-inbox-admitting]'`，`vendor/src/engine/chat-dom.ts` 的 `CHAT_READER_MESSAGE_ROW_SELECTOR` 按上游加入 admitting 行（本地裁剪版该常量当前无调用方，仅作契约对齐）；⑤ 本插件自有满圆控件同步补 `corner-shape: round`：设置页开关轨道（`999px`）与 `::after` 圆钮（`50%`）、Antigravity 发送/停止按钮（`999px`），对应上游给 primary button 与 scrollbar thumb 补 `corner-shape: round`。上游 `chat-dom.ts` 的 `DISCLOSURE_HAS_ACCESSORY_ATTRIBUTE` / `DISCLOSURE_ACCESSORY_SELECTOR` 只供其自有 DisclosureRow 样式使用，本插件不消费，不迁；断言 `data-inbox-admitting` 的 `check-rc2` 项由「未读取」改为检查 vendored 契约包含 admitting 选择器且本地回声仍按 `data-submission-echo`。

**未迁入及理由。** `225272b7` composer-markdown 草稿保持：本插件没有原位渲染草稿的 composer-markdown 特性；`479f0fbe` header-band：未移植的标题/预设控件簇；`04028867` effort：未移植的档位选择器；`972d02a4` session-panel 智能体模式文件输出追踪：本插件不含 session-panel 文件输出折叠功能；`a9743d02` 的账号/品牌 hero/权限确认/消息操作/sodium/进程列/首页布局/主题其余规则不在本插件范围；`c42d6f9f` CI、`742d5fae` 发布、数据刷新与测试提交不适用。

**测试与文档。** `scripts/check-rc2.mjs` 增加 5 项断言（迭代到 25 项）：等待圆点 corner-shape、设置页开关/圆钮 corner-shape、Antigravity 发送/停止圆角、fold 关闭接受 hidden body、行内代码 1px 4px；同步更新 `README.md`、`docs/DETAIL.md`、`vendor/NOTICE.md`。版本号提升为 `0.4.3`。

**验证。** `npm run build`（vendor `232506` 字节、21 片段、`client.js` `546371` 字节、`API_VERSION 0.4.3`）、`npm run check`、`npm run verify`（**357 ok / 0 FAIL**）、`npm run smoke`、`git diff --check` 全绿。已提交到 `ci`（0.4.3 版本提交），未推送；本机实机仍为 0.4.0-alpha.1，0.4.1-alpha.1 结论来自源码对照 + 离线契约检查。

## 2026-12-29 · 发布 `0.4.2` 正式版（`main`，合入 `dev` 2cd9cb8）

- 合入 `dev` `2cd9cb8`（含 `ci` `7eed27e`）：适配 DSH 0.4.0-rc.1 / rc.2 与 0.4.1-alpha.1，新增 `check-rc1` / `check-rc2` / `check-upstream` 契约并接入 `verify`。
- 迁入上游 `dsh-claude-style` 12-25 修复：等待行归属与吸附、20×20 圆点与 tool-call 默认态、折叠点击通过性、发送捕获收窄与停用按钮排除、engine bus/match-plan 重构。
- 移除水波纹字符背景 `rippleBackground`、表格 JS `:has()` 标记（回归原生 `table:has(thead)`）与 composer `contain: style`，同步设置页、README、DETAIL 与 vendor NOTICE。
- 逐字符淡入维持 0.3.8 原版节奏，保留 `70-reveal-scan.js` 非追加批次按全文比较前后缀的修复。
- 版本由 `0.4.2-dev.1` 去掉预发布后缀得到 `0.4.2`，`package.json`、`package-lock.json`、README 徽章与 devlog 同步；产物 `API_VERSION` 为 `0.4.2`。
- 验证：`npm run build`（21 片段、`client.js` 548469 字节）/ `check` / `verify`（352 项 ok）/ `smoke` 全绿；rc.2 与 0.4.1-alpha.1 为源码对照与离线契约，本机实机仍为 0.4.0-alpha.1。

## 2026-12-28 · 发布 `0.4.0` 正式版（`main`，合入 `dev` 1ae2f2e）

- 适配 DSH 0.4.0-alpha.1：`runningCallsFromNodes()` 替代被移除的 `ChatSnapshot.legacy.runningCalls`，公式缓存 `BODY_RE` 兼容 `katex.default.renderToString`，`longChatRender` 只作用顶层行；`engines.dsh` 为 `>=0.3.0-alpha.1 <0.5.0`，保持 rc.3~rc.5 兼容。
- 等待行改为六态 corner-dots；折叠时长按可见位移平方根计算（120ms 下限），跟随按钮避让输入区栈。
- 移除无收益或负收益的优化模块（long-chat、session-gate、hover-guard、css-defuse、light-guard-css、stream-trim、background-sleep、lazyMedia 与冷归档）；保留公式缓存、字体、底栏外观、水波纹与只读体检。
- 逐字符淡入回退到 0.3.8 原版并修复 Markdown 行内闭合导致的整段全亮；宿主端与 vendor 侧修复一并合入。
- 版本由 `0.4.0-dev.1` 去掉预发布后缀得到 `0.4.0`，lockfile 与 README 徽章同步，产物 `API_VERSION` 为 `0.4.0`。
- 校验：check / build / verify / smoke 全绿；真机表现以用户实测为准。

## 2026-12-29 · 合并 `ci` 到 `dev`，同步 `0.4.2` 更新（`0.4.2-dev.1`）

**合并**：将 `ci` 的 `7eed27e`（适配 DSH 0.4.0-rc.2 / 0.4.1-alpha.1、移除水波纹背景与表格 JS `:has()` 标记及 composer `contain: style`、版本号 `0.4.2`）以 `--no-ff` 合入 `dev`。仅 `README.md`、`package.json`、`package-lock.json` 的版本行冲突：README 徽章取 `0.4.2`，`package.json` 与 `package-lock.json` 改写为 `dev` 预览版本 `0.4.2-dev.1`；`docs/devlog.md` 自动合并并保留 `ci` 原条目，源码无冲突。

## 2026-12-29 · 适配 DSH 0.4.0-rc.2 / 0.4.1-alpha.1 并复审优化收益（移除水波纹、表格 JS 标记与 composer containment）

**源码核对基线。** 从 GitHub 拉取 `deepseek-ai/deepseek-harness` 标签 `dsh-v0.4.0-rc.2`（`29eacede0b60be1d4943f53ab40854d55a207ffd`，相对 rc.1 27 个提交）与 `dsh-v0.4.1-alpha.1`（`c66d0951286d8351e85186dc50d660ae2703ba4c`，相对 rc.2 约 329 个提交、客户端 579 个文件变化），与 `ci` 当前基线逐包比对。两版都没有破坏本插件读取的 DOM 标记、槽位锚点、类名前缀、`settings.section`、`sessions.binding`、`sessionStats` 投影、`clientModules.fetchBundle`（仍为 `/plugins/.../client.js`）与 `connection.fetch.register`；`engines.dsh` 仍为 `>=0.3.0-alpha.1 <0.5.0`，已覆盖到 `0.4.1-alpha.1`，版本号提升为 `0.4.2`。本机实机仍为 DSH Desktop Beta 0.4.0-alpha.1，rc.2 与 0.4.1-alpha.1 均为源码对照 + 离线契约检查，未做实机验证。

**rc.2 核心变化。** rc.2 只改 14 个客户端核心源文件：① `--dsh-frame-leading-clearance` 在 `.frame` 上建立、只由标题行使用，`.sidebarCol` / `.rightbarCol` / `.bottomRow` / `.overlayLayer` / `.leadingSeat` / `.handle` 及 `ConversationRoot` 的 `.body` 等重置；② Windows 标题栏样式从 `html[data-windows-titlebar]` 选择器改为 `SidebarRoot` 的 `windowsTitlebar` 模块类，`html[data-windows-sidebar-collapsed] [data-windows-menu]` 只给独立菜单宿主 `--dsh-windows-menu-start: 84px`；③ `ui-sidebar-right` 新增 `data-sidebar-right-split`，单栏面板的 `--dsh-sidebar-width` 固定为 `100%`；④ `turn-tail` 的分支可用性改为「有最终文本答复且不是 `interrupted`」，`turn-max-tokens` / `MessageIconActions` 只改注释；⑤ `ChatView.module.css` 为 `[data-inbox-admitting]` 等增加相邻间距规则；⑥ 新增 `docs/core-guidelines/frontend.md` F.2「Limit style recalculation to what the interaction changes」。本插件不读取任何被移动的变量、Windows 属性或右侧栏标记，无需改代码；在 `scripts/check-rc2.mjs` 中固定这些不复用旧选择器的事实。

**0.4.1-alpha.1 核心变化与适配结论。** 客户端核心的改动集中在 Cordis 内部接口（`fiber.isReady` / `isDisposed` / `isLive`、`ctx.use(Loader)`）、视觉 token（圆角改为 `--dsw-corner-radius-scale` 缩放值、链接/列表/行内代码/引用排版）、失败诊断展开、`ui-conversation` 输入队列与 inbox 拆层、`DisclosureRow` 的 `data-blank-expands` 空白点击区（`.header[data-blank-expands] > .row::after` 覆盖整行）以及 `ChatFlow` 的行序调整。对本插件的影响逐项核对：① `ChatNodeSeat` 仍写 `data-chat-flow-key` / `data-chat-empty` / `data-chat-motion` / `data-turn-process-member` 等；② `MessageItem` 继续写 `data-submission-echo` / `data-pending-steering`，新增 `data-inbox-admitting` 只落在宿主投影的 admitting 行，本地 `PendingSubmissionBubble` 仍保留 `echo`；③ `data-chat-steering-batch` 同时由 `ChatNodeSeat` 的 flow 行与 `MessageItem` 的用户行写出，本插件不依赖该属性；④ `DisclosureRow` 的 `data-disclosure-row`、`aria-expanded`、`data-expandable` 与 `data-disclosure-header` 不变，空白点击仍以 `.row` 为目标；⑤ `ChatFlow` 仅在 `RunningStatus` 有可见内容或输入时渲染运行行，等待行用 `observeMatches('[data-chat-running]')` 发现，无启动时序问题；⑥ `ModelSelect.tsx` 未变，`data-slot='conversation.input.model'` / `data-plugin='@deepseek-ai/dsh-client-ui-model-selection'` / `[data-document-portal] > [data-model-menu]` 锚点仍在，Antigravity 皮肤无需改选择器；⑦ `renderTexToReact` 的源码与两种打包形态锚点未变，`clientModules.fetchBundle` 仍在同一 `/plugins/.../client.js` 路径服务，公式缓存继续有效；⑧ `settings.section` 插槽与 `sessions.binding` / `sessionStats` 投影仍存在。`0.4.1-alpha.1` 下 `ui-chat` 的 `ChatView.tsx` 把 `pendingInputs` 与 `admittingInputs` 分开渲染、给 `data-chat-motion` 条件增加 `admittingInputs.length > 0`，本插件的折叠让位、成员行淡入让位与回声抓取均按现有标记继续成立。

**收益复审与移除。** 保留有收益的：`longChatRender`（0.4.x 宿主仍没有会话行 `content-visibility` 或虚拟化；纯 CSS、无 JS 观察器，`data-chat-empty` 空占位仍排除）、流式 compact Markdown 的 `contain: layout`（宿主无同等 containment，隔离流式正文重排）、公式渲染缓存（rc.2 / 0.4.1-alpha.1 的 `katex.tsx`、`renderTexToReact`、bundle 路径未变；仍是唯一跨渲染跳过 KaTeX 编译与 `DOMParser` 的途径）、`87-tail-restore.js` 尾部恢复、只读 `scan` 体检、全局 Claude 字体与 Antigravity 底栏外观（只注入 CSS/字体，无常驻观察器）。移除三类负优化：① **水波纹字符背景** `rippleBackground`：全屏 WebGL2 画布、每半秒字符重排、持续 rAF、尺寸/可见性/主题观察者，以及覆盖整个对话区的 `backdrop-filter: blur(3px)` 遮罩，在 0.4.1-alpha.1 收窄 restyle 方向下成本最高且不属于动效核心；整模块删除 `vendor/src/features/home-ripple/`（6 个文件）、`vendor/entry.ts` 的 `installRipple` 导入/导出、`scripts/build-vendor.mjs` 的目录读取、`src/00-scope.js` 的默认偏好、`src/90-install.js` 的安装器与 `src/91-settings.js` 的开关及中英文案。② **表格 JS `:has()` 标记**：删除 `85-md-theme.js` 的 `MD_TABLE_HEAD_ATTR`、`markMarkdownTables`、`markdownMutationRelevant` 与 document 级 `subscribeMutations`，表头主题回到原生 `table:has(thead)`；`:has()` 只在 table 元素上求值，宿主 0.4.1-alpha.1 自己的 Markdown 样式已大量使用 `:has()`，JS 观察器却要在 `document.body` 上为每次新增节点扫描 `querySelector('table, thead, tbody')`，净成本为负。③ **composer `contain: style`**：只隔离 CSS 计数器与引号，不隔离布局回流，对「composer reflows stay local」无实际收益，删除该规则。

**测试与文档。** 新增 `scripts/check-rc2.mjs`（20 项契约，覆盖引擎范围、rc.2 迁移的宿主钩子不再被读取、0.4.1 的 flow/回声/披露行/数据流让位与 Antigravity 锚点、原生 `table:has(thead)`、composer 不再 containment、水波纹彻底移除、公式缓存锚点）并接入 `package.json` 的 `verify`；`scripts/check-perf.mjs` 删除水波纹样式断言、更新表格/底栏断言与 `__PERF__` 暴露面；`scripts/check-prefs.mjs` 从助手开关循环与 reduced-motion 清单中删去 `rippleBackground`，把 `rippleBackground` / `installRipple` / `markMarkdownTables` 列入退役项，并断言默认助手只剩 `longChatRender` / `claudeFont` / `antigravityComposer`；`scripts/check-rc1.mjs` 的表头表格正则改为匹配 `table:has(thead)`。同步更新 `README.md`、`docs/DETAIL.md`、`vendor/NOTICE.md` 与本节记录；删除 `vendor/src/features/home-ripple/` 后 `vendor/bundle.js` 与 `client.js` 重新构建。

**验证。** `npm run build`（vendor `232270` 字节、21 片段、`client.js` `546029` 字节、`API_VERSION 0.4.2`）、`npm run check`、`npm run verify`（**352 ok / 0 FAIL**，含 `check-rc2` 20 项与 `check-upstream` 19 项）、`npm run smoke`、`git diff --check` 全绿。已提交到 `ci`（功能提交 `efe7fe1`，随后版本号提升到 `0.4.2`），未推送；本机仍为 0.4.0-alpha.1 实机。

## 2026-12-27 · 迁入上游 dsh-claude-style 12-25 修复（等待行归属、折叠点击、发送捕获、引擎总线）

**评估范围。** 上游 `Nwflower/dsh-claude-style` master 仍为 `252effb`（2026-12-27 18:17 +0800）；自上次同步基线 `092f0e6` 起逐一阅读触及已移植特性的补丁：`chat-wait` 的 `68b7182f`、`565a62c6`、`fd5e8012`、`ba6d9210`，`chat-reveal` 的 `35cdb911`，`chat-send` 的 `422fcd58`，`chat-fold` 的 `8f1122da`，engine 的 `a4994172`、`3af9a5da`、`5a744f7c`、`5c4e2021`、`fb235e85`、`dc536c9a`、`7e036d44`、`ae21a26b`、`537b8992`、`04787bf5`。其余大量提交属主题/品牌/模型/吉祥物/设置/通知/测试/数据刷新，不在本插件范围。

**已迁入。** 1) `ba6d9210` 等待行归属与吸附：`vendor/src/features/chat-wait/chat-wait.ts` 以三方合并方式带入（基线 `ba6d9210^`），新增 `OwnershipWatch`：每个运行行监听所在 flow 槽的 `childList`/`characterData`/相关属性，内容调序、隐藏/显示或属性变化时清 `watch.verdict` 并同批重判；`write()` 每拍清 verdict 以覆盖 CSS、动画与媒体查询引起的可见性变化；删除按结构形状缓存一秒的 `tailVerdicts` / `foreignVerdicts` / `shapeOf` / `tailOf` / `foreignLineOwns`。保留本地 rc.3/rc.4 的 `markRunningParts`、`hostParts` 还原与内联 `release`。`running-owner.ts` 直接取上游新版（保留 CRLF）：替换文案要求 `textContent.trim() !== ''`；未带本插件标记的宿主 words 直接 `return !words.checkVisibility(VISIBILITY)`，带标记时移除→探测→`finally` 恢复。2) `68b7182f` 等待圆点：`corner-dots-player.ts` 的 `LOADER_SIZE` 18→20，`chat-wait.css` 的 loader 18×14→20×20；`turn-activity.ts` 在 `newest === 'tool-call'` 时改用 `default` 状态；`scripts/check-rc5.mjs` 的圆点尺寸断言改为 `0.8333333333333334px`。3) `8f1122da` 折叠点击：`src/84-fold.js` 把 `shutting` 分支从 `foldControlAt` 之前移到控件识别、rc.1 选区保护与 `DOM.STREAMING` 检查之后，`queued = control`、`intent = null` 后移；收起动画期间只延后另一个折叠控件的点击，链接、复制等操作保留原始点击（含修饰键与用户激活），不再被捕获阶段吞掉。`scripts/check-perf.mjs` 的 fold 夹具新增通过性/排队行为测试：收起中点击 link、copy 不 `preventDefault`、不停止传播、正常计数且不重放；第二次折叠点击仍排队，动画结束后重放并重新打开。4) `422fcd58` 发送快照收窄（按本地实现适配）：`src/40-dom.js` 的 `findComposerInput(scope = document)` 支持限定范围；`src/83-send-flight.js` 的 `captureOrigin(target)` 先从 `target.closest(DOM.COMPOSER_CARD)` 取按下的卡片再取输入框，Enter 仅在 `event.target.closest(DOM.COMPOSER_INPUT)` 内触发；点击仍按宿主 `button[class*="_primary"]` 但新增 `button.querySelector(':scope > svg > rect') !== null` 排除 rc.1 给独立停止按钮也加的 `_primary` 类，只对发送键 `captureOrigin(button)`；`src/80-send-snapshot.js` 在 `surface.element === card` 时复用已测 `box`。未搬上游 `collect()`/`rectOf()` 重构（本地 `snapshotComposer` 结构不同）。5) engine：`vendor/src/engine/bus.ts`、`match-plan.ts` 直接取上游 master（原本与 `092f0e6` 逐字节相同），新增 `selector-features.ts`；等价带入 `a4994172`（`selectorFeatures` / `indexableAttribute` / `partTokens` / `recordMatch`，混合大小写属性不索引而交给 `Element.matches`）、`3af9a5da`（订阅改为单个插入有序 Set，观察选项按 target 原地 `observe`，`takePendingMutations` 保留未送达记录）、`5a744f7c`（合并选择器注册与批次分发，bus.ts 512 行、match-plan 238 行）。本地精简的 `host-seats.ts`（255 行）只用 `observeMatches` / `subscribeMutations`，无需改动。6) `vendor/entry.ts` 新增离线测试导出 `foreignRunningLineOwns`；新增 `scripts/check-upstream.mjs`（19 项：等待行/圆点/折叠/发送/engine 静态契约 + 5 个 plain-object 行为场景验证归属判定与标记恢复），接入 `npm run verify` 末尾。

**未迁入及理由。** `35cdb911` 揭示容量统一：本地揭示引擎为自研 `src/70-reveal-scan.js` / `71-reveal.js`，`CHAT_REVEAL_BURST_LIMIT=10000`、`CHAT_REVEAL_ACTIVE_LIMIT=12000`，且有 `pendingRuns` 队列并故意把超大到达切到队列容量（代码注释记录了实测原因），与上游「绝不部分淡入超大到达」方向相反。`5c4e2021` scroll-owner 重构：本地已拆成 `engine/scroll/{holds,gestures,write,source,submission,handback,intent-shape}.ts` + 159 行 `scroll-owner.ts`，与上游合并 Map 的重构功能等价，纯重构且无 rc.1 兼容问题。`fb235e85` stylesheet/sheet-rewrite：本插件未 vendor 这两个文件。`fd5e8012` 插件扩展 API 不适用于本插件；`565a62c6` 仅删 `corner-dots.ts` 未用导出；`dc536c9a` 仅清理导出；`7e036d44` page-scale 依赖未 vendor 的 `scaled-layer.ts`；`537b8992` 的 scheduler 本地已裁剪；`04787bf5` host-services 本地精简无相关绑定。

**验证。** `npm run build`（vendor 264111 字节、21 片段、client.js 581072 字节、`API_VERSION 0.4.0-ci`）、`npm run check`、`npm run verify`（**338 ok / 0 FAIL**，含 `check-upstream` 19 项与 rc.1 12 项）、`npm run smoke`、`git diff --check` 全绿。版本号保持 `0.4.0-ci`；未提交、未推送；本机实机仍为 DSH 0.4.0-alpha.1，未在 rc.1 实机验证。

## 2026-12-27 · 适配 DSH 0.4.0-rc.1（布局宽度隔离、输入栏包装层、披露行选区保护）

**源码核对基线。** 从 GitHub 拉取 `deepseek-ai/deepseek-harness` 标签 `dsh-v0.4.0-rc.1`（`a27af8b2726eccfcbdbffc1c79b5100248bb81bc`，2026-12-26），与 `dsh-v0.4.0-alpha.1`（`e018ed8b99`）逐包比对；参考上游 `Nwflower/dsh-claude-style` 的兼容提交 `796452d`。本机安装的 DSH Desktop Beta 仍是 `0.4.0-alpha.1`，本轮为源码对照 + 离线夹具验证，未在 rc.1 实机运行。`engines.dsh` 仍为 `>=0.3.0-alpha.1 <0.5.0`，已覆盖 rc.1；版本号保持 `0.4.0-ci`。

**兼容改造。** 1) `src/05-styles.js`：`longChatRender` 的 `content-visibility` 选择器改为 `[data-chat-flow] [data-chat-flow-key]:not([hidden]):not([data-chat-empty])`；rc.1 用 `data-chat-empty` 标记未结束 Turn 的 `turn-process` 行并钉在高度 0，空占位不参与离屏跳过。2) `src/85-md-theme.js`：表头表格 `max-width` 从 `var(--dsh-chat-content-width, 100%) !important` 改为 `100% !important`；rc.1 在 `.column > *` 与输入卡片内重置宽度变量，表格在 rc.1 与旧宿主上都按 Markdown 盒宽（即列宽）封顶。3) `src/84-fold.js`：document 捕获阶段的点击处理在识别披露行之后镜像 rc.1 `DisclosureRow.toggleFromRow` 的选区保护——`event.detail > 0` 且 `document.getSelection()` 非折叠、锚点在行内时直接返回，不 `preventDefault`、不起高度动画，把这次点击留给宿主（否则宿主不折叠而插件会滚动收起）。4) 核对后无需改动：Antigravity 皮肤（`src/99-antigravity-composer.js`）的模型位、排序与附件规则都从 `[data-slot='conversation.input.model']` / `[data-slot='conversation.input.attachments']` 插槽锚点与卡片直接子行 `.row` 出发，rc.1 新增的 `.model` / `.attachments` 包装是插槽锚点之上的 `display: contents` 层；`AG_MAIN_COMPOSER_BAR` 依赖的 `card + dock` 直接子级结构未变；`--dsh-composer-card-max-width` / `--dsh-composer-side-clearance` 的使用点在 `.composerHero` / `.heroWorkspaceRow`，不在被重置层级。设置页 focus 用 `--dsw-focus-ring-color` 且无 `!important`，宿主 rc.1 的 `html body [data-dsh-pointer-focus]:focus-visible:not(:read-write)` 特异性更高，指针点击抑制照常生效。`vendor/src` 依赖的 DOM 标记、`MarkdownText` / `CodeBlock` 根类名、`katex.tsx`、`ModelSelect`、`sessions.binding`、`settings.section`、`clientModules.fetchBundle`、`connection.fetch.register` 均未变；上游 `ba6d921`（chat-wait）、`5c4e202`（scroll-owner）、`fb235e8`（stylesheet）等重构不是 rc.1 兼容所需，不移植。

**验证与测试修正。** 上一轮 devlog 记载 `check-alpha1.mjs` 已接入 `verify`，实际 `package.json` 的 `verify` 并未包含它，且脚本自身有三处缺陷（CJS 公式形态替换写成 `k.default.renderToString`、`hostLikeCode` 未定义、`0.5.0-alpha.1` 的引擎范围断言在 `includePrerelease` 语义下不成立）。本轮修复并真正接入：`npm run verify` 末尾追加 `node scripts/check-alpha1.mjs && node scripts/check-rc1.mjs`。`check-alpha1.mjs` 14 项通过；新增 `scripts/check-rc1.mjs` 12 项契约断言（engines 覆盖 rc.1、`data-chat-empty` 排除、表格 `max-width: 100%`、折叠选区保护及其顺序、模型/附件槽不依赖直接子级、底栏行规则、设置页焦点 token 与宿主 pointer-focus 归属），并检查这些标记已进入构建产物 `client.js`；`scripts/check-perf.mjs` 的 `clickControl` 事件补 `detail: 1`，在 fold 夹具里加四段行为测试：未折叠选区在行内时插件不拦截、不产生动画、`preventDefault` 为假；选区折叠后正常展开、再点正常收起并回到关闭态。同步更新 `README.md` 与 `docs/DETAIL.md`。

**验证。** `npm run build`（vendor 269591 字节、21 片段、client.js 585595 字节、`API_VERSION 0.4.0-ci`）、`npm run check`、`npm run verify`（314 ok / 0 FAIL）、`npm run smoke`、`git diff --check` 全绿。未提交、未推送；未在 rc.1 实机验证。
## 2026-12-28 · 合并 `ci` 到 `dev`，发布 `0.4.1-dev.1` 预览版

**合并**：`ci` 的 rc.1 适配与上游修复合入 `dev`，基数 `1ae2f2e`，`--no-ff`；唯一冲突在 `docs/devlog.md`，其余源码自动合入。版本由 `0.4.0-ci` 改写为 `0.4.1-dev.1`，lockfile 与 README 徽章同步。

## 2026-12-24 · 合并 `ci` 进 `dev`：DSH 0.4.0-alpha.1 适配与优化模块收益审查（`0.4.0-dev.1`）

**合并**：`ci` 的 5 个提交（`29ce8b2` → `5b63115`）合入 `dev`，基数 `d1dda6a`，`--no-ff`，无冲突（`dev` 是 `ci` 的祖先）。各提交自身记录见下面 `ci` 的条目；本条只记合并本身。

- `29ce8b2`：同步上游等待动画与折叠策略并适配 rc.5——等待行改为六态 corner-dots（`corner-dots.ts` / `corner-dots-player.ts`），折叠时长按可见位移平方根计算（120ms 下限），跟随按钮避让输入区栈。
- `8aa2a00`（经 `5df45e1` 合入）：精简优化模块并修复动效与宿主遗留缺陷——移除 `86-long-chat.js`、`89-session-gate.js`、`35-idle.js`、`100-hover-guard.js`、`94-css-defuse.js`、`95-light-guard-css.js`、`96-stream-trim.js`、`93-background-sleep.js`；分支期间逐字符淡入引擎回退到 0.3.8 原版，并修复 Markdown 行内闭合整段全亮。
- `cdfd117`：适配 DSH 0.4.0-alpha.1——`runningCallsFromNodes()` 替代被移除的 `ChatSnapshot.legacy.runningCalls`、公式缓存 `BODY_RE` 兼容 `katex.default.renderToString`、`resolveHostHome()`、`longChatRender` 只作用顶层行；`engines.dsh` 放宽为 `>=0.3.0-alpha.1 <0.5.0`；移除 `lib/archiver.js` 与 `92-lazy-media.js`。
- `5b63115`：版本号改为 `0.4.0-ci`。
- 版本：合并后按 dev 规则改为 `0.4.0-dev.1`，lockfile 用 `npm install --package-lock-only` 同步，README 徽章用基版本 `0.4.0`。
- 校验：check / build / verify / smoke 全绿；真机表现以用户实测为准。


## 2026-12-24 · 适配 DSH 0.4.0-alpha.1 并完成优化模块收益审查（0.4.0-ci）

**源码核对基线。** 从 GitHub 拉取 `deepseek-ai/deepseek-harness` 标签 `dsh-v0.4.0-alpha.1`（`e018ed8b99eca2bef24dcd5299146e4e9ab002c4`），与 `dsh-v0.3.0-rc.5`（`42235f1`）逐包比对源码；参考上游 `Nwflower/dsh-claude-style` 的兼容提交 `092f0e6`。`engines.dsh` 放宽为 `>=0.3.0-alpha.1 <0.5.0`（宿主 semver 检查启用 `includePrerelease: true`），保持 rc.3~rc.5 全部兼容。

**兼容改造。** 1) alpha.1 删除 `ChatSnapshot.legacy`（含 `runningCalls`），`vendor/src/engine/host-chat.ts` 新增 `runningCallsFromNodes()`：从 `snapshot.nodes.values()` 取 `kind: "tool-call"`、非 `hidden`、`data.root` 无 `kind`（`isRunningTool` 规则）且 `turn` 为数字的进行中调用，按 `anchorSeq` 排序；rc.3~rc.5 的 `legacy.runningCalls` 仍优先，`contracts/services.ts` 同步补 `HostChatNode`。2) 设置页 focus 轮廓改用仍存在的 `--dsw-focus-ring-color`。3) 公式缓存 `BODY_RE` 兼容 `katex.default.renderToString`，并用 alpha.1 `katex.tsx` 按宿主同款压缩方式实测命中。4) `lib/host.js` home 目录解析新增 `resolveHostHome()`（优先 `sessionPersistence.config.root` 的 sessions 父目录，其次 `dshHomePath()`，最后 `DSH_HOME`）。5) 纯 CSS `longChatRender` 从 `[data-chat-turn]` / `[data-step-process]` 改为只作用 `[data-chat-flow]` 下顶层 `[data-chat-flow-key]:not([hidden])`，过程组内行与宿主折叠行显式 `content-visibility: visible`，避免嵌套占位与宿主折叠冲突。

**收益审查与模块剔除。** 保留并实测有收益的：八项动效、等待行与六态 corner-dots（修好 alpha.1 断点后恢复工具活动识别）、平滑跟随（宿主 `followTail()` 默认仍为 `instant`，WAAPI 列滑动仍消除硬跳）、纯 CSS `longChatRender`、公式渲染缓存、全局字体、底栏外观、水波纹与只读体检。移除无收益或负收益的：`lazyMedia`（alpha.1 宿主 `ui-primitives` 的 Markdown 图片与 `ImagePreview` 已原生写 `loading="lazy"` / `decoding="async"`，仅剩视频 `preload=metadata` 的边缘增量，不值得保留 MutationObserver 与防抖扫描）；目录冷归档 `lib/archiver.js` 与 `/archive/*` 路由、`97-maintenance.js` 的归档 UI（只移动目录不释放磁盘，也不清理 alpha.1 的 `sessionQuery` 索引与 write-behind `session_projcache` 域缓存，与宿主官方归档并存会状态漂移）；只读 `lib/scanner.js` 体检、`lib/config-store.js` 的 home 解析与字体路由保留。宿主路由现全部为 GET/HEAD。

**验证。** 新增 `scripts/check-alpha1.mjs` 并接入 `npm run verify`（alpha.1 无 legacy 快照的 `nodes.values()` + `anchorSeq` 排序、settled/hidden/跨 turn 过滤、公式锚点两种打包形态、引擎范围、已删模块与只读路由断言）；同步更新 `check-rc3/rc4/rc5` 的 engines 断言、`check-prefs`、`check-perf`、`check-host`。`npm run build`（vendor 269591 字节、21 片段、client.js 584734 字节、`API_VERSION 0.4.0-ci`）、`npm run check`、`npm run verify`（284 ok / 0 FAIL）、`npm run smoke`、`git diff --check` 全绿。**尚未在真实 alpha.1 进程中做人工观察**；刷新界面后建议确认等待行工具状态、流式平滑跟随、长会话离屏滚动与折叠稳定性。


## 2026-12-23 · 同步上游近期改动并适配 DSH 0.3.0-rc.5（`0.3.5-ci.10`）

**来源与核对基线。** 同步 [Nwflower/dsh-claude-style](https://github.com/Nwflower/dsh-claude-style) 自基线 `a0f0219`（v0.23.4）至 master `092f0e6`（v0.23.5 后，2026-12-23）的 42 个提交中与本插件有关的改动；按用户要求，DSH 兼容核对取自 GitHub 标签 `dsh-v0.3.0-rc.5`（`42235f12`，[deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)）。rc.4→rc.5 只有 7 个提交，除版本号外涉及 `pwsh` 执行期可选 `description`（模型 schema 仍要求）与超时转后台的 shell 结果保持通用终端展示；`SessionEventStream`、client-modules、插槽与对话 DOM 未变。

**等待行 corner-dots（上游 `94ddf8f`）。** `vendor/src/features/chat-wait/` 删除了旧的 `wait-loader-sampler.ts`，新增 `corner-dots.ts`（六态解析式动画）、`corner-dots-player.ts`（每态循环关键帧预计算缓存、WAAPI 合成器循环/接缝 hub 转场、可见性暂停）与 `LICENSE-corner-dots`（MIT，SentaCraft），保留上游导入结构仅将别名改为 `@dsh-smooth-chat/*`。`wait-loader.ts` 改为挂载/播放 `CornerDotsPlayer`，`chat-wait.ts` 通过 `activityChoice()` 同步活动状态（default/search/write/read/code/think）。`tokens.ts` 删除旧四车道令牌，加入 `--dsh-claude-period-dot-{default,search,write,read,code,think}`、`--dsh-claude-duration-dot-hub-{out,in}` 与 `--dsh-claude-ease-dot-hub-{out,in}`；`chat-wait.css` 删除旧车道与关键帧，换成 dots/dot 样式。本地适配：`IntersectionObserver` 在首个 loader 挂载时懒创建、全部释放时断开，避免离线测试加载 bundle 就依赖浏览器全局；由于本插件不携带上游品牌主题，loader 可见性与鲸尾隐藏改按插件 body 印章控制，不再要求 `data-dsh-claude-brand="claude"`。`turn-activity.ts` 同步六态判定，并保留本插件对 rc.4/rc.5 `description` 缺失时回退到 shell 命令首行的处理；`activityWords()` 仍保留给既有测试。

**折叠时长与滚动锚定（上游 `cd27ba8`）。** `src/84-fold.js` 不再固定 200ms，而是按可见位移平方根计算 `foldRollMs`：最低 `duration-reveal` 120ms，400px 及以上保持 200ms，并保留 `ease-out`；移除停顿回卷逻辑，忙期直接取实际时长。高度动画期间给对话滚动容器写入 `data-dsh-motion-fold-rolling`（计数支持并行动画），`src/05-styles.js` 对其声明 `overflow-anchor: none`，结束或卸载时释放。保留行级宿主运动跳过、列上作用域普通披露可折叠、作用域内进程组让位与弹层跳过。上游新增的滚动锚定选择器依赖主题 parts 引擎，本插件按宿主的 `[data-conversation-scroll]` 结构实现。

**跟随按钮避让任务列表（上游 `d81a38f`）。** `vendor/src/features/chat-follow/follow-tail.ts` 读取卡片最近的输入区栈并在 `bottom` 计算中取卡片顶部与栈顶部较小值；`chat-follow.ts` 在测量结果里跟踪该栈并用 `observeSize` 监听尺寸变化，变化时调用调度器（本插件无整页 scheduler 时直接调用 follow 句柄的 `reposition('resize')`）。本地以 DSH 0.3.0-rc.5 的 `ConversationContent.tsx` 中 `[data-composer-seat]` 结构为栈选择器（`COMPOSER_STACK_SELECTOR`），不依赖主题自写的 `data-dsh-claude-part` 标记。

**rc.5 适配与验证。** 新增 `scripts/check-rc5.mjs` 并接入 `npm run verify`，覆盖：rc.5 `pwsh` 省略 `description` 的精确文案与 `code` loader 状态、各工具活动到六态的映射、corner-dots 六态关键帧/状态转场/静态减少动态模式、`chat-follow` 对 `[data-composer-seat]` 栈顶的测量、新许可与 manifest 范围。构建产物：`vendor/bundle.js` 267721 字节、30 个片段、`client.js` 663744 字节、`API_VERSION = '0.3.5-ci.10'`。`npm run check` 通过；`npm run verify` 353 项全部通过（`check-perf` 的折叠断言更新为 120ms 下限/100px 绘制高度，并新增滚动锚定持有与释放断言）；`npm run smoke` 通过；`git diff --check` 通过。**未重启真实 DSH 进程做人工观察**；刷新后请在真实对话页确认等待行 corner-dots 可见并按工具切换、长披露折叠期间滚动位置稳定、任务列表出现时回到底部按钮位于整组输入区之上。文档同步更新 README、DETAIL、vendor/NOTICE 与本文件，版本升至 `0.3.5-ci.10`。
## 2026-12-24 · 合并 `dsh-c2ef0bb9-4426` 到 `ci` 并修复 Markdown 行内闭合整段全亮

**合并。** 将 `8aa2a00`（模块精简、纯 CSS `longChatRender`、宿主端与 vendor 修复、动效修复）合入 `ci`，保留 `ci` 的 rc.5 同步与 corner-dots 等待行；版本线维持 `0.3.9-ci.1`。

**揭示修复。** `src/70-reveal-scan.js` 非追加批次统一按拼接后的全文做 `commonHead`/`commonTail`，修复行内代码/加粗闭合切分文本节点且尾节点同时增长时 entry-wise 前后缀坍塌、误删排队 run 导致开头整段突然全亮（无头 Edge 实测单帧跳变 243 字 → 20–21 字）；`src/71-reveal.js` 淡入节奏未改。
## 2026-12-24 · 回退逐字符淡入引擎至 `HEAD`（0.3.8）原版实现

**回退原因。** 前轮对 `src/70-reveal-scan.js` 与 `src/71-reveal.js` 的改写在真机使用中出现「一次直接揭示一大块文本」：中间版本将 `CHAT_REVEAL_MIN_FADE_MS` 抬到 180ms、`fadeMs` 固定为 360ms，且一帧多字的 `bornAt` 按 `spanMs / taken1` 压缩（例如追赶一帧 40 字只跨十几毫秒，远小于一档 `360/16 = 22.5ms` 的宽度），导致整批字符落进同一高亮档位一起变亮。按用户要求「改成之前的」，将 `src/70-reveal-scan.js` 与 `src/71-reveal.js` 逐字节恢复为 `HEAD`（`3e59f86`，git blob `af87c72` / `f91f2d3`）。

**保留项。** 其余已完成的改动保持不变：模块精简与纯 CSS `longChatRender`、宿主端公式缓存 LRU/报错缓存/ETag 304 与归档/扫描修复、vendor 侧 i18n/handback/stream-slide/列缓存修复、`30-bus.js` 丢订阅与 quiet 过滤修复、动效切会话/折叠卸载/尾部恢复/`lazyMedia` 修复。

**测试同步。** `scripts/check-reveal-mixed.mjs` 改为断言恢复后的原版契约：33ms 最短淡入下限、增量扫描与全量扫描排队逐字一致、新字在绘制前被 pending highlight 覆盖、追赶一帧的 40 字按 `fadeMs/16`（2.06ms）逐字间隔展开且 `fadeMs` 压到 33ms 下限、3000 字整块分 102 帧排空而非一次亮起，以及保留的 `30-bus` 两项回归。

**验证。** `npm run build`、`npm run check`、`npm run verify`（exit 0，279 条 `ok` 及全部套件通过）与 `npm run smoke` 通过。未重启真实 DSH 进程人工观察。
## 2026-12-24 · 长文本与代码/Markdown 混合淡入的开销、帧率与追赶优化（分支 `dsh-c2ef0bb9-4426`）

**扫描索引与 diff 开销（`src/70-reveal-scan.js`）。** 保留纯尾节点追加快路径；新增 `extendRevealTail`（只在末尾追加新元素/段落/行 span 时只遍历新增子树，不整容器重建）与 `refreshRevealCharacterData`（非尾部 token 的纯 characterData 批次只刷新受影响节点的索引与后续 start 偏移，不再遍历 DOM）。非追加的前后缀比较在节点身份变化时回退到文本 `commonHead`/`commonTail`，不再因节点切分把 prefix 截成 0；`commonHead`/`commonTail` 改为 1024 字符块原生比较加块内二分，避免长文本逐 `charCodeAt` 扫描。`appendRevealSnapshot` 不再在每次追加时拼接整条已缓存全文。逐字建 run 去掉 `slice`/`trim` 字符串分配，改码元索引加 `isRevealSpace`；`reconcileRevealRuns` 用 LCS `newOfOld` 映射原位保留未变字符的 run 与 `bornAt`（纯重切/未变文本直接跳过 LCS），代码高亮重切或行内拆节点不再把淡入中的字丢成全亮或重淡。折叠静默 `foldQuietUntil` 改用 `performance.now()` 墙钟，修复空闲冻结 `state.clock` 导致恢复输出时静默期永不到期、字符直接全亮跳出。

**绘制、样式表与配速（`src/71-reveal.js`）。** 颜色规则样式表在真 CSSOM 下用 `insertRule` 只追加新增颜色规则，不再每出现一种新语法颜色就重写整张 `textContent` 触发全部标记元素样式失效（无 `sheet` 的假 DOM 回退原文本方式）。段合并用已知 `endIndex` 调 `blankBetween` 跳过逐 run 二分查找；`onRecords` 按批次缓存 `container` 与 `inProcess`，不再每条 mutation 重复 `closest(PROCESS_BODY)`。配速方面，取字预算 `earned`、`perFrame` cap 与 `catchupCap` 统一按本帧实际推进的 `frameMs`（`slice`）计算，50ms 掉帧不再因 32ms 封顶只赚到 64% 的字；所有 `liveRuns` 共享固定 `fadeMs`（`CHAT_REVEAL_MS`）且 `bornAt` 按 `stampAt` 严格单调递增，追赶时后字不会比前字更亮。

**共享总线（`src/30-bus.js`）。** 修复 `drain` 先 `shift()` 后按 8ms 预算 break 导致本批剩余订阅者永久漏收；超预算批次保留游标留队首，下轮继续。修复 `isQuietRecord` 对 Element target 提前返回导致纯 quiet `childList` 插入过滤失效。

**测试与基准。** 新增 `scripts/check-reveal-mixed.mjs`（接入 `verify`）、`scripts/bench-reveal-mixed.mjs`（`bench:mixed`）、`scripts/bench-reveal-pacing.mjs`（`bench:pacing`）与可选真浏览器探针 `scripts/probe-browser-reveal.mjs`（本机 Edge/Chrome CDP，不进默认 verify）。

**验证。** `npm run build`、`npm run check`、`npm run verify`、`npm run smoke` 通过；`git diff --check` 通过。新 `check-reveal-mixed` 在 HEAD 基线 `client.js` 上 10 项失败、在当前构建全过（含 20ms/50ms 掉帧追赶、重切 liveRuns 保留、折叠静默恢复、bus 漏订阅与 quiet 过滤）。Node 混合基准：代码块反复重切 scan+cover 约 217ms→53ms、大表格后接正文约 75ms→19ms、行内 Markdown 约 43ms→13ms，且四场景丢失排队字符与丢失淡入中字符均由基线的 1241/549、9363/7211 降为 **0**；pacing 基准全场景相邻顺序逆序为 **0**（基线 3–14），80 cps + 55ms 长帧尾排空 908ms→543ms，200 字开场追到 15% 以下 232ms→182ms。真机无头 Edge（CDP `Performance` + rAF）：1x CPU 最长单帧 42.1ms→19.4–23.3ms、`Highlight.add` 次数约 34.4k→16.2k（-53%）、step highlight 峰值 range 333→26–27；4x CPU 降速下最长单帧约 232ms→134–176ms、`Highlight.add` 减少约 41%。未重启真实 DSH 进程做人工观察；真机刷新或硬刷新后建议在长代码块+正文混合输出与卡顿场景下确认手感。

## 2026-12-23 · 发布 `0.3.8` 正式版（`main`，合入 `dev` d1dda6a）

- Antigravity 底栏输入框外观：`src/99-antigravity-composer.js`，默认开 `antigravityComposer`，颜色接宿主 `--dsw-*` token。
- 水波纹字符背景：`vendor/src/features/home-ripple/`，默认开 `rippleBackground`，磨砂模糊层。
- 公式渲染缓存：`lib/render-perf.js`，20000 条 LRU；侧栏悬停预览拦截：`src/100-hover-guard.js`，默认开 `hoverPreviewGuard`。
- 折叠动画恢复为优化前版本：`src/84-fold.js`，ease-out + 固定 16.7ms 停顿补偿。
- 版本由 `0.3.8-dev.1` 去掉预发布后缀得到 `0.3.8`，lockfile 与 README 徽章同步。
- 校验：check / build / verify（318 项）/ smoke 全绿；真机表现以用户实测为准。

## 2026-12-21 · 合并 `ci` 进 `dev`：Antigravity 底栏、水波纹背景、折叠回退、公式缓存与悬停拦截（`0.3.8-dev.1`）

**合并**：`ci` 上 4 个提交（`8a0be02` → `aaf86ca`）合入 `dev`，基数 `24dcee9`，`--no-ff`。各提交自身的记录见下面 `ci` 的 4 条；本条只记合并本身。

- `8a0be02`：迁入 Antigravity 底栏输入框外观（`99-antigravity-composer.js`，+596 行），颜色全接宿主 `--dsw-*` token，不带上游主题；默认开 `antigravityComposer`。
- `530e9f7`：展开折叠动画恢复为优化前版本（`84-fold.js`，ease-out + 固定 16.7ms 停顿补偿），保留宿主作用域与弹层修正。
- `ce29f8e`：移植上游水波纹字符背景并覆盖对话页（`home-ripple` 6 个文件 + `home-ripple.css`，磨砂模糊层、深浅主题 token、默认开 `rippleBackground`）。
- `aaf86ca`：迁入公式渲染缓存（`lib/render-perf.js` 包装 `clientModules.fetchBundle`，20000 条 LRU）与侧栏悬停预览拦截（`100-hover-guard.js`，捕获阶段拦 `pointerover`）；默认开 `hoverPreviewGuard`。
- 版本 `0.3.8-dev.1`：冲突处原为 `0.3.6-dev.1` 与 `0.3.5-ci.9`，按用户指定的 `0.3.8` 基数定；lockfile 用 `npm install --package-lock-only` 同步，README 徽章用基版本 `0.3.8`。
- 冲突只在 `README.md`、`package.json`、`package-lock.json` 与本文件，源码 24 个文件自动合入。

**验证**：check / build / verify / smoke 全绿；真机表现以用户实测为准。

## 2026-12-19 · 迁入公式渲染缓存与侧栏悬停预览拦截（`0.3.5-ci.9`）

**目的与来源。** 从 GitHub 性能插件中选取两个现有实现里没有的减负点并适配 DSH 0.3.0-rc.3 / rc.4：公式渲染缓存来自 [wendou-chen/dsh-render-perf](https://github.com/wendou-chen/dsh-render-perf) v0.1.0（MIT，`9b5bdee`），侧栏悬停预览拦截来自 [liyolin/dsh-we-scroll-guard](https://github.com/liyolin/dsh-we-scroll-guard) v0.2.0（MIT，`57a1f0a`）。其余候选多为已有 `content-visibility` 能力的重复、依赖旧版宿主或仅诊断/资源限制，未迁入。

**公式渲染缓存（适配 rc.3 / rc.4）。** 上游 v0.1.0 通过 exact 路由改写旧版 `assets/index-*.js` 的 KaTeX 函数；rc.3 / rc.4 的 React 渲染器已移到 `@deepseek-ai/dsh-client-ui-primitives/lib/client.js` 的 `renderTexToReact(value, displayMode)`，由 `dsh-client-modules` 以 `/plugins/??<ids>&rev=…` 组合包响应发送，旧路由无法命中。新增 `lib/render-perf.js`：包装 `clientModules.fetchBundle`（Web 路由与 shell carrier 都走该方法），只对 URL/查询串含该包且 content-type 为 JavaScript 的响应读取正文，按 `function name(a,b){let html;try{html=katex.renderToString(` 与 `return[...new DOMParser().parseFromString(html,` 加反引号/引号 `text/html…].map(domToReact)}` 定位函数；在函数前声明 `__dshMotionMathCache` 等局部变量，入口按 `(displayMode, value)` 查 20000 条 LRU，命中直接返回已建好的 React 元素数组并跳过 KaTeX 编译、DOMParser 解析与逐节点映射，末尾写入缓存；原错误分支保持不变。改写只在内存响应中进行，不改磁盘；成功响应移除 content-length/etag 并设 `cache-control: no-store`，统计写到 `globalThis.__DSH_MOTION_MATH_CACHE__`（hits/misses/evictions）；锚点缺失不写入，卸载恢复原 `fetchBundle`。`lib/host.js` 通过 `ctx.inject(["clientModules"])` 接入，rc.3/rc.4 的 `clientModules` 服务名与 `fetchBundle` 均已核对。

**侧栏悬停预览拦截（适配 rc.3 / rc.4）。** 上游 guard 在旧版用六种 hover 事件并在左 280px 内全拦；rc.3 / rc.4 的 `HoverCard` 源码仍由 React `onPointerEnter` 触发，而 `onPointerEnter` 合成自 `pointerover`。新增 `src/100-hover-guard.js`：仅在 document 捕获阶段拦截 `pointerover`，条件为目标位于侧栏 `[data-slot="sidebar"]`（兼容 `[data-sidebar]` / `[class*="_sidebarCol"]`）内、可 `closest("[data-row-key]")`，并跳过 `pointerType === "touch"` 与输入框/可编辑区；`stopPropagation` 与 `stopImmediatePropagation` 阻止 React 根委托收到事件，因此会话／工作区行的 HoverCard 不打开，不再触发卡片出现后的反复 `getBoundingClientRect` 与重排。点击、键盘聚焦、原生 `:hover` 均未拦截；`hoverPreviewGuard` 默认开，关闭/卸载移除监听与统计句柄，不搬 wallpaper-engine 专项降级、全局 DOM 查询缓存或诊断浮层。

**设置与文档。** `DEFAULT_PREFS` 新增 `hoverPreviewGuard: true`，接入 `extraStart`/`extraWants`，设置页性能组增加开关与中英文说明；公式缓存属宿主半边，始终启用，无客户端开关。README、DETAIL、版本号（`0.3.5-ci.9`）与安装提示同步；README 鸣谢补上两个上游及迁移边界。

**验证。** `npm run build`（vendor 283944 字节、30 片段、client.js 679584 字节、API_VERSION 为 `0.3.5-ci.9`）→ `npm run check` → `npm run verify` 318 项全过（新增 17 项：9 项公式缓存补丁/缓存命中/wrapper，5 项悬停守卫，3 项偏好重载）→ `npm run smoke` 全过，`git diff --check` 通过。对 rc.3 与 rc.4 实际 primitives 客户端包运行补丁：rc.3 1,650,367→1,651,140 字节、rc.4 1,650,708→1,651,481 字节，均 `new Function` 语法通过且幂等；模拟 KaTeX/DOMParser 的运行时检查确认第二次同式命中返回同一数组且不再调用 renderToString，display/inline 分键，缺失锚点原样返回；mock `clientModules` 验证组合包被改写且 `no-store`、无关包和 source map 不变、卸载恢复方法。无头 Chromium 加载最终 client.js：开启时侧栏行子节点 `pointerover` 被拦截（行监听 0 次、blocked=1），侧栏外和输入框放行，点击正常；关闭后侧栏行恢复收到 pointerover、全局句柄消失、extras 去掉守卫，重新开启恢复。**未重启真实 DSH 进程做人工观察**；升级后需重启 DSH 并做一次硬刷新（Ctrl+Shift+R，避开浏览器已缓存的不可变组合包），在公式密集会话切换确认公式显示一致与缓存命中，在侧栏行悬停确认预览不再弹出、点击与键盘预览正常。

## 2026-12-19 · 移植上游水波纹字符背景并覆盖对话页（`0.3.5-ci.8`）

**来源与范围。** 从 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) v0.23.4（`a0f0219`，MIT）的 `packages/client/src/features/home-ripple/` 迁入水波纹字符背景：`ripple-params.ts`（10px 代码字、7×15px 网格、云层与波参数）、`ripple-noise.ts`（值噪声）、`ripple-wave.ts`（阻尼波动方程、多点击波速场与 1/600s 固定步长）、`ripple-field.ts`（WebGL2 单三角形着色器、字形图集、字符/云层/余辉数据纹理）保留上游实现，仅把 `resolveColour` 的导入改到本插件 vendor 的 `@dsh-smooth-chat/engine/colour`。`home-ripple.ts` 按本插件生命周期改写，`home-ripple.css` 重新适配主题与可读性。

**对话页也生效。** 上游 `findHeroRoot()` 只找 `[data-phase="hero"]`；本插件改为 `findRippleSurface()`，选择可见的主对话内容容器 `[data-conversation-content][data-conversation-variant="main"]`（排除 `[data-sidebar-chat]` 与嵌入的 `embedded` 变体），把画布挂到该容器内部。因此新会话 hero 页与 `data-content-phase="active"` 的对话页都会挂载；切换页面时跟随当前可见容器卸载旧画布、挂载新画布。画布绝对定位在内容之下（`z-index:-2`）、`pointer-events:none`，对话内容的 `isolation:isolate` 提供层叠上下文；`pointerdown` 监听挂在内容容器上，点击正文、消息或空白处都会从落点荡开波纹。

**磨砂模糊层。** 直接显示字符会干扰正文阅读；在画布与内容之间新增随画布挂载的 `.dsh-motion-ripple-veil` 层（`z-index:-1`、`inset:0`、`pointer-events:none`）：`backdrop-filter: blur(3px)`（同时写 `-webkit-backdrop-filter`）柔化后面的字符，再叠 `color-mix(in srgb, var(--dsw-alias-bg-base) 20%, transparent)` 的背景底色。正文与输入框保持清晰，波纹仍作为柔和背景可见；关闭开关或卸载时画布、模糊层与 `data-dsh-motion-ripple` 标记一起移除。

**主题与生命周期。** 新增独立 token：`--dsh-motion-ripple-ink: var(--dsw-alias-label-secondary)`、`--dsh-motion-ripple-wave: var(--dsw-alias-link, var(--dsw-alias-state-business-primary))`、`--dsh-motion-ripple-font: var(--dsh-claude-font-code, ui-monospace, …)`，不占用上游主题的 `--dsh-claude-ripple-*` 名字；浅/深主题切换通过 body 属性观察重新读取调色板。新增默认开启的 `rippleBackground` 偏好，接入 `DEFAULT_PREFS`、`extraStart`/`extraWants`、设置页「外观」组的中英文文案；`vendor/entry.ts` 导出 `installRipple`，`build-vendor.mjs` 把 `home-ripple` 的样式并入 vendor 样式表。页面隐藏时暂停帧与字符计时，回到前台从当前时间继续；系统或设置要求减少动态效果时保留静态字符背景并停止点击水波；WebGL2 不可用时报错并暂停重试。

**验证。** `npm run build`（vendor 283944 字节、29 片段、client.js 676763 字节、`API_VERSION = '0.3.5-ci.8'`）→ `npm run check` → `npm run verify` 301 项全过（新增 6 项：3 项 vendor 样式 token／模糊层层叠／作用域与导出检查，3 项 `rippleBackground` 偏好重载）→ `npm run smoke` 全过，`git diff --check` 通过。无头 Chromium 探针加载最终产物：对话页内容容器挂上画布（903×615，WebGL2 上下文正常）与模糊层（`backdrop-filter: blur(3px)`、底色 `color(srgb 1 1 1 / 0.2)`、z-index 分别为 -2/-1、不接收指针），点击正文后无页面错误；切到 hero 页时旧容器移除画布与标记、hero 容器挂载；深色主题下字符色/波前色由 `rgb(90, 100, 110)`/`rgb(30, 100, 220)` 变为 `rgb(170, 180, 190)`/`rgb(127, 166, 255)`；关闭 `rippleBackground` 移除助手与画布，重新开启恢复；`reducedMotion` 开启时画布与标记保留。浅色/深色截图确认文字清晰、背景字符呈柔化磨砂效果。**未做真机人工观察**；刷新后需在真实对话页与新会话页确认模糊强度与正文可读性，WebGL2 不可用的环境会停用该背景。

## 2026-12-19 · 展开折叠动画恢复为优化前版本（`0.3.5-ci.7`）

用户要求展开折叠动画恢复成 `099718c` 优化前的表现；只回退动画相关实现（`src/84-fold.js`），保留同提交里与动画无关的宿主作用域／弹层修正。

**回退内容。** 缓动从 `cubic-bezier(0.4, 0, 0.2, 1)` 改回 `ease-out`；停顿补偿从记录本机帧间隔改回固定 16.7ms；移除 activeRoll 取消／从当前绘制高度反向／释放计时器重排，恢复旧的 `replay`、`rollOpen`、`rollShut` 与卸载清理。打开途中再次点击现在按旧逻辑直接开始第二段收起动画，不会取消进行中的展开动画；折叠时高度仍由 `fill: forwards` 保持至宿主移除后 cancel。

**保留的修正。** `data-chat-motion="collapse"/"reveal"` 行跳过、列上空 `data-chat-motion` 作用域内普通披露仍 glide、作用域内 `[data-step-process]` 进程组让位宿主批量，以及 `[aria-haspopup]` 弹层不误触发 glide，均保留。

**文档与测试。** README／DETAIL 改回 `ease-out` 描述，版本 `0.3.5-ci.7`；`check-perf.mjs` 的折叠断言改为旧行为（ease-out、第二次 roll 不取消 opening、反向从绘制高度开始）。

**验证。** `npm run build`（vendor 252103 字节、29 片段、client.js 644104 字节、`API_VERSION = '0.3.5-ci.7'`）→ `npm run check` → `npm run verify` 295 项全过 → `npm run smoke` 全过，`git diff --check` 通过。未真机人工观察；刷新后请在实际对话中点开／收起思考与工具披露，确认恢复为旧版 ease-out 手感。

## 2026-12-18 · 迁入 Antigravity 底栏输入框并改接 DSH 主题（`0.3.5-ci.6`）

**范围。** 上游 [DawnFz/dsh-antigravity-theme](https://github.com/DawnFz/dsh-antigravity-theme) v1.0.10（`d345550`，MIT）的 `client.js` 里抽出「Signature Antigravity Double-Bezel Composer & Toolbar Order」与会话根 Hero 布局中与底栏相关的规则，放进新片段 `src/99-antigravity-composer.js`；只改底栏输入框，不带上游主题切换、标题栏、侧栏、聊天正文或设置面板。内容含卡片 18px 圆角与嵌套阴影、欢迎页底部托盘与工作区行、36px 圆角附件条及浮动删除钮、工具栏顺序（`+` → 模型 → 左插件 → Plan → 右插件 → 权限 → 语音 → 发送／停止）、黑白反色发送键与珊瑚红停止态、模型菜单左对齐；宽度交还宿主。

**适配 DSH 主题。** 首版照搬了上游浅／深调色板；随后改为不保留任何上游配色，所有颜色改接宿主 `--dsw-*` 语义 token：输入卡背景用 `--dsw-specific-input-major`；附件条发丝线／卡片内圈／外圈用 `--dsw-alias-border-l2` / `l3`；阴影用 `--dsw-elevation-soft`（悬浮删除钮 hover 用 `--dsw-elevation-prominent`）；焦点环用 `--dsw-focus-ring-color`；发送键用 `--dsw-alias-button-contrast-fill` 与 `--dsw-alias-label-primary-inverted`；禁用／停止底色用 `--dsw-alias-interactive-bg-hover-solid` / `active`，停止符号用 `--dsw-alias-state-error-primary` / `secondary`；删除钮用 `--dsw-alias-button-floating-fill` / `hover`；pill 与菜名单选用交互 hover / active token。托盘底色浅色为 `color-mix(layer-1 96%, label-primary)`，深色 `body[data-ds-dark-theme]` 单独改为 `--dsw-alias-bg-layer-1`，避免把深色托盘混亮。CSS 里不再出现 `:root[data-ag-theme]` 或写死的浅／深色值，宿主浅色、深色和自定义主题覆盖都会自动跟随。

**选择器与开关。** 选择器按仓库原有做法用类名前缀子串（宿主 rc.4 为 `VbV8-q_` / `sGmPkG_` / `afEmmW_` / `lJRbOW_` / `V6qHQG_` 等哈希前缀），并核对宿主 asar 的真实结构：`[data-composer-card]`、`[data-composer-dock]`、`[data-composer-seat]`、`[data-slot-item]` 槽位包装、模型选择器 `data-plugin` 与 `[data-model-menu]` 门户。全部规则限定在 `body[data-dsh-motion-smooth][data-dsh-motion-ag-composer]`，嵌入式会话与第三方模型选择器不受影响。`DEFAULT_PREFS.antigravityComposer` 默认开，设置页新增「外观」组；开关走 `extraStart` / `extraWants`，不受 `prefers-reduced-motion` 停用，只在减少动态效果时取消自身过渡。关闭（含页面句柄 `__DSH_CHAT_SMOOTH__.set({ antigravityComposer: false })`）立即移除 `<style id="dsh-chat-smooth-ag-composer">` 与 body 标记，交由宿主原样接管。

**菜单越界修复。** 初版按上游把模型选择根菜单（`[data-model-menu][class*='_settingsMenu'][role='menu']`）加宽到 300–420px。宿主把弹层右侧锚到触发器右缘（`right: anchor(right)`），在较窄的对话列里 420px 的菜单会向左越过对话边界。现在 `src/99-antigravity-composer.js` 不再覆盖模型菜单的 `width` / `min-width` / `max-width`，只保留 6px 内边距与行圆角；宿主自己的 `.afEmmW_menu`（最小 240px、最大 420px）与 `.afEmmW_settingsMenu`（240px）接管尺寸。无头探针在同一弹层上加载宿主菜单宽度规则后，根菜单计算宽度从原来的 300px 回到 240px，内边距仍为 6px。

**三层面版位置统一。** 根菜单宽度还原为 240px 后，它仍按宿主默认右对齐到触发器右缘，而模型列表与推理等级沿用上游的左对齐规则（`left: max(12px, anchor(left)); right: 12px; justify-self: safe start`），切换面版时左缘横向跳动：根菜单从触发器右缘向左算起，子面版从触发器左缘向右展开。现在把同一条左对齐规则应用到全部 `[data-model-menu]`，不再排除 `_settingsMenu`：根、模型列表、推理等级的左缘都等于触发器左缘，底边都锚在触发器顶部上方 8px；宽度仍由宿主计算（根与推理等级 240px，模型列表按内容到 319.25px，上限 420px）。无头 Chromium 用真实 `position-anchor` / `anchor()` 规则复测：触发器盒 left=120px、top=600px，三层面版的盒均 left=120px、bottom=592px，仅高度随内容变化（120 / 228 / 156px）。

**验证。** `npm run build`（vendor 252103 字节、29 片段、client.js 647571 字节、`API_VERSION = '0.3.5-ci.6'`）→ `npm run check` → `npm run verify` 295 项全过（新增 12 项：9 项样式 token／宿主选择器／作用域／菜单宽度／统一锚点与挂载卸载，3 项偏好重载）→ `npm run smoke` 全过，`git diff --check` 通过。无头 Chromium 探针加载最终产物与模拟 DSH 宿主 DOM：用一个故意区别于上游配色的宿主 token 集验证浅色卡片 `rgb(250, 240, 200)`、发送键 `rgb(10, 80, 160)`、焦点环 `rgb(50, 120, 220)`；切到 `body[data-ds-dark-theme]` 后变为 `rgb(40, 40, 44)`、`rgb(230, 230, 240)`、托盘 `rgb(28, 28, 32)`；卡片圆角 18px、附件 36px、发送键 30px、停止符号 10px、工具栏顺序 10/20/30/35/60/70/80/90、菜单内边距 6px 均生效；关闭开关后样式节点与标记消失、卡片圆角回到 0px，重新打开恢复。**未做真机人工观察**；刷新后请在 DSH 浅色与深色主题下分别检查欢迎页托盘、已有附件、运行中停止键与模型菜单，确认没有与宿主或其他插件样式相撞。

## 2026-12-21 · 发布 `0.3.7` 正式版（`main`，合入 `dev` 24dcee9）

- 迁移上游等待动画：`wait-loader.ts` 按读阶段驱动，扫光与状态贴合模型输出。
- 发送飞行读阶段优化：`83-send-flight.js`、`82-send-morph.js` 的快照/落点按阶段对齐；`30-bus.js` 订阅批次选择调整。
- 版本由 `0.3.6-dev.1` 去掉预发布后缀得到 `0.3.7`，lockfile 与 README 徽章同步。
- 校验：check / build / verify / smoke 全绿；真机表现以用户实测为准。

## 2026-12-19 · 合并 `ci` 进 `dev`：等待动画与发送飞行读阶段优化（版本仍 `0.3.6-dev.1`）

- 迁移上游等待动画：`wait-loader.ts` 按读阶段驱动，等待行扫光与状态更贴合模型输出。
- 发送飞行读阶段优化：`83-send-flight.js` 与 `82-send-morph.js` 的快照/落点按阶段对齐。
- `30-bus.js` 订阅批次选择小幅调整，减少等待/飞行期间的无效派发。
- 版本不变：冲突处原为 `0.3.6-dev.1` 与 `0.3.5-ci.5`，保留 dev 的 `0.3.6-dev.1`；README 徽章仍为 `0.3.6`。
- 冲突只在 `README.md`、`package.json`、`package-lock.json` 与本文件，源码 4 个文件自动合入。

**验证**：check / build / verify / smoke 全绿；真机表现以用户实测为准。

## 2026-12-18 · 迁移上游近期性能修复（`0.3.5-ci.5`）

对照上游 `Nwflower/dsh-claude-style` 至 `a0f0219` 的近期提交（主要是 #604–#607 及其后续修复），逐项核对本地 `vendor/src` 与自有实现后，只迁移与本插件有关且能落地的部分。

**本地已有、本次不重复。** #605 的 `batch-select` / `bus` 惰性 additions 与归一化过滤、`chat-dom` / `host-seats` 缓存释放与 `match-plan` 清理，#606 的 `shared/motion` 曲线 LUT 与 `swapping-text` 层提升范围，#607 的 `caret` 读阶段缓存/闪烁重启动与 `chat-wait` 隐藏页暂停，均已存在于本地 vendor 对应文件。

**迁移 1：等待 loader 动画清理（#607）。** `vendor/src/features/chat-wait/wait-loader.ts`：`LoaderState` 增加 `activeAnims`，`dropHandOver` 改为直接取消自己持有的动画，不再遍历所有 dot 调用 `getAnimations()`；`open()` 返回动画数组，全部结束后释放 `fill: both`；`startWaitLoader` 初始化数组，`resyncWaitLoader` 与 `releaseWaitLoader` 一并取消；`resync` 递增 `handOvers`，防止被取消的旧交接回调覆盖新状态。`anchor()` 从已设定的 `startTime` 现场读取 `currentTime` 计算 `active`，不再多查一次动画。

**迁移 2：发送飞行与变形（#607 思路落到本地自有实现）。** `src/82-send-morph.js` 的 `compact()` 返回本帧是否做了归一化；`src/83-send-flight.js` 在 read 阶段只对已结束飞行的帧读取 shell 盒与滚动偏移，`arrived()` 复用本帧读数，只有 `compact()` 或 `followTarget()` 真的改动几何时才回退现场读取；缓存会话滚动容器，行替换时更新并清空下一帧测量；取消重复排队的 flight rAF，避免重叠发送叠加帧循环；行监听与回声监听全部加 `skipQuiet: true`。

**迁移 3：自有 Mutation bus 过滤归一化（#605 思路）。** `src/30-bus.js` 订阅时一次性把 `attributeFilter` 小写化保存为 `normalizedFilter`，批内按记录比较时不再重复转换；属性联合观察也使用归一化后的名字。

**未迁移及原因。** #604 的 host 缓存/轮询限制对应上游 host 的 usage 轮询与静态文件统计，本插件 host 只有按请求扫描/归档，没有同类轮询；#606 的 `reasoning-stream` 与 effort/home-ripple/mascot 在本地没有对应特性；#607 的 `composer-markdown` / `composer` / `responsive` 与 `message-fold` 本地没有对应实现（自有发送动效与折叠已按上面第 2 条优化）；#619 的 `session-disposal` 是上游宿主会话服务修复，本插件归档只做目录移动并调用 `workspaceRegistry`，不承载宿主删除服务；#620 / #614 仅涉及输入区草稿与响应式布局。

**验证。** `npm run build`（vendor 252103 字节、28 片段、client.js 618406 字节、`API_VERSION = '0.3.5-ci.5'`）→ `npm run check` → `npm run verify` 283 项全过 → `npm run smoke` 全过，`git diff --check` 通过。**未做真机人工观察**；刷新后需确认等待动画交接不再累积已完成的动画、发送飞行正常落位且快速连发不叠加帧循环。

## 2026-12-19 · 发布 `0.3.6` 正式版（`main`，合入 `dev` 22a0250）

- 揭示引擎：修复输出停顿，平滑逐字节奏。
- 折叠展开：优化动画流畅度与宿主作用域判断。
- 深度适配 DSH `0.3.0-rc.3` 与 `rc.4`；新增 `check-rc4.mjs`。
- 加入全局 Claude 字体（`98-claude-font.js`）与 CSS 失效修补 / 轻量护航 / 流裁剪 / 维护片段。
- 媒体按需加载、后台休眠、设置页草稿 + 保存按钮。
- 版本由 `0.3.6-dev.1` 去掉预发布后缀得到 `0.3.6`，lockfile 同步；README 徽章已为 `0.3.6`。
- 校验：check / build / verify（283 项）/ smoke 全绿；真机表现以用户实测为准。

## 2026-12-17 · 合并 `ci` 进 `dev`：揭示引擎停顿、折叠流畅度、rc.4 适配与全局字体（`0.3.6-dev.1`）

- 揭示引擎：修复输出停顿、平滑逐字节奏；扩充 `check-reveal.mjs`（+98 行）。
- 折叠展开：优化动画流畅度；扩充 `check-perf.mjs`（+162 行）。
- 深度适配 DSH `0.3.0-rc.3` 与 `rc.4`；新增 `scripts/check-rc4.mjs`（160 行）。
- 加入全局 Claude 字体：新增 `src/98-claude-font.js`（113 行）与 `vendor/NOTICE.md` 归属说明。
- 扩充 `check-prefs.mjs`、`91-settings.js`、`turn-activity.ts`；`35-idle` / `40-dom` / `89-session-gate` 小修。
- 版本：冲突原为 `0.3.5-dev.1` 与 `0.3.5-ci.4`，按用户指定的 `0.3.6` 基数定为 `0.3.6-dev.1`；lockfile 与 README 徽章同步。
- 冲突只在 `README.md`、`package.json`、`package-lock.json` 与本文件，源码 36 个文件自动合入。

**验证**：check / build / verify / smoke 全绿；真机表现待用户实测。

## 2026-12-17 · 仅修复揭示引擎的停顿（`0.3.5-ci.4`）

基线是已提交 `099718c`（`0.3.5-ci.3`，折叠优化）。本轮只在它之上修复「输出过程短暂停顿再继续」，不改淡入速度、档位、时长或在途字符数，也不增加任何滚动冻结。

**到达节奏。** base 用相邻两次到达的墙钟间隔更新两个按事件衰减的 EMA：一次迟到块会被当成极慢写入，一次早到块又会被当成突发；而且 `CHAT_REVEAL_MIN_CPS = 20` 把极慢块钳到 20 cps。现在改为 `1.5s` 滑动窗口，用旧边界样本之后的字符数除以经过时间，单个间隔不再带偏节奏，两次到达后就能测出稳定流；超过 `1.5s` 的间隔只重开窗口、保留已学速率，超过 `2s` 才清掉抖动峰值。种子降到 `28 cps`，最低速率降到 `8 cps`，慢流不再被默认高速抽干。

**抖动缓冲。** 队列默认保留约 `0.55s` 的字符（至少 6、至多 160 字），近期最大间隔会把目标抬到最多 `1.2s`（峰值 3s 衰减，间隔超过 `1.2s` 不再计作抖动）。缓冲不足时淡入速度最低降到 `0.6×`，高于目标时最多 `1.2×`；短于 `0.9s` 的停顿按已学节奏继续取字，不提前切到 idle 加速把缓冲抽空；只有安静超过 `0.9s` 的尾部才按 `140 cps / 1.8×` 收尾。

**小数额度与空闲预算。** 删除每帧至少取一字的硬下限，预算不足一字时把小数累积进 `queueDebt`（至少可累积满一个字），10–20 cps 不再出现「一帧一字、空几帧」的锯齿；队列真正为空时重置 `queueDebt`、`pendingCovered`、`lastFrameAt` 并回到空闲。第一帧、或淡入队列为空后的首批到达，仍立即起一个字，避免空白帧。

**范围。** `70-reveal-scan.js` 只改到达测速、缓存与状态字段；`71-reveal.js` 只改取字节奏与空闲重置；`CHAT_REVEAL_MAX_IN_FLIGHT_CHARS` 保持 22，`fadeMs` 公式、16 档与淡入时长令牌全部未动。

**验证。** `npm run build`（vendor 251499 字节、28 片段、client.js 615473 字节、`API_VERSION = '0.3.5-ci.4'`）→ `npm run check` → `npm run verify` 283 项全过（新增 12 项揭示节奏检查）→ `npm run smoke` 全过，`git diff --check` 通过。真实构建 + 假 DOM 模拟 800 字（初始历史已标记为 history、不参与队列）：稳定 80／30／20 cps 相邻取字最大间隔 50／67／100ms（典型 17／33／50ms）；随机 20–120ms 间隔 80 cps、人工 60 cps、100ms 突发 80 cps 最大 33／50／50ms。每 24／40 字插入 300／500ms 停顿的模式仅第一次留下 167／300ms，其后由自适应缓冲覆盖；每 60 字插入 800ms 的模式仅第一次留下 517ms，其后覆盖。首次停顿前累计到达不足以留住整段缓冲，故不宣称首次停顿完全不可见。**未做真机人工观察**；刷新后需在真实问答流的慢速段、短停顿和手动滚动时确认手感。

## 2026-12-17 · 折叠展开流畅度优化（`0.3.5-ci.3`）

前一项 rc.3 / rc.4 适配已提交 `db6a8a9`（`0.3.5-ci.2`）。本轮只改折叠展开。

**作用域误伤。** rc.3/rc.4 在「下次发送时收起」下会把空的 `data-chat-motion` 写在聊天列上，那只是宿主自己的编排作用域；宿主真正驱动某一行时才会在该行写 `data-chat-motion="collapse"` 或 `"reveal"`。`src/84-fold.js` 原来用 `target.closest('[data-chat-motion]')` 一刀切，导致该模式下运行期整列的普通 Disclosure 点击都不走 glide。现在只跳过带非空 `collapse`/`reveal` 的宿主行、列作用域内的 `[data-step-process]` 进程组（宿主批次驱动），以及 `[aria-haspopup]` 弹层；普通披露行在列作用域中仍平滑折叠。

**手感与帧率。** 缓动由 `ease-out` 改为仓库已有的滚转曲线 `cubic-bezier(0.4, 0, 0.2, 1)`（`--dsh-claude-ease-roll`），时长仍为 200ms：起步斜率归零，减轻第一帧的台阶感，收尾连续减速。慢帧补偿原先固定按 16.7ms 折算一帧；现在记录本机正常帧间隔，120/144Hz 屏幕不再被按 60Hz 打折。停顿后仍把多出来的时间还给动画并同步延长 busy 窗口。

**活动 roll 可取消。** 打开途中再次点击会先取消旧动画、记录当前绘制高度，再从该高度反向折叠；旧 `onfinish` 不会提前恢复 clip，快速连点也不会叠两段动画。确认宿主卸载后，关闭动画才撤 `fill: forwards` 并释放排队的点击。关闭期间的点击继续排队；backstop 定时器遇到慢帧会先等动画收尾，不会硬解锁。

**验证。** `npm run build`（vendor 251499 字节、28 片段、client.js 609611 字节）→ `npm run check` → `npm run verify` 272 项全过（新增 11 条折叠检查：列作用域下普通披露仍 glide、进程组让位、行级宿主运动和弹层跳过、缓动与关键帧、结束清理、快速反向从已绘制高度继续）→ `npm run smoke` 全过；`git diff --check` 通过。真实 Chromium 探针：列级 `data-chat-motion` 下普通披露动画数 1（改动前 0）；快速双击后旧动画 `cancelled`、新 closing 唯一运行、最终 body 移除且 rolling 标记清零；进程组在列作用域内动画数 0，移出作用域后单击可正常动画。尚未真机人工观察，需刷新页面后在「下次发送时收起」模式下点思考 / 工具披露行确认手感。

## 2026-12-17 · 深度适配 DSH 0.3.0-rc.3 / rc.4（`0.3.5-ci.2`）

用户要求字体提交后，对 DSH 0.3.0-rc.3 与 rc.4 做深度适配。先提交 `a98299f`（全局 Claude 字体 + 版本线 `0.3.5-ci.1`），再在 ci 工作树继续本轮。

**双版本核对。** 从 npm 镜像安装 `@deepseek-ai/dsh@0.3.0-rc.3` 与 `@0.3.0-rc.4`（各 388 个包），并补查当前 app.asar 中未随主包安装的 15 个包；按文件哈希逐包对比。rc.4 共 10 个包有差异：7 个仅版本号/构建号字符串（client-modules、connectors、settings-account、settings-general、sidebar、timeline、exec-host），`dsh-cua-windows` 是原生二进制重建，真正改变行为的只有 `dsh-tool-bash` 与 `dsh-client-ui-tool`：rc.4 的 bash 执行与回放允许省略 `description`（模型 schema 仍要求），终端卡片在缺失时以命令为标题，并按记录到的 cwd 区分一次性 bash。插件引用的宿主 `data-*` 属性除仅作保护性选择的 `data-genui-*` 与 vendor 自有标记外，在两版源码中的产出位置一致；`SessionEventStream`、`sessions.list`、设置/插槽与 client-modules 清单的运行时形状均无变化。

**改动。** `vendor/src/features/chat-wait/turn-activity.ts` 的 `callDescription`：有 `description` 时沿用原逻辑；缺失或为空白时对 `bash` / `pwsh` 回退到 `command` 首行，压缩空白并保留命令原大小写；`preparing` 阶段、非 shell 工具或连命令也没有的调用仍返回 null。`vendor/entry.ts` 导出 `activityWords` / `callDescription` 供离线检查。新增 `scripts/check-rc4.mjs` 14 项并接入 `npm run verify`；README、DETAIL、设置页文案与源码注释补充 rc.3 / rc.4 双版本说明。

**验证。** `npm run build`（vendor 251499 字节、28 片段、client.js 605328 字节）→ `check` → `verify` 261 项（含 rc.3 11 项、rc.4 14 项）→ `smoke` 全过；`git diff --check` 通过。版本 `0.3.5-ci.2`。**未做 rc.4 真机渲染验证**：本机运行中仍是 rc.3，rc.4 证据来自 npm 发布包源码与离线契约测试；等待行回退逻辑只覆盖文案读取，不改变宿主 DOM。

## 2026-12-17 · 加入全局 Claude 字体（`0.3.5-ci.1`）

用户要求把上游 nwflower/dsh-claude-style 的全局 Claude 字体加入本插件。上游的 Claude 字体角色分为界面无衬线、对话正文衬线、代码等宽三套栈；`claudeFont` 默认开启，可在设置页「字体」组关闭。

**改动。** 新增 `src/98-claude-font.js`：注入随包 OFL 字体的 `@font-face`（JetBrains Mono 正/斜、Claude Style Inter 拉丁与西里尔、Claude Style Noto Serif 拉丁与西里尔、Claude Style Symbols），在 `body[data-dsh-motion-smooth][data-dsh-motion-claude-font]` 上写 `--dsw-font-family`、`--dsh-claude-font-serif`、`--dsh-claude-font-prose`、`--ds-font-family-code`、`--dsh-claude-font-code`、`--dsh-claude-font-brand`，全局标题与宿主 markdown 正文按上游栈落到衬线，代码落到等宽。`fonts/` 放入上游 `packages/assets/src/fonts/` 的 6 个 woff2 与 `OFL.txt`，不打包 Anthropic Sans / Serif / Mono（Anthropic 个人使用字体，不在 MIT 范围）。

**可选 Anthropic 字体。** `lib/host.js` 新增 `webfonts` 状态路由与白名单 `fonts/<file>` 路由：只在 `$DSH_HOME/dsh-claude-style/fonts/` 或 `$DSH_HOME/dsh-chat-smooth/fonts/` 存在对应 ttf 时报告并开放下载；`src/98-claude-font.js` 拿到列表后才声明 `@font-face`，否则回落到随包近似字体与系统字体。`package.json` 的 `files` 增加 `fonts`。

**验证。** `npm run build`（28 个片段）→ `check` → `verify` 247 项 → `smoke` 全过。`check-host.mjs` 覆盖字体路由注册、随包 Inter 响应（137260 字节、`font/woff2`）、HEAD 空响应、无自备字体时 `webfonts` 返回空、放入 `dsh-claude-style/fonts/` 后报告并返回 `font/ttf`；`check-perf.mjs` 覆盖字体 CSS 的拉丁/西里尔字形、三套栈、markdown 选择器、可选 `@font-face` 只按宿主报告生成、挂载/卸载与 `body` 标记；`check-prefs.mjs` 覆盖 `claudeFont` 关闭/开启重载。

**版本。** 按用户要求把版本线从 `0.3.3-ci.12` 抬到 `0.3.5-ci.1`（沿用 `x.y.z-<branch>.N`，`ci` 分支内序号重新从 1 起算）；`package.json`、`package-lock.json`、README 徽章与构建产物 `client.js` 的 `API_VERSION` 同步。

## 2026-12-17 · 合并 `ci` 进 `dev`：CSS 失效修补与轻量护航；版本线抬到 `0.3.5`（`0.3.5-dev.1`）

- 迁移 CSS 失效修补与轻量护航能力并适配 rc.3（`8cdcfe0`）。
- 新增宿主半边 `lib/archiver.js`、`lib/config-store.js`、`lib/host.js`、`lib/scanner.js`。
- 新增浏览器片段 `94-css-defuse.js`、`95-light-guard-css.js`、`96-stream-trim.js`、`97-maintenance.js`，并扩充 `91-settings.js`。
- 新增 `scripts/check-host.mjs`（87 行），扩充 `check-perf.mjs`、`check-rc3.mjs`。
- 版本 `0.3.5-dev.1`：冲突处原为 `0.3.4-dev.1` 与 `0.3.3-ci.11`，按用户指定的新基数定；lockfile 同步，README 徽章用基版本 `0.3.5`。
- 冲突只在 `README.md`、`package.json`、`package-lock.json` 与本文件，源码 20 个文件自动合入。

**验证**：check / build / verify / smoke 全绿；真机表现以用户实测为准。

## 2026-12-17 · 迁移 CSS 失效修补与轻量护航能力（`0.3.3-ci.11`）

用户要求把 dsh-perf-freeze 的 CSS 失效修补，以及 dsh-light-guard 的 `[data-chat-turn]` / `[data-step-process]` 离屏、流窗口裁剪、冷归档、体检迁入本插件；只在 `ci` 分支工作，避免与现有动效和长对话助手冲突。

**新增。** `src/94-css-defuse.js` 移植 `defuseInvalidatingSelectors()`（CSSOM 改写三条宿主规则，`MutationObserver` 跟踪后插入样式，卸载恢复）；`src/95-light-guard-css.js` 注入两条离屏规则，并用 `:not([data-dsh-motion-row])` / `:not([data-dsh-motion-row] [data-chat-turn])` 等排除长对话助手已钉高的行及后代，避免嵌套占位冲突；`src/96-stream-trim.js` 包装 `SessionEventStream.follow` / `readPage`，首次最多 100 条，前端裁剪超大工具 schema/输出/参数，检测到 `dsh-lag-guard` 或 `dsh-light-guard` 已打补丁时让位；`src/97-maintenance.js` 在设置页加入体检与冷归档面板；`lib/scanner.js`、`lib/archiver.js`、`lib/config-store.js`、`lib/host.js` 提供只读体检、冷归档/还原与 `/api/dsh-chat-smooth/*` 路由。

**设置。** `00-scope.js` 增加 `cssDefuse`、`lightGuardCss`、`streamTrim` 三个默认开启的实验开关；`90-install.js` 将它们接入 `extras`，并在 `__DSH_CHAT_SMOOTH__.stream()` 暴露流裁剪统计；`91-settings.js` 增加三项开关、维护面板入口与 `sessions.refresh()` 调用；`package.json` 的 `files` 增加 `lib`，`dsh.client.inject` 增加 `@deepseek-ai/dsh-api-session-controller`。

**验证。** `npm run build`（27 个片段）→ `npm run check` → `npm run verify` → `npm run smoke`。新增 `scripts/check-host.mjs`（临时 DSH_HOME 真实目录：体检、归档预览/执行/列表/还原、路径穿越拒绝、路由注册与扫描响应）与 `check-perf.mjs` 的 CSS 失效改写/恢复、离屏规则挂载/卸载、流裁剪钳制/裁剪/卸载测试。

**rc.3 核对与冲突处理。** 直接读取运行中 `app.asar`：`SessionEventStream` 仍继承 `RemoteJournalStream`，`follow()` 产出 `opened`（`page.records`）、`notification`、`entry`，`readPage()` 返回 `{ records, hasMore }`，与包装器一致；`dsh-client-ui-renderer` 给样式表写 `data-path`，theme / settings-general 的三条规则仍在，CSS 失效修补可命中；`[data-chat-turn]` 出现在 `ChatGroupSeat` 与嵌套的 `ChatNodeSeat`，`[data-step-process]` 在 `ChatGroupSeat`，离屏规则排除 `[hidden]` 祖先与 `[data-dsh-motion-row]` 及其后代，避免与 `86-long-chat.js` 的实测钉高嵌套；宿主 `connection.fetch.register`、`workspaceRegistry.attachSession/detachSession` 仍可用。流裁剪在 `dsh-lag-guard` 或 `dsh-light-guard` 已打补丁时让位，卸载按原属性描述符恢复 `follow`/`readPage`；宿主路由与存储使用独立的 `dsh-chat-smooth` 前缀。

## 2026-12-17 · 发布 `0.3.4` 正式版（`main`，合入 `c56d6b1`）

- 合入 `dev` 的 `c56d6b1`：媒体按需加载（`testLazyMedia`）、后台休眠（`testBackgroundSleep`）、设置页草稿 + 保存按钮。
- 全面适配 DSH `0.3.0-rc.3`；新增 `check-rc3.mjs` 与 `check-prefs.mjs` 校验。
- 版本由 `0.3.4-dev.1` 去掉预发布后缀得到 `0.3.4`，lockfile 用 `npm install --package-lock-only` 同步，README 徽章改为 `0.3.4`。
- 校验：check / build / verify（192 项）/ smoke 全绿；真机表现以用户实测为准。
- 合并冲突只在 `README.md`、`package.json`、`package-lock.json` 与本文件四个元数据文件，源码自动合入。

## 2026-12-17 · 合并 `ci` 进 `dev`：媒体按需加载、后台休眠与 rc.3 适配（`0.3.4-dev.1`）

**合并**：`ci` 的 2 个提交（`35135f4`、`1ffa86d`）合入 `dev`，基数 `d178135`，`--no-ff`。源码全部自动合并；
冲突只在 `README.md`、`package.json`、`package-lock.json` 与本文件四个元数据文件。

- **设置页**：改为草稿 + 保存按钮；开关重载后生效，`reducedMotion` 持久化修复（`35135f4`）。
- **媒体按需加载**：新增 `src/92-lazy-media.js`——图片 `loading=lazy` / `decoding=async`、视频 `preload=metadata`，合并为 `testLazyMedia` 实验开关。
- **后台休眠**：新增 `src/93-background-sleep.js`——页面隐藏 45 秒后停用观察器、清空 resource timing，合并为 `testBackgroundSleep` 实验开关。
- **rc.3 适配**：全面对齐 DSH `0.3.0-rc.3`；新增 `scripts/check-rc3.mjs`（116 行）与 `scripts/check-prefs.mjs`（329 行）。
- **未移植**：上游设置面板、冷归档、Host 路由、代码块限高；`content-visibility` 与已有的 `testRenderPerf` 重叠。逐项归属见 README「鸣谢」新增的两段。

**版本**：`0.3.4-dev.1`（`dev` 分支基数 `0.3.4` + `-dev.1`）。冲突处原为 `0.3.4-dev.1` 与 `0.3.3-ci.10`，
前者保留；lockfile 用 `npm install --package-lock-only` 同步，README 徽章用基版本 `0.3.4`，以 `package.json` 为准。

**验证**：check / build / verify / smoke 全绿；真机表现以用户实测为准。

## 2026-12-17 · 全面适配 DSH 0.3.0-rc.3（`0.3.3-ci.10`）

用户要求对 DSH 0.3.0-rc.3 全面适配：宿主入口、清单、设置页、全部动效与性能助手的 DOM 契约。只改 ci 工作树。

**核对。** 直接读取运行中 `resources/app.asar` 的 0.3.0-rc.3 源码（`@deepseek-ai/dsh` 及全部 393 个包均为 rc.3），并与 npm 的 rc.2/rc.3 包做源码 diff：slots/settings 契约、client modules 的 manifest（`platform`/`immediately`/`inject`）、`sessions.list`/`SessionSummary` 形状都与 rc.2 相同，因此 `index.js`、`package.json`（`dsh.client`）与 `settings.section` 注册不需要改。rc.3 新增/变化的宿主契约：① `ChatView` 用 `data-chat-motion`（空串，列上）表示宿主自己正在做折叠过渡，行上是 `data-chat-motion="collapse"|"reveal"`（仅在「下次发送时收起」`collapseTiming: next-input` 下启用，默认「完成时收起」）；另新增 `data-chat-turn-spacer`、`data-chat-anchor-key`、`data-chat-paging-anchor`、`data-chat-turn`。② `ReasoningRow` 的摘要 `span.summary[data-streaming]` 也带 `data-streaming`（嵌套在答案根 `div.root[data-streaming]` 内），其内容经 `TextShimmer` 渲染；`TextShimmer` active 时在可读内容旁再渲染一份 `aria-hidden`、`inert` 的装饰副本（字符串子节点时副本只带 `data-shimmer-text`，由 CSS `::after` 出字；元素子节点时副本里有真实文本节点）。③ `RunningStatus` 结构为 `div[data-chat-running][data-holding] > span(aria-live visuallyHidden) + span.runningDivider + span.runningContent > (span.runningIcon 鲸尾 APNG/SVG, span.runningText[data-shimmer] TextShimmer)`；不再产出上游等待行 CSS 读取的 `data-dsh-claude-part` 词元。另对 asar 全量 grep：本插件读取的 55 个 `data-*` 宿主属性里 53 个仍由 rc.3 源码产出；缺的 `data-lexical-editor` 只是旧编辑器的兼容特征检测，`data-genui-chart` 只用于保护性选择器（宿主若无该控件则无影响）。

**改动。**
- `src/40-dom.js`：新增 `streamingContainerOf(node)`（沿祖先找最外层 `data-streaming`）与 `streamingContainers()`（全页最外层列表）；契约注释改为 rc.3。
- `src/70-reveal-scan.js`、`src/71-reveal.js`：索引只在最外层容器上建立；只写属性时与 observer 的容器归属、session 切换的 history 容器集合、click/keydown 折叠静默目标都经上面两个函数归一到最外层。`readContainerEntries` 新增 `revealSkipsSubtree`：跳过 `hidden`、`inert`、`aria-hidden="true"`、`data-shimmer-text` 的子树，TextShimmer 的装饰副本不再入索引。
- `src/86-long-chat.js`：新增 `longChatInHostMotion(el)`，只对宿主真正在折叠/揭示的行让位：元素自身带 `data-chat-motion`（宿主在行上写的是非空 `collapse`/`reveal`）、祖先里有 `data-chat-motion="collapse"|"reveal"`，或行内有 `[data-chat-motion]` 后代。**列上的空 `data-chat-motion` 只是宿主整段运行期的样式作用域，不关闭本助手**（否则在「下次发送时收起」模式下整个运行回合都不会钉高）。行级 guard、chunk roots 剪枝、chunk 采集、slice 处理四处统一使用这一判定。监听 `data-chat-motion` 属性变化：宿主开始动画某行时把已钉行标 dirty 并解钉，属性离开后再扫回。
- `vendor/src/features/chat-rise/chat-rise.ts`：入场淡入与离场复挂在 `[data-chat-motion]` 内直接跳过（`skip()` 计入 tally：`arrival inside host motion` / `exit: inside host motion`）。
- `vendor/src/features/chat-wait/chat-wait.ts`：新增并导出 `markRunningParts(words)`：给 rc.3 运行行的 `span.runningContent` 父节点补 `data-dsh-claude-part="running-content"`，给 `aria-hidden="true"` 的装饰子节点（鲸尾）补 `running-icon`；返回 undo，按原值精确还原（原本没有则移除、已有其它 token 保留、已有该 token 不重复）。`lineOf` 换上/换下宿主 words 时应用与撤销；`release()` 与整组卸载时也撤销。`vendor/entry.ts` 为离线测试导出该函数。
- 版本 `0.3.3-ci.10`（package.json / package-lock / README 徽章）；README、`docs/DETAIL.md`、`91-settings.js` 设置页 testIntro 与若干源码注释里的 0.3.0-rc.2 表述改为 rc.3，并补充 rc.3 新增行为说明。

**验证。** `npm run build`（23 片段）→ `check` → `verify` 共 192 项（揭示 44 + 尾部恢复 7 + 流式到达 12 + 密集流 4 + 性能助手 66 + 偏好重载 48 + rc.3 契约 11）→ `smoke` 全过。新增 `scripts/check-rc3.mjs` 11 项：running-content/running-icon 标记、原值保留与精确还原、不重复 token、`dsh.client.inject`/`immediately`/engines 仍覆盖 rc.3。`check-reveal.mjs` 新增 5 项（最外层容器解析、嵌套 summary 不建立第二个容器也不二次入队、inert 装饰副本不入索引、活 shimmer 文本仍入索引、嵌套标记后的 append 只排新字符）。`check-perf.mjs` 新增 8 项（列上空 scope 仍钉高、`data-chat-motion="collapse"` 行被 guard 判为 motion 并在属性到来时解钉、邻行不受影响、属性离开后恢复钉高、含 motion 后代的行同样先解钉再恢复；解钉/恢复用合成的 MutationRecord 驱动真实的 subscribeMutations 观察者）。

**真机情况。** `C:\Users\alzc\.dsh\logs\desktop-next.log` 在 2026-12-17T00:02:24Z 记录一次热重载失败：`SyntaxError: Invalid or unexpected token` + `client-modules: could not load "dsh-chat-smooth" … loaded without registering "dsh-chat-smooth" via __ModuleLoader__.load`。当时 `client.js` 正被本轮构建重写（`scripts/build.mjs` 直接 writeFile 覆盖），时间点与写入窗口吻合，最可能是热重载读到了截断中的文件；之后各次构建产物 `node --check` 均通过，日志未再出现该错误（成功加载不写日志）。未刷新或操作被用户占用的 DSH 窗口；下一次刷新页面会重新加载最终产物。真机页面内的 rc.3 行为（嵌套 `data-streaming` 的淡入、宿主 `[data-chat-motion]` 折叠让位、运行行 `running-content`/`running-icon`）尚待刷新后人工确认。

## 2026-12-16 · 设置页改为草稿 + 保存按钮（`0.3.3-ci.9`）

用户要求加一个「保存设置」按钮，改动先不生效，点保存后由用户自己重载界面。

`src/91-settings.js` 把组件从即时写入改成草稿模式：`useState` 持有 draft，开关与下拉只改 draft；「保存设置」按钮一次性 `writePrefs(draft)` 写入并提示「已保存，请刷新界面使改动生效」，未保存时提示「有未保存的改动」；「恢复默认」只改 draft，仍需保存。中英文案与主题 token 样式同步更新。

**验证。** `scripts/check-prefs.mjs` 增补草稿闭环：用有状态 `useState` stub 渲染设置组件，确认点击开关不写存储、不改实时 prefs，点「保存设置」才把草稿写入 localStorage 并更新 live prefs。`npm run build/check/verify/smoke` 全过。

## 2026-12-16 · 移植 qingzhou / perf-doctor 的媒体按需加载与后台休眠（`0.3.3-ci.9`）

用户选定 [TsubasaKotori/dsh-qingzhou](https://github.com/TsubasaKotori/dsh-qingzhou) 与 [xiaobu573040026/dsh-perf-doctor](https://github.com/xiaobu573040026/dsh-perf-doctor)（两者均 MIT，已归档的 perf-doctor 只取思路），要求针对 0.3.0-rc.2 移植有用部分，并加入「测试性优化」，同类的合并成一个开关。

**范围决定。** qingzhou 的 M1 代码块限高、M2/M3/M4/M7 的 content-visibility 离屏、perf-doctor 的 lazyTurns/CV 与本插件 `testRenderPerf` 的 `86-long-chat.js` 属同类，不新增开关也不重复实现；qingzhou 的冷归档、Host 路由、设置面板与 perf-doctor 的 LoAF 面板/自动采样、补丁互斥检测属诊断或宿主能力，不在本次范围（诊断能力留作后续）。留下的是两类没有重叠的优化：媒体、后台休眠。

**改动。** 新增 `src/92-lazy-media.js`：只处理聊天列 `[data-chat-flow]` 内的 `img`、`video`，图片补 `loading=lazy` / `decoding=async`，视频补 `preload=metadata`，仅在属性缺失时写入、记录原值并在关闭/卸载时精确恢复（原本没有则移除）；`visibilitychange` 到 hidden 时暂停聊天列中正在播放的视频。新增 `src/93-background-sleep.js`：隐藏页在 `<html>` 写 `data-dsh-motion-parked`（`05-styles.js` 暂停动画与过渡），隐藏 45 秒后写 `data-dsh-motion-sleep`、调用 `performance.clearResourceTimings()` 并回调安装层；`90-install.js` 用 `deepAsleep` 暂停/重启 `longChatRender`，`testLazyMedia`、`testBackgroundSleep` 两个实验开关分别门控两个助手。

**设置。** `91-settings.js` 的「测试性优化」组从两项变四项，新增「媒体按需加载」「后台休眠」；同组仍受草稿+「保存设置」+用户自行刷新流程控制。`00-scope.js` 默认值 `testLazyMedia: true`、`testBackgroundSleep: true`。

**验证。** `npm run build`（23 片段）→ `check` → `verify` 共 166 项（37+7+12+4+58+48）→ `smoke` 全过。新增 `scripts/check-perf.mjs` 用例：img 补 lazy/async、video 仅 metadata、宿主已设 eager/sync 不被覆盖、聊天列外图片不动、隐藏暂停视频、卸载精确恢复原属性并移除监听；背景停靠、深睡延迟、可见唤醒、关开关时唤醒、卸载后不响应、停靠样式。`scripts/check-prefs.mjs` 增加两个新实验开关的关/开重载检查。真机 DSH 设置页未完成确认：窗口被用户操作占用，自动化点击未能稳定打开设置页；本轮仅以构建与脚本验证为准（也未做长时 45 秒挂机观测）。

## 2026-12-16 · 验证开关重载后生效并修复 reducedMotion 持久化（`0.3.3-ci.9`）

用户要求逐项确认设置页开关关闭/开启后重载真的生效。为此写了 `scripts/check-prefs.mjs`：每项开关都走「装 → api.set → 卸 → 重装 → 读存储与实际 motion/extra 列表」的闭环，覆盖五项动效、messageEnter 两值、两项性能助手、两个实验门控、reducedMotion 与系统偏好下限。

**发现并修复一个真实 bug。** 原来的 `writePrefs` 在持久化时刻意 `delete stored.reducedMotion`，`loadPrefs` 又把 `prefs.reducedMotion` 写成 `media || stored.reducedMotion`，导致用户在页面里打开「减少动态效果」后重载就被忘掉：存储里没有该键，重载后回到 false，动效全部复活。这是唯一一个不能Reload生效的开关。

修复：`reducedMotion` 现在和其他开关一样写入 localStorage；系统偏好改为缓存的 `systemReduced`，`motionReduced()` 返回 `systemReduced || prefs.reducedMotion`，因此系统偏好仍是下限（不会覆盖用户选择），body 的 reduced 标记也改用 `motionReduced()`；`reset()` 恢复默认值即可。

**验证。** `scripts/check-prefs.mjs` 共 39 项全过：每个动效开关关→重载停、开→重载起；messageEnter 两值持久化；性能助手与其实验门控（含 body 属性）关/开重载行为；reducedMotion 开→重载全停、关→重载全起；系统偏好只作下限不写存储。已把该脚本接入 `npm run verify`。

## 2026-12-16 · 合并 `ci` 进 `dev`：长对话渲染优化、设置页与性能助手；版本线抬到 `0.3.4`（**合并提交**，`0.3.4-dev.1`）

**合并**：`ci` 上 6 个提交（`20df350` → `3aac0fc`，`0.3.3-ci.2`–`ci.9` 之间的后续改动）合入 `dev`，
基数 `2566afc`，`--no-ff`。各提交自身的记录见下面 `ci` 的 6 条；本条只记合并本身。

**版本**：基数 `0.3.3` → `0.3.4`，按 `dev` 分支规则写成 `0.3.4-dev.1`。冲突处原为
`0.3.3-dev.1` 与 `0.3.3-ci.9`，合并时按用户指定的新基数定，lockfile 用 `npm install --package-lock-only` 同步。
README 徽章同步为基版本 `0.3.4`（不带预发布后缀，以 `package.json` 为准）。

**冲突**：`README.md`、`package.json`、`package-lock.json`、本文件四处；源码 33 个文件全部自动合入。
本文件里 `ci` 的 6 条记录在前（更新在上），`dev` 独有、`ci` 没有的上次合并记录保留在它们之后。

**验证。** 在仓库根跑 `check` / `build` / `verify` / `smoke` 全绿；真机表现以用户实测为准。

## 2026-12-16 · 修复设置页开关圆点定位与过渡（`0.3.3-ci.9`）

真机截图显示开关滑块脱离绿色轨道、点击只硬切。原因是 `.dsh-motion-settings-switch::after` 用了 `position: absolute` 但开关本身没有 `position: relative`，圆点以更外层祖先为包含块；样式也没有 `transition`。

`src/91-settings.js` 给开关自身加 `position: relative`、去掉会吃掉伪元素位置的 `padding`，把伪元素固定在 `top: 2px; left: 2px`，并为轨道背景和滑块 `transform` 加 180ms 过渡；焦点态保留 `focus-visible` outline。颜色仍走 DSH 主题 token。

`npm run build/check/verify/smoke` 全过。热重载后真机截图确认滑块都在轨道内，滚动时跟随行一起移动，点击“行淡入淡出”能即时切换状态。

## 2026-12-16 · 添加 DSH 设置页与测试性优化开关（`0.3.3-ci.9`）

用户要求在 DSH 设置侧栏加入本插件入口，暴露各项功能开关，并把今天两次性能优化提交做成测试性优化开关。只改 `ci` 工作树。

**接入事实。** 已安装 DSH 0.3.0-rc.2 的 `@deepseek-ai/dsh-client-ui-settings` 说明和 `src/client/contract/slots.ts` 确认：功能设置页注册 `settings.section` list 条目（`id`/`order`/`label`），页面由 shell 的 `settings.section.view` Factory 渲染；侧栏设置外壳由 `ui-settings-general` 提供，插件没有单独的侧栏入口 slot。图标可用 `settings.section.icon`，本插件未注册，使用默认图标。

**改动。** 新增 `src/91-settings.js`：注册 `settings.section` 条目 `dsh-chat-smooth`，用本插件自己的轻量 React 控件（checkbox 带 `role="switch"` / `aria-checked`，消息入口用 select）展示六项动效、`longChatRender`、`sessionListGate`、`reducedMotion` 和两个实验开关，另有恢复默认、版本、当前助手。`package.json` 的 `dsh.client.inject` 增加 `@deepseek-ai/dsh-client-ui-settings-general`，保证设置 slot 声明先于本插件。`90-install.js` 装配时挂载设置样式与页面注册，卸载时一并清理。

**测试性门控。** 新增 `testPerfBoost`（对应 `9416233`，门控 `sessionListGate`）和 `testRenderPerf`（对应 `aa84736`，门控 `createLongChatRender()` 与 body 上的 `data-dsh-motion-render-perf`）。CSS 的逐行/分块内容可见性、流式 `contain: layout`、composer `contain: style` 都只在 body 带该属性时生效；表格主题在该属性缺失时才用回 `table:has(thead)`，属性存在时继续用 JS 维护的 `table[data-dsh-motion-has-thead]`。两个实验开关默认开启，因此当前行为不变。

**验证。** `npm run build`（21 片段）→ `npm run check` → `npm run verify` 共 100 项（37+7+12+4+40）→ `npm run smoke`（含设置页注册和渲染）全过。尚未在真机 DSH 设置侧栏人工点开确认可见性与主题一致性；构建产物已由热重载链路加载，但页面截图/交互未做。

## 2026-12-16 · 参考 dsh-plugin-polish / dsh-scroll-boost / dsh-webui-perf 重写长对话与代码块渲染（`0.3.3-ci.9`）

用户选定三个参考仓库，要求把主线程与代码块渲染优化迁移进本插件、按 DSH 0.3.0-rc.2 适配。只改 `ci` 分支。

**0.3.0-rc.2 事实（读 `resources/app/node_modules/@deepseek-ai` 源码核对）：**
- `CodeBlock.tsx` 已有 `useViewportHighlighting`（首次进入视口才激活高亮）与 `StreamingHighlightSession`（流式按行增量高亮）；`incremental.ts` 已有未闭合围栏增量解析。`highlight.ts` / `katex.tsx` / `MarkdownText.tsx` 没有结果缓存；已落定的 CodeBlock 进入视口后仍在 render 里同步 `codeToHtml`。
- `ChatView` 的 flowItem 没有 `content-visibility`。`ReasoningRow` 根有 `data-variant="think"` + `data-state="running"|"ok"`，展开正文是 `[data-markdown-variant="compact"]`；`ChatGroupSeat` 有 `[data-step-process-content][data-chat-flow]`，直接子 step 带 `data-chat-flow-key`；代码块 body 是 `[data-code-block-content] > pre`。
- 轨迹表有 `data-record-index` / `data-turn-start` / `data-terminal-request-boundary` / `data-request-only` / `data-collapsed-summary`，虚拟化时出现 `[data-virtual-spacer]`。
- rc.2 的 `react/jsx-runtime` 对外是 `__toESM` 生成的只读 getter 副本（`runtime.jsx = ...` 在严格模式下抛错），不能靠替换 `jsx`/`jsxs` 包装导出的 `CodeBlock`；这条路已试后撤销。

**改动。**
- `src/86-long-chat.js` 重写为 scroll-boost 核心的 rc.2 适配版：行级 `data-dsh-motion-row` 用逐行实测内容盒高度（减去 padding/border，字面量写 `contain-intrinsic-block-size`），按 `data-chat-flow-key`（或 anchor/node/group key）+ 16px 宽度桶缓存在 localStorage；ResizeObserver 只读 `contentRect`，把写入推迟到下一帧（避免 RO loop），列宽变化解钉并在 180ms 后重扫；`requestAnimationFrame` 近视口快扫 + 8ms 空闲分片（每片 ≤60 行），滚动/长任务让路；canvas/iframe/video/audio/编辑器/终端/`aria-live`/可编辑/sticky/fixed/table 行跳过。行门槛从 24 条降到 1 条：rc.2 会分页历史，极长会话也可能只剩 9 个顶层行，真实高度逐行钉高不再需要“足够长”才划算。
- 同一文件的块级部分：长思考正文（`[data-variant="think"] [data-markdown-variant="compact"]`）按直接块、PTC 过程组按 step 分块（均实测内容盒高度、字面量钉高、ResizeObserver 校正、增量补新 step、根重建解钉）；已落定代码块的 `pre` 单独成块（≥120px，减 padding，对应 webui-perf 的代码块 content-visibility 思路）。流式思考正文不钉块，CSS 给 `contain: layout`；`data-state`/`data-streaming` 翻转触发重扫。未虚拟化轨迹表由 `body[data-dsh-motion-traj-static]` 门控的静态规则只跳 `td:last-child`。
- `src/35-idle.js`：`createIdleScheduler(options)` 新增 `waitForStreaming: false`，长对话扫描不再因为运行中就等待（行/块钉高可安全在流式中建立，RO 校正高度）。
- `src/05-styles.js`：移除旧的列级平均高度规则，改为 `[data-dsh-motion-row]` / `[data-dsh-motion-chunk]` 的 `content-visibility:auto` 回退占位、流式思考正文 `contain:layout`、未虚拟化轨迹表静态规则、composer `contain:style`（只用 style）。
- `src/85-md-theme.js`：`table:has(thead)` 改为 `table[data-dsh-motion-has-thead]`，由 JS 在挂载时与新增表格 mutation 后维护（参考 dsh-plugin-polish 的 parentState）。
- `src/00-scope.js` / `src/90-install.js`：`longChatRender` 保持由 `createLongChatRender()` 接管；未新增开关。
- 版本 `0.3.3-ci.9`；package-lock、README 徽章、README 鸣谢与结构、`docs/DETAIL.md`、`vendor/NOTICE.md` 同步。

**验证。** `npm run build`（20 片段）→ `npm run check` → `npm run verify` 共 97 项（37+7+12+4+37；`scripts/check-perf.mjs` 37 项，Node 假 DOM + 真定时器，覆盖逐行钉高/宽度桶/卸载、500 行跨分片重排、画布护栏、推理块与 PTC step 分块、流式不钉块、代码块 pre 分块、:has 替换、会话列表节流）→ `npm run smoke` 全过。**在真机 0.3.0-rc.2（DSH NEXT 进程，window 0.3.0-rc.2）上，宿主热重载实际加载了本轮的中间版本**：localStorage 的 `dsh-chat-smooth:render-cache.v1` 写入了逐行高度（例如 `assistant-step50:12` = 3002px、`turn-tail50` = 33px、`input-message…` = 146px、`process…` = 315px）和 PTC step 分块；第一次运行时日志出现 `ResizeObserver loop completed with undelivered notifications`，改为下一帧写回后不再出现（日志中最后一次为 04:18Z）。最终去掉 codeBlockLazy 的版本也在 04:54:10Z 构建后由宿主热重载加载（localStorage 在 04:54:21Z 重写 render-cache，且不再写 codeBlockLazy 的 probe 键）。**未做概率化长会话帧耗时 A/B**；代码块 pre 分块只在假 DOM 测试中验证，当前可见会话没有可测的大代码块。


## 2026-12-16 · 搬入 dsh-perf-boost 的三项长对话性能助手，适配 DSH 0.3.0-rc.2（`0.3.3-ci.8`）

用户选定上一条评估里优先级最高的三项：`content-visibility` 长对话省渲染、会话列表节流、空闲调度让路。参考 [AlLHHH/dsh-perf-boost](https://github.com/AlLHHH/dsh-perf-boost)（MIT，Copyright (c) 2026 AlL，参考版本 `360ea42` / 0.2.5），只搬思路与必要实现，未搬其全局 rAF/定时器接管、媒体、回收与预热。

**0.3.0-rc.2 事实（读 `resources/app/node_modules/@deepseek-ai` 源码核对，版本 0.3.0-rc.2）：**
- 聊天列为 `[data-chat-flow]`；顶层行带 `data-chat-flow-key`，直接位于列下或位于 `[data-slot="conversation.chat.flow"]` 槽位锚点内（`ChatView.tsx` 260 行、`ChatNodeSeat.tsx` 167 行、`scoped-slots.tsx` 1442 行）。
- 流式标记仍是 `[data-streaming]`（`AssistantMarkdown.tsx` 150 行），运行行 `[data-chat-running]`（`RunningStatus.tsx` 37 行）；`aria-busy` 只出现在 CompactionItem / TurnNavigator / InputBar，不在普通行上。
- `sessions.list` 是 `SnapshotStore<SessionListState>`，形状 `{ ids, byId, phase, projectionsBySession }`（`service.ts` 62–70、282 行）；每行 `SessionSummary` 含 `id/title/displayTitle/cwd/parentId/origin/formatStatus/running/retainedBy/blank/updatedAt/projectionValues`（`service.ts` 32–60 行）。`projectList()` 每次投影更新都 `this.list.set(...)`（728 行）；`projectionsBySession` 只被少数子代理/工作流面板读取，侧栏行读 `ids/byId/phase` 与各 summary 字段。

**改动。**
- 新增 `src/35-idle.js`：`createIdleScheduler()`，`requestIdleCallback`（timeout = delay+1200）或 `setTimeout` 兜底；`scroll` 与 `PerformanceObserver(longtask)` 记忙，250ms 内不执行；流式（`[data-streaming]` 或 `[data-chat-running]`）时最多推迟 6 次 × 1.5s；所有定时器与 idle 句柄登记，dispose 全清。
- 新增 `src/86-long-chat.js`：`createLongChatRender()`。`conversationColumn()` 的顶层行 `[data-chat-flow-key]` ≥24 时给列设 `data-dsh-motion-cv` 与 `--dsh-motion-cv-size`（前 30 行实测平均高度，下限 48px，默认 220px）；已标记且列未换则跳过。每 2.5s 一次空闲巡检；卸载移除属性/变量、清 interval 与调度器。
- 新增 `src/89-session-gate.js`：`createSessionListGate(ctx)` 通过 `ctx.get('sessions').list` 拿 store；包装 `set`/`getSnapshot`。`sameSessionListVisible` 比较 `phase`、`ids`、`byId` 各行的可见字段（忽略 `projectionValues`，`retainedBy` 按值浅比较）；可见变化立即 `rawSet`，纯投影变化暂存并在最多 1s 后 flush 最新值；待发期间 `getSnapshot()` 返回待发值，保证 controller 的读改写（`publishRetention`、`projectList`）不基于旧快照。store 不存在时每秒重试最多 10 次；dispose 先 flush 再恢复原方法。若已有 `__dpbGate`（dsh-perf-boost 已接管）则不再包装。
- `src/05-styles.js` 增加 `body[data-dsh-motion-smooth] [data-dsh-motion-cv] > [data-chat-flow-key]`（含槽位锚点一层）的 `content-visibility:auto; contain-intrinsic-size:auto var(--dsh-motion-cv-size,220px)`；末尾 4 行与 `aria-busy="true"` 行 `content-visibility:visible`；`pre` 单独 `content-visibility:auto; contain-intrinsic-size:auto 300px; overflow-anchor:none`。
- `src/00-scope.js` 新增默认开的两项开关 `longChatRender`、`sessionListGate`；`src/90-install.js` 加 `extras` 映射与 `reconcileExtras()`（不随 `prefers-reduced-motion` 关闭），API 增加 `extras()`，卸载时停止。
- 版本 `0.3.3-ci.8`；`package.json` 的 `verify` 追加 `scripts/check-perf.mjs`；README / DETAIL / NOTICE 更新（鸣谢加入 dsh-perf-boost）。

**验证。** 新增 `scripts/check-perf.mjs`（14 项，Node 假 DOM + 真定时器）：短列不标记、长列标记且占位为实测均值 101px、卸载清标记与高度、流式期间不扫描；`sameSessionListVisible` 对投影变化返回 true、标题/顺序变化返回 false；纯投影 set 被暂存且 `getSnapshot` 返回待发值、1 秒后 flush 一次、可见变化立即发布、卸载 flush 并恢复方法。`npm run build`（`client.js` 20 片段）后 `check` / `verify`（37+7+12+4+14=74 项）/ `smoke` / `bench` 全过。**未在真机 0.3.0-rc.2 页面实测**：`content-visibility` 与跟随/尾部恢复的交互、侧栏 1 秒延迟的观感需刷新后验证。


## 2026-12-15 · 移植上游 `2e1d5202` 的性能优化（engine / shared / caret / chat-wait），`0.3.3-ci.7`

上游 `ebf6786c` 之后新增的提交里，和本插件 vendor 实际在跑的文件有关的全部搬入（`951b5776`、`0808f5e3`、`0410804e`、`5a3da47a`、`6cf55555`）；只做在 `ci`。

- **engine（`951b5776` + `0808f5e3`）**：`batch-select.ts` 的 quiet/containment/bodySelections 改为按需分配，新增 `normalizeAttributeFilter` 在订阅时预小写并缓存；`bus.ts` 的 `additionsOf` 改为订阅者读取时才计算（`batchOriginBySelected` 把过滤切片关联回原始批次），动态过滤与 marker watcher 同步更新 `normalizedFilter`；`match-plan.ts` 的 `pruneRemoved` 对已断连节点直接移除；`host-seats.ts` 新增 `SeatReset` / `registerSeatReset`（`WeakRef` 登记），`closeHostSeats` 调 `resetSeats()` 释放 `cacheFirstMatch` 与新增的 process-turn reader 缓存；`chat-dom.ts` 的列缓存改为可 `reset()` 的对象并登记。这三个与上游基线逐字一致的文件直接取上游最新版（仅别名替换）；本地精简版 `host-seats.ts` / `chat-dom.ts` 按上游最终形态手工适配。`scheduler.ts` 部分未搬（本地没有整页 scheduler）。
- **shared（`0410804e`）**：`shared/motion.ts` 的 `easeValueAt` 改为 128 项反查表 + 2 步牛顿迭代，窄区间二分兜底（文件其余部分随上游最新版带回 `withoutTransition`）；`swapping-text.ts` 保存/清理 `gapTimer`，`setSwappingText` 打 `data-swapping`、结束与 `halt` 时移除；`swapping-text.css` 的 `will-change` 收窄到 `.dsh-claude-swap-label[data-swapping] .dsh-claude-swap-copy`（保留本地印章 `data-dsh-smooth-chat`）。
- **caret（`5a3da47a`）**：`caret-measure.ts` 用 WeakSet 记已测字体族并加 `resetMeasuredFamilies`；`caret.ts` 缓存 `blinkAnim` 与上次 transform/height，几何与裁剪移入 read 阶段、仅在坐标变化时重置闪烁，`will-change` 与闪烁动画只在可见态生效，prefs 变化时重置字体测量；`caret.css` 同步。
- **chat-wait（`5a3da47a` + `6cf55555`）**：`wait-loader.ts` 用 `state.activeAnims` 直接取消动画、不再遍历 `getAnimations()`；`open()` 返回动画数组并在全部 finished 后释放 `fill: both`；`morph` 记录 `activeAnims`；`releaseWaitLoader` 也 drop；`resyncWaitLoader` 加 `state.handOvers += 1`。`chat-wait.ts` 的 1 秒时钟在 `pageHidden()` 时暂停，恢复可见时 `sync()`。新增 `vendor/src/core/page-visibility.ts` 本地精简实现（仅 `pageHidden` / `subscribePageHidden`，首个订阅者懒挂 `visibilitychange` 监听；不带上游 `ASLEEP_ATTR` 与 `engine/notify`）。
- **评估后未动**：`e28a1506` 改的是上游自研 `chat-reveal` 与 `sodium` 主题。本地揭示引擎是自研 `src/70/71`，已实现三阶段批量读色（840 spans 实测 5.27ms → 1.38ms）与按帧发布；它的“连续慢帧暂停逐字淡入”与本地 `src/71-reveal.js` 的显式设计相反（本地选择慢帧照常推进、由后续帧偿还），不改。其余提交（模型菜单、turn-nav、host、主题字体）与本插件无关。
- 版本 `0.3.3-ci.7`，`package-lock.json` 与 README 徽章同步。

**验证（本地，不是真机）。** `npm run build` / `check` / `verify`（60 项）/ `smoke` 全过；额外用 esbuild 转译 `shared/motion.ts` 对 6 条曲线各 201 点与 60 步二分参考比对，`easeValueAt` 最大误差 7.7e-8。未真机实测。


## 2026-12-15 · 移植上游 `ebf6786c`：密集流行为用例容忍帧间隔抖动（三分支同步）

上游 `ebf6786c` 只改测试 `dense-stream-slide.spec.mjs`：密集流断言从「创建动画数 ≤2 且末帧等于 created」改为「动画计数出现持续平台期 `longestStill >= 8`，且停顿后恢复」。本仓库没有上游 `packages/testing` 浏览器行为框架，故在本地以 Node 假 DOM 复现等价校验。

- 新增 `scripts/check-dense-stream.mjs`：从构建产物 `vendor/bundle.js` 取出真实的 `createStreamSlide`，用手动时钟与 `ResizeObserver` 驱动 24 帧密集增长（每帧 +12px、宿主 pin 到底部、间隔 16.67ms），统计 `flow.animate` 调用次数；随后暂停 400ms 再增长一次。四条断言与上游一致：早段有滑动、密集期计数平台 ≥8 帧、密集期列为 0 位移、停顿后恢复滑动（2 → 3 次动画、12px）。
- `vendor/entry.ts` 增加 `export { createStreamSlide }` 供离线校验（不属于客户端公开 API）；`package.json` 的 `verify` 追加该脚本，README 同步。

**验证。** `npm run build` / `check` / `verify`（37 + 7 + 12 + 4 = 60 项）全过。

## 2026-12-15 · 建立 `main` 正式分支并发布 `0.3.3`（正式版）

按用户要求新建 `main` 作为正式版分支并设为 GitHub 默认分支，稳定性 `main` > `dev` > `ci`。

- 从 `dev` 的 `2566afc` 切出 `main`，`package.json` 版本去掉预发布后缀：`0.3.3-dev.1` → `0.3.3`（正式发布规则）；`package-lock.json` 用 `npm install --package-lock-only` 同步；README 版本徽章改为 `0.3.3`。
- README 新增「分支」一节，写明三分支定位与稳定性顺序。
- 推送 `origin main` 并将仓库默认分支改为 `main`。

**验证。** 在 `main` 上 `npm run build` / `check` / `verify` / `smoke` 全过。

## 2026-12-15 · 第四次合并 `ci` 进 `dev`：上游移植、跟随、揭示清理与仓库根重构（**合并提交**，`0.3.3-dev.1`）

**合并**：`ci` 上 8 个提交（`3038ea0` → `6536a0a`，`0.3.3-ci.2`–`ci.6`）合入 `dev`，基数 `7977c95`，`--no-ff`。
各提交自身的记录见下面 `ci` 的 8 条；本条只记合并本身。

**冲突与解决。**

- **仓库根重构两边各做了一次**（`dev` `f11b2bb`、`ci` `6536a0a`，同一目的、独立提交）。合入后取 `ci` 的树：
  仓库根即插件包本体（`src/`、`vendor/`、`scripts/`、`package.json`、`docs/DETAIL.md`、`locale/` 等都在根），
  `docs/devlog.md`、`README.md`、`LICENSE` 也在根；`AGENTS.md` 两边都已删除。`dev` 侧那条重复的重构记录不再单列。
- **`LICENSE` 的 rename/rename**：`ci` 在 `885da58` 新增了根 `LICENSE`（包自身的 MIT 许可），`dev` 把 `vendor/LICENSE`
  从 `dsh-chat-smooth/vendor/` 移到根 `vendor/`。两份文件内容不同，git 的重命名检测误配成同一文件。
  解决：**两份都保留**——根 `LICENSE` 是包的许可，`vendor/LICENSE` 是移植来源的许可。
- **版本号**：`package.json` / `package-lock.json` 取本分支的 `0.3.3-dev.1`（`ci` 侧是 `0.3.3-ci.6`）；`ci` 带来的
  `"license": "MIT"` 与 `verify` 三项链（`check-reveal` + `check-tail-restore` + `check-stream-arrival`）保留。
  lockfile 用 `npm install --package-lock-only` 同步。
- **`README.md`**：只有版本徽章冲突，取 `0.3.3-dev.1` 与 `package.json` 一致，其余自动合入。
- **本文件**：`ci` 的 8 条记录在前（最新在上），`dev` 独有、`ci` 从未有过的「第三次合并 `ci` 进 `dev`」记录保留在它们之后。

**验证。** 在仓库根跑 `check` / `build` / `verify` / `smoke` 全绿，产物 `API_VERSION` 为 `0.3.3-dev.1`。真机表现以用户实测为准。

## 2026-12-15 · 仓库根改为插件包本体（`0.3.3-ci.6`，公开发布结构）

用户指出 GitHub 仓库根应直接是插件包内容，而不是外层工作区（`dsh-chat-smooth/` 子目录 + 外层 AGENTS/devlog）。

- `git mv` 把 `dsh-chat-smooth/` 下的 `docs/DETAIL.md`、`locale/`、`scripts/`、`src/`、`vendor/`、`cordis.patch.yml`、`icon.svg`、`index.js`、`package.json`、`package-lock.json` 全部移到仓库根；外层 `docs/devlog.md`、`README.md`、`LICENSE` 留在根。
- 删除根 `AGENTS.md`（内部协作说明不进公开树）。
- `.gitignore` 的构建产物路径改为根的 `client.js` 与 `vendor/bundle.js`；本地 `node_modules`、`client.js` 物理迁到根（未跟踪）。
- README 的相对链接与命令改回相对仓库根：徽章指向 `package.json`，文档指向 `docs/DETAIL.md` / `vendor/NOTICE.md`，安装链接指向仓库根，构建与校验命令不再需要 `cd dsh-chat-smooth`。

**验证。** 在仓库根跑 `npm run build`（`vendor/bundle.js` 243256 字节、`client.js` 477829 字节 / 17 片段）、`check`、`verify`（56 项）全过；README 相对链接逐个 `Test-Path` 通过。
## 2026-12-15 · 确立 MIT 许可（`0.3.3-ci.6`）

用户选定 MIT。新增根 `LICENSE`（MIT 全文，Copyright (c) 2026 ybtou，与 `dsh-chat-smooth/vendor/LICENSE` 一致）；`dsh-chat-smooth/package.json` 增加 `"license": "MIT"`，`package-lock.json` 随 `npm install --package-lock-only` 同步；README 许可段改为指向根 `LICENSE` 并补 license 徽章。从 `dsh-claude-style` 移植的代码仍沿用其 MIT 声明，见 `vendor/NOTICE.md`。

**验证。** `npm run build` 与 `npm run check` 通过（`vendor/bundle.js` 243256 字节、`client.js` 477829 字节 / 17 片段），版本号未变。
## 2026-12-15 · README 移到仓库根，作为 GitHub 落地页（`0.3.3-ci.6`，公开发布准备）

`git mv dsh-chat-smooth/README.md README.md`。README 内容不变，只调相对路径与目录说明：徽章与文档表的链接改到 `dsh-chat-smooth/` 前缀，devlog 链接从 `../docs/devlog.md` 改为 `docs/devlog.md`；安装与校验命令前补 `cd dsh-chat-smooth`，「结构」一节注明路径相对包目录。

**验证。** 根 README 的 4 类相对链接逐个 `Test-Path` 通过；纯文档改动，不涉及构建产物。
## 2026-12-15 · 修正 README 跟随描述；移植上游 D116 密集流停用整列动画与 #596 提交时释放持有（`0.3.3-ci.6`，已提交，用户确认后提交）

**先更正上一轮的记录。** 12-14 的 `0380808`（ci.5）把跟随描述成「临界阻尼弹簧驱动 transform」，README 与 NOTICE 也照抄了。读代码核实：`stream-slide.ts` 实际是上游 D95 的 WAAPI 滑动——`flow.animate([{transform: translateY(from)}, {transform: translateY(0)}], {duration, easing})`，同帧给运行行与吸顶思考标题做反向动画；`spring.ts` 的 ω=28 / 2400px·s⁻¹ / 24000px·s⁻² / 1ms 积分只被 `scroll-ease.ts` 用于滚动主人写 `scrollTop` 的缓动，与整列跟随无关。README 跟随条目、鸣谢里 Laplace 那条、`vendor/NOTICE.md` 的档数（实为 `CHAT_REVEAL_STEPS = 16`，不是 8）一并改正；徽章版本同步到 `0.3.3-ci.6`。

**移植上游（基线 `2c5f43ce` → master `ebf6786c`，26 个提交里与移植子集相关的只有三条）。**

- **`1e2ad39a` + `03d7e6f2`（D116，取代 D95）：密集流式增长直接跟随宿主。** 新增 `vendor/src/features/chat-follow/stream-arrival.ts`（上游原文）；`stream-slide.ts` 换成上游 master 版本，仅把 `@dsh-claude-style/*` 改成 `@dsh-smooth-chat/*`（4 处 import），其余逐行一致。规则：相邻正向增长间隔按 `min(gap, every*0.6 + gap*0.4)` 平滑，平滑值 ≤40ms 连续两次进入密集；密集期在 `onResize` 里 `stopSlide()` 并直接 return，不再创建整列与反向动画，高度基准与滚动位置记录照常更新，不补播；密集态下单次 gap ≥100ms 视为停顿立即退出，或连续两次慢增长才恢复滑动；换列/切会话重置节奏。
- **`4c6e8eb7`（#596）：发送消息时结束阅读位置持有。** `scroll/submission.ts` 的 `noteBodyChanges` 改为返回本批是否武装了提交暂停；`scroll-owner.ts` 新增 `noteSubmission(records)`，提交行增删时调用 `holds.releaseReader(conversationScroller())`，订阅回调换成它。`stream-slide.ts` 的 `holdGrowth` 守卫变为 `if (foldBusy() || submissionHeld()) return`。上游把提交监听内联在 scroll-owner，本地是 `scroll/submission.ts` + 装配层的拆分，故按本地结构接线，语义一致。
- 未移植：`fold.css` 的展开思考标题白底修复（本地折叠是 `src/84-fold.js` 自研，且该规则依赖主题 canvas token，需单独判断）；turn-nav、模型菜单等不在移植范围。

**新增校验。** `scripts/check-stream-arrival.mjs`（12 项，照上游 `stream-arrival.spec.ts` 的用例）用包内 esbuild 转译纯逻辑模块后断言状态迁移，已并入 `npm run verify`（37 + 7 + 12 = 56 项）。

**版本。** `0.3.3-ci.6`，`package-lock.json` 已用 `npm install --package-lock-only` 同步。

**验证（本地，不是真机）。** `npm run build` 通过；`check` / `verify`（56 项）/ `smoke` / `bench` 全过；构建产物确认含 `nextStreamArrival`、`arrival.dense` 与 `submissionHeld()` 守卫。**未真机实测**：刷新后重点看 ① 高吞吐长思考时不再逐片重建整列动画、由宿主直接跟随，输出放慢或停顿后恢复滑动；② 慢速输出与突发仍平滑滑入；③ 回看历史后发送消息，跳转不再被写回旧位置、后续流式保持在末尾。ci.5 记录过的「代码块逐行输出轻微跳动是否重现」仍未验证。
## 2026-12-14 · 平滑跟随还原为 `3038ea0` 的 transform 弹簧模型（`0.3.3-ci.5`，**已提交**，用户确认后提交）

用户实测反馈输出速度/停顿异常，核对后确认揭示引擎与淡入相关文件（`70-reveal-scan.js`、`71-reveal.js`、`05-styles.js`、`vendor/shared/fade.ts`、`20-frame.js`、`engine/frame|bus|size-bus`、`chat-follow.ts`、`follow-guard.ts`、`chat-rise.ts`）与 `3038ea0` 逐字节相同，节奏常量也一致（`BURST_PER_FRAME=90`、`CATCHUP_CAP_MAX=40`、`BURST_BACKLOG=480`、`MAX_IN_FLIGHT_CHARS=22`、`MIN_FADE_MS=33`）。唯一可能影响观感的是跟随的滚动模型，因此按要求把滚动动画整段还原。

**改动。**
- `vendor/src/features/chat-follow/stream-slide.ts` 与 `vendor/entry.ts` 直接取回 `3038ea0` 版本（`git checkout 3038ea0 --`，两者与已知正常版逐字节相同）：恢复临界阻尼弹簧驱动列 `transform`，不再逐帧写 `scrollTop`；恢复 `SCROLL_EASE_LEAD_PX` 领先量、running 行与吸顶思考表头的反向补偿。上一版新加的两处符号在 `3038ea0` 中已由 `scroll-owner.ts` 与 `scrolls-ease.ts` 提供，逐一核对无缺失，故无需补任何 engine 代码。
- 删除 `scripts/check-stream-slide.mjs`（它只验证“不写 transform、逐帧写 scrollTop”的新模型，已不适用），并从 `package.json` 的 `verify` 中移除；`verify` 回到 `check-reveal` + `check-tail-restore`。
- README 跟随条目恢复 spring/transform 描述，verify 计数改为 37 + 7。

**验证。** `build / verify / smoke / check / bench` 全过：揭示 37 项、尾部恢复 7 项，共 **44 项**。产物 `476187` 字符，`vendor/bundle.js` 241614 字节，与 `3038ea0` 构建规模一致。**未真机实测**：请刷新后重点看代码块逐行输出时的轻微跳动是否重现（该模型正是此前诊断为“变换计入 scrollHeight 引发 pin 回写”的来源），以及整体速度感是否回到已知正常状态。若速度仍异常，则与跟随无关，需查宿主/模型生成间隔；若跳动重现，说明需要在 transform 模型上单独处理 scrollHeight 反馈，而不是改回 scrollTop。确认后说“提交”，我再升 `0.3.3-ci.5`。

## 2026-12-14 · 代码块流式输出轻微跳动：去掉列的变换，改为受尾阈值约束的 scrollTop 缓动（`0.3.3-ci.4`，**已提交**，用户确认后提交）

**现象。** 输出含代码块时出现轻微跳动。检查发现旧 `stream-slide` 对整列 `flow.animate([{transform:translateY(from)},0])`。Chromium 实测：变换后的列底边计入滚动容器 `scrollHeight`（`h = layout + ty`）。宿主 `0.3.0-rc.1` 的 `ChatViewport` ResizeObserver 以 `scrollTop = scrollHeight - clientHeight` 跟随，于是把 `ty` 当作新增内容再写进滚动位置；动画衰减时浏览器又按缩小的滚动范围夹回。合成页面里出现文本停住多帧、随后上跳；代码块逐行换行时正好频繁触发这种高度增长。

**实验。** 在 `.debug` 的本地 Chromium 探针里对照：
- 旧变换模型：增长后参考行连续数帧 `top` 不动，然后一次跳约 15–23px；高密增长时 `ty` 可累计到上限甚至更高。
- 父级 `overflow: clip` / `contain: paint` / `contain: layout paint` 及 flow 负 `margin-bottom`：均未消除 `scrollHeight` 污染或仍阶梯跳动，全部放弃，未进源码。
- 新模型（最终 20px 上限）：流式增长时参考行每帧向上约 1–7px 平滑递减（稀疏增长采样 `124→121→117→114→111→109→108`），`ty` 恒为 0，结束后距底 0；模拟宿主 500ms 采样，稀疏与高密增长两次运行均为 `followingTail=true / drops=0`。

**改动**（`vendor/src/features/chat-follow/stream-slide.ts`）：
- 不再对列或吸顶元素做任何 transform 动画，删除 `runningRows/openThinkRows`、吸顶 header 测量与 counter-slide。
- 在宿主的 ResizeObserver 之后按纯布局的 `scrollHeight - clientHeight` 计算实际尾部增长；立刻把 `scrollTop` 放到 `floor - lag`，随后用 rAF 按原 glide 曲线把 lag 缓动回 0；新增长在旧 lag 未走完时承接剩余距离。
- lag 上限 **20px**，小于宿主内部 24px“仍在底部”阈值，长流中宿主延迟 500ms 的采样仍判定为跟随底部，不抢用户滚动；用户手势仍由原 guard 立即停止 glide。
- release 时若 glide 未完成，先回到底部再卸载，无常驻 rAF；teardown 仍有原 guard 取消。
- `vendor/entry.ts` 导出 `createStreamSlide` 供离线测试使用，不改变客户端公开 API。

**验证。** 新增 `scripts/check-stream-slide.mjs`（7 项，并入 `npm run verify`）用假几何/帧驱动真实构建的 `createStreamSlide`：基线不启动、增长后立刻位于宿主 pin 之下、只排一帧、不调用 `flow.animate`、首帧缓动、最终落地、无残留帧。`check-reveal` 37 项与 `check-tail-restore` 7 项继续全过，共 51 项；`build / check / verify / smoke / bench` 全过，用户确认后提交。真机帧率不由本地模拟证明。

## 2026-12-14 · 续审其余动效：尾部恢复去掉逐帧等待，发送与跟随接线修正（`0.3.3-ci.3`，**已提交**，用户确认后提交）

**范围。** 上一轮已提交 `3038ea0`（`0.3.3-ci.2`）后，继续只读审查 `80`–`88`、`src/90-install.js`、vendor 的 caret / chat-wait / chat-rise / size-bus / bus。

- **尾部恢复等待时不再逐帧轮询**（`src/87-tail-restore.js`）：容器稳定后若宿主还没写滚动，原实现仍每帧 `requestFrame` 直到 420ms 后备或 1600ms 放弃，每次回答结束都占着动画帧。现在只有高度变化/需要稳定确认的两三帧走 rAF；之后由新容器 `scroll`、正文 mutation 或定时器唤醒一次检查，稳定且宿主已写才写 `scrollTop`。视觉落点逻辑不变；高度不稳定时仍逐帧确认，超过放弃时限即停。顺带修复原模块停止时调用未定义的 `cancelFrame(frame)`（应调用 `requestFrame` 返回的取消函数）——旧代码一旦在待恢复期间 teardown，会在此处抛 ReferenceError。`createTailRestore` 去掉未使用的 `ui` 参数。
- **发送与跟随的契约对齐**（`src/83-send-flight.js`、vendor `follow-guard` 已读 `ui.chatSend`）：旧代码写的是 `ui.isEntering`，跟随总有不到这个握手，只能退回全局 `submissionHolds()`。现发布 `ui.chatSend = { isEntering }`，飞行/落地或原地生长期间由真正的动画状态让路，teardown 删除。
- **原地生长入口不再常驻订阅**（`src/83-send-flight.js`）：默认发送是 `fly`，旧实现仍常驻一个 body `childList/subtree` 订阅供 `grow` 检查，并每个批次都进回调。现在只在偏好为 `grow` 且未要求减弱动效时订阅；切换偏好立即退订、撤掉未完成的入场标记，teardown 一并释放。
- **审过但不动的部分**：`84-fold` 只在点击/折叠时走 rAF 与几何读取，静止时不持帧；`85-md-theme` 为静态样式；caret 的测量合并在一帧并只在输入/选区/尺寸变化触发；wait-loader 的四个 lane 未激活时 `display:none`，计时器只在运行行存在时每秒同步。vendor 与 src 两套全局观察器确实重复，但调度/大批量延迟/错误隔离语义不同，合并风险高，不在本轮动。

**验证。** 新增独立 `scripts/check-tail-restore.mjs`（7 项，`npm run verify` 一并执行）：模拟容器替换、三帧后确认无 pending rAF、宿主 scroll 只唤醒一帧并写回末尾、写后摘监听、再次替换后 teardown 能取消待执行 rAF。`check-reveal` 的 37 项继续通过；`build / check / verify / smoke / bench` 全过，产物 476187 字符（UTF-8 文件 476513 字节），API 版本 `0.3.3-ci.3`。**用户确认后提交**：真机表现以用户实测为准，本地验证覆盖构建、回归、调度与冒烟，不包含真机帧率。

## 2026-12-14 · 性能审查：释放揭示标记与颜色表，清理失效块级淡入和跟随死参数（`0.3.3-ci.2`，**已提交**，用户确认后提交）

**背景。** 读取 `session-b4f277e8-9834-4806-bf27-fbd1e071023a` 的全部结论，并按用户澄清在当前 `ci` 工作树继续。前几轮已保留：16 档、逐字淡入、视口裁剪与不抢滚动位置的 WAAPI 滑动模型。这次不换语言、不接管宿主 Markdown 渲染：已安装的 DSH 0.3.0-rc.1 宿主本身已有增量 `StreamingHighlightSession`，重写渲染器会丢原生高亮/工具栏且不减少 CSS Highlight 的重绘成本。

**发现问题与改动。**

- **长会话常驻标记**：淡入结束后 `data-dsh-motion-reveal-run` / `data-dsh-motion-reveal-c` 留在容器与每个着色元素上。现在 painter 逐帧只发布仍在淡入的可见元素，元素最后一个 run 结束时立即释放并清 `readUnder` 缓存；全部排空时同时撤掉容器标记；dispose 移除生成的颜色样式表、释放 IntersectionObserver、清掉两属性。颜色发布器支持复用同一元素的后续淡入。测试新增释放、再次标记与仅移除本发布器样式表的断言。
- **无用的块级淡入残骸**：`blocks = null` 已禁用该路径，却保留 `blockOwnerOf`、`risenBlocks`、`raisePendingBlocks`、`riseBlock`、未使用常量与重复注释。全部删除；`readContainerEntries` 不再为已不存在的 fence 跳过做记录。只保留一种逐字路径与 16 档。
- **Diagnostic 清理**：删除常驻 `__dshRevealClip` 与 `data-dsh-motion-reveal-noclip` 分支（每次可见 run 都读一次的调试属性）；保留实际视口裁剪实现。
- **流式扫描热路径**：进度容器内的 `data-step-process-body` 更新在 `onRecords` 入口就丢弃，不再触发整段正文重新建索引；`appendRevealSnapshot` 缓存拼好的文本，重排时不再每次拼两份整串；节点数不变时 run 不再复制。
- **逐帧分配**：去掉从未读取的 `stepRuns` 及对应子数组；颜色发布只遍历实际绘制元素的 Set；移除 `pendingChars` / `laidOutChars` / `takeLaidOutChars` / `charFade` 断开的跟随传参链（当前 WAAPI `stream-slide` 已不读它）。第 16 档直接输出元素本色，其他 15 档继续 `color-mix`，档位与曲线不变。
- **vendor 低风险精简**：`size-bus` 单订阅时直通且核对目标仍归属；`chat-rise` 删除仅 0.2.3-alpha.3 需要的 `data-current-subcall` 死分支并复用淡入关键帧；`follow-guard` 去掉末尾再次遍历 records。保留 WAAPI 滑行的取消/替换逻辑。

**验证（本地，不是真机）。** `npm run check / build / verify / smoke / bench` 全过，`verify` 37 项通过。真实 Chromium 探针使用预置 16000 个历史标记：改前新消息第一帧出现 175–190ms long task，干净页面无；改后源码的同类探针一次 8720 字符带 token span 的流式代码淡入结束后，残留 `reveal-run`/`reveal-c` 从改前 1075 个降为 0；淡入过程中最高约 55 个（之前随历史单调增长到 1080）。同一合成负载里插件回调累计时间下降，但不同次运行波动明显，不能当作真机帧时间。构建产物由 485726 字节降到约 474K（dev 路径同源对照）。

**未验证。** 没有刷新真实 DSH 页面，也没有真机帧率/手感数据。下一步由用户刷新（profile junction 已指向 `ci/dsh-chat-smooth`）实测：流式正文、带语法高亮代码块、结束后贴底与切换会话。

## 2026-12-14 · 第三次合并 `ci` 进 `dev`：README（**合并提交**，版本仍 `0.3.3-dev.1`）

**合并**：`ci` 上 `7977c95`（新增 `dsh-chat-smooth/README.md`，交代与两个上游项目的归属）合入 `dev`。
`ci` 此前 6 个提交已在上一轮合并中进来，这次只多这一个。冲突只有本文件，源码与 README 自动合并。

**版本**：不变。`ci` 的 README 提交没有动 `package.json`，所以冲突处只有本分支改过的那一侧，
`0.3.3-dev.1` 原样保留。

**README 徽章**：交给 `ci` 时写的是 `version-0.3.3--ci.1`，那是 ci 分支的标识。`dev` 上改成
基版本 `0.3.3`，不带预发布后缀——后缀在每个分支各不相同，写死会让每次合并都冲突一次。
预发布标识以 `package.json` 为准。

**门禁**：check / build / verify / smoke 全绿，产物内 `API_VERSION = '0.3.3-dev.1'`。

## 2026-12-13 · 补 README，写清与两个上游项目的归属

仓库此前没有 README（根目录只有 `.gitignore` 与 `AGENTS.md`）。新增 `dsh-chat-smooth/README.md`，结构照 `nwflower/dsh-claude-style` 的 README 走：居中标题 + 徽章 → 动效表 → 安装 → 目录结构 → 校验 → 文档 → 许可 → 鸣谢。

**鸣谢写的是实况，不是笼统致谢。**

1. `nwflower/dsh-claude-style`（MIT）：揭示、折叠、跟随、发送飞入、光标、等待行、行淡入七项加 `engine/` 基础设施的来源，并交代了改写范围（`@dsh-claude-style/*` → `@dsh-smooth-chat/*`、页面印章改 `data-dsh-smooth-chat`）。顺带记录它自身注明的 `alm-allen/dsh-chat-ux` 血缘。
2. `Laplace-bit/dsh-smooth-stream`（MIT）：只写它实际影响的两处——揭示节奏的 `base × 1.08 + catchup` 与 `silky` 预设数值（`src/70-reveal-scan.js`），以及「逐帧积分 + 携带速度 + 合成层 transform 补偿」这个跟随做法。**曲线本身是本地 `vendor/src/engine/spring.ts` 的临界阻尼（ω=28 / 2400px·s⁻¹ / 24000px·s⁻²），不是上游的 `k=130, c=24`**，README 里明说了，避免虚标。

**两处旧记录有误，以实况为准。** ① 淡入档数是 `CHAT_REVEAL_STEPS = 16`（`src/05-styles.js`），`vendor/NOTICE.md` 里那句「跟随上游为 8」是移植时抄的上游值；② `npm run verify` 实测 32 项通过，不是早前记的 25。README 取实况。

**许可待定。** 仓库至今没有 `LICENSE`，`package.json` 也没有 `license` 字段，README 只能如实写「未附独立 LICENSE，移植代码沿用上游 MIT」。要立许可需要用户定，未擅自添加。

**验证。** `npm run build` 通过（`client.js` 487857 字节 / 17 片段）；README 内相对链接逐个 `Test-Path` 校验，`docs/devlog.md` 原本指向包内不存在的路径，已改为 `../docs/devlog.md`（它在仓库根）。纯文档改动，不涉及运行时。

## 2026-12-13 · 第二次合并 `ci` 进 `dev`；版本线抬到 `0.3.3`（**合并提交**，`0.3.3-dev.1`）

**合并**：`ci` 上 6 个提交（成员行入场、折叠改动画 body、揭示只画视口内的块、跟随换上游滑动模型、
删常驻诊断、尾部恢复改事件驱动）合入 `dev`，`--no-ff`，基数 `9a28ef0`。源码全部自动合并，
冲突只在 `package.json` / `package-lock.json` / 本文件三处元数据。

**版本**：基数 `0.3.1` → `0.3.3`，按 `dev` 分支规则写成 `0.3.3-dev.1`。冲突处原为
`0.3.1-dev.1` 与 `0.3.3-ci.1`，合并时按本分支规则定，lockfile 用
`npm install --package-lock-only` 同步。`engines.dsh` 未动。

**为什么直接跳到 0.3.3**：`ci` 侧已把版本线自行抬到 `0.3.3`（`b16a933`），且这批改动包含
架构级变化（揭示改为只画视口内的块、跟随换成上游滑动模型），不是 `0.3.1` 的补丁。

**净删除**：这批提交净减 208 行——删掉 211 行的常驻滚动诊断（`99-scroll-diag.js`），
`stream-slide.ts` 从 382 行减到约 100 行。上一轮我在交付里指出的「诊断代码不该随版本出去」
已由 `6b3f22d` 处理。

**门禁**：check / build / verify / smoke 全绿，产物内 `API_VERSION = '0.3.3-dev.1'`。

**未验证**：合并后的 `dev` 产物没有重跑真机；各条自身的实测结论见下面 `ci` 的记录。

## 2026-12-13 · 尾部恢复改成事件驱动；版本线抬到 0.3.3（`0.3.3-ci.1`）

这一轮把上一条审查里剩下的三项过了一遍，两项结论要更正，一项真的改了。

**1. 尾部恢复：固定睡眠改成事件驱动。** 换容器后原来先睡 `260ms` 再等高度稳定两帧才写；现在给新元素挂 `scroll` 监听，**等宿主自己恢复位置的那次滚动**再写，高度仍需连续 `TAIL_STABLE_FRAMES` 帧不变，`420ms` 只在宿主什么都不做时兜底。写入前先摘监听，免得自己的滚动把自己叫醒。省掉每条回答结束时 260ms 的空转轮询，落点跟着宿主实际动作走。

**2. 合并 MutationObserver：审查结论有误，撤回。** 上一轮我把 8 处 `subscribeMutations(document.body, …)` 当成 8 个观察器。读 `30-bus.js` 后确认：**每个 root 只有一個 MutationObserver**，选项取所有订阅者的并集，`deliver()` 再按每个订阅者自己的过滤分发。没有可合并的东西。

**3. row-skip：没有代码可删。** `vendor/src/features/row-skip/` 目录本来就不在仓库里（打包时从未装配），只剩两处陈旧记录：`NOTICE.md` 的移植行与 `constants.ts` 的注释。两处都已清理，不涉及运行时。

**版本线。** 按用户要求把基线从 `0.3.0` 抬到 `0.3.3`，分支标识仍为 `ci`，分支内序号从 1 重新起算，故为 `0.3.3-ci.1`（沿用本仓库 `x.y.z-<branch>.N` 的写法）。

**验证。** `check` / `build` / `verify` 全过；`client.js` 487858 字节。真机确认回答结束后仍贴底、切换会话落点正常。

## 2026-12-13 · 性能审查：删掉常驻诊断，尾部恢复加廉价前置（`0.3.0-ci.55`）

按「帧预算 16.7ms、单用户单会话一条流式回答」的负载审了一遍，动了两处**只删不算**的开销。

**1. 删除 `src/99-scroll-diag.js`（-202 行）。** 这个文件头自己写着 Temporary，却一直随插件安装：它包装 `scrollTop` 的 setter 和 `scrollTo`/`scroll`，任何 ≥1px 的滚动写入都要执行一次 `new Error().stack` 再切六帧入日志。流式期间滚动写入每帧都有，这是纯损耗；另外每条回答结束还会跑 1.2 秒的采样循环，每帧遍历全部成员行量高度。它换不到任何用户可见的东西。删除时一并去掉 `90-install.js` 里的安装与 teardown。

**2. `src/87-tail-restore.js` 加廉价前置判断。** 它订阅 `document.body` 的 subtree childList，回调里直接 `currentScrollport()`——一次 querySelector 加沿祖先逐个 `getComputedStyle`。流式回答每个片段就是一批，等于每来一段文字都遍历一次祖先链。现在先比较「被标记的滚动元素」和「聊天列」是否还是上一次那两个，没变就直接返回；宿主换容器时这两个之一必然改变，不会漏判。

**没做的（记下来备用）。** ① 8 个 `document.body` 级 MutationObserver 各自 subtree 遍历，可合并到 `30-bus.js` 的总线只分发一次，改动面较大；② 尾部恢复用固定 260ms 等待 + 1600ms 上限轮询，可改成布局稳定事件；③ `vendor/src/features/row-skip/row-heights.ts` 是死文件（`entry.ts` 只装配 caret / chat-follow / chat-rise / chat-wait），已被打包摇掉，仓库里可删。

**验证。** `check` / `build` / `verify` 全过；`client.js` 495512 → 486996 字节（-8.5KB）。真机跑长回答确认逐字淡入、跟随、折叠与输出结束后的贴底均正常。

## 2026-12-13 · 跟随改用上游的滑动模型（`0.3.0-ci.54`）

**症状。** 新开对话发一条消息，工具行与思考行出现、模型开始回复时，画面上下跳。上一轮把成员行入场动画从 `opacity + translateY` 收成纯 `opacity` 只治掉了入场那一帧，持续性的抽动留了下来。

**定位（读代码对比，不是猜）。** 拿 `vendor/src/features/chat-follow/stream-slide.ts` 与 `E:\Word\HyperLink\dsh-smooth-chat` 的同名文件对比滚动写行为：

| | 滚动位置写入 |
|---|---|
| 上游 | **1 处**，只在「读者按住会话」时 |
| 本插件（改前） | **3 处**：滑动落地写 `scrollTop - lag`、失败后最多 30 帧重试、以及 holdGrowth |

机制：每次内容增长宿主都把滚动 pin 到底部；弹簧把列向下压之后，落地时又写一次 `scrollTop = scrollTop - lag`，宿主下一帧再 pin 回底部——一次「下去一格、弹回一格」。工具行、思考行一次增长一大截，所以触发最密，看起来就是持续抽搐。重试循环还能把这个来回重复几十帧。

**改动。** `vendor/src/features/chat-follow/stream-slide.ts` 整体换成上游实现：WAAPI 直接给列做 `translateY` 动画（从「已携带距离 + 本次增长」滑回 0），并给被 pin 的行、吸顶的思考表头做反向动画抵消。**滑动路径不再写任何滚动位置。** 接口与依赖（`motionEaseAt`、`SCROLL_EASE_LEAD_PX`、`--dsh-claude-duration-slide`）两边一致，属直接替换。

同时删掉：`landSlide(giveBack)` 的滚动回写与 `retryGiveBack` 重试、`holdBack` 地板、`STRUCTURAL_GROWTH_PX` 分支——它们都是为治这个跳动加的，方向本身就错。临时诊断片段 `98-jump-diag.js` 只在定位期间存在，未入库。

**验证。** `grep` 确认滑动路径只剩 1 处 `writeScroll`（与上游一致）；`check` / `build` / `verify` 全过；真机新开对话发送、工具行与思考行出现、回复过程中不再上下跳。

## 2026-12-13 · 架构改造：揭示只画视口内的块（`0.3.0-ci.53`）

**为什么改。** 揭示引擎每帧为每个正在淡入的 run 注册一条 `StaticRange`，而扫描范围是整个 `[data-streaming]` 容器——一条长回答里绝大多数段落早已滚出窗口，它们的 range 每帧仍要被样式匹配和重绘一次，什么也画不出来。实测的绘制开销 7–12 ms/帧（`71-reveal.js:744`）主要花在这里；纯计算的索引只有 0.025–0.076 ms/片，换语言解决不了。

**改了什么。**

- `70-reveal-scan.js`：索引条目多记一个 `block` 字段——文本节点所属的容器顶层子元素。这个信息在原本就要做的遍历里顺手得到，不需要 `closest()`（每次 2.4 ms 的代价已有实测记录）。顶层子元素顺手交给 IntersectionObserver。
- 新增 `observeRevealBlock` / `revealBlockVisible`：前者维护可见集合（`rootMargin: 400px`，提前一屏开始画），后者回答「这块现在值不值得画」。**观察器没报告过的块一律视为可见**，所以第一帧不会丢字。
- `71-reveal.js`：构图 range 时跳过不可见块的**已结算档位**。`pending` 档永不跳——那些字符必须是透明的，跳过会让未淡入的字提前可见。
- 诊断：`globalThis.__dshRevealClip = { skipped, drawn }`；`document.body` 上带 `data-dsh-motion-reveal-noclip` 可一键关掉裁剪做 A/B。

**没有做的事。** 相邻 range 合并：现有代码已在同一档内把「只隔空白」的 run 合并（`blankBetween`），再跨段合并要处理非连续段落，收益小于复杂度。档位 16 → 8 也没动，而且**不再考虑**：淡入精细度是明确要保住的观感，不作为性能手段。

**验证。** `check` / `build` / `verify` 全过；`.debug/test-reveal-clip.mjs` 单测五项语义（未报告的块可见、离屏跳过、回屏恢复、开关强制可见、空块可见）全过。无头浏览器复现不出宿主的流式触发（揭示不进队列），真机实测通过；诊断口 `__dshRevealClip` 与 `data-dsh-motion-reveal-noclip` 保留，供后续 A/B。
## 2026-12-13 · 成员行抽搐修复 + 折叠按上游模型重写（`0.3.0-ci.52`）

**成员行出现时上下跳。** `src/88-member-enter.js` 的入场动画原本同时动 `opacity` 和 `transform: translateY(6px)`。运行中的状态行（`[data-chat-running]`）本身也是 `data-turn-process-member`，正是跟随引擎做 counter-slide 时写 `transform` 的那一行；两个所有者逐帧抢同一属性，读起来就是一次上下抽动。改为只动 `opacity`，不碰 transform。

**折叠：三次失败后按上游 `dsh-smooth-chat` 的模型重写。** 前三版都在动**外层 root**：`think[data-variant]` 在折叠态被宿主 `contain:size` 钉死高度，写在这里的动画要么被 CSS 覆盖（回弹），要么被 `fill` 定格（行高不跟流式内容，正文叠字）。上游 `features/chat-fold/fold-glide.ts` 动的是 **body**：`[data-open]` 根是 flex 列，body 一缩根自然缩，而且动画从不常驻。

三处关键点：

- `foldExpandedBody()` 只认 `aria-controls` 或「header 父元素的最后一个子元素」，思考行同样落到 `thinkBody`，不需要特例；
- 折叠必须 `preventDefault + stopPropagation` 拦下点击，动画结束后 `control.click()` 重放（`replaying` 标记让重放直接穿到宿主）；展开则相反，点击放行、等宿主挂上 body 的 mutation 再动；
- 展开无 `fill`、播完即 `cancel()`；折叠用 `fill: forwards` 撑到 `confirmCollapsed()` 确认 body 真的卸载（最多 3 帧）才撤，提前撤会让仍在 DOM 的 body 弹回全高。

**验证。** `npm run check` / `npm run build` / `npm run verify` 全过；`.debug/probe-fold-model.mjs` 模拟宿主 React（点击切换 body 挂载），连跑三次一致：展开 24→346（首帧 40，逐帧上升）、折叠 346→24、结束后 `bodyLeft=false`、无 `data-dsh-motion-rolling` 残留、无内联高度。**真机实测通过。**

## 2026-12-13 · 合并 `ci` 进 `dev`；版本基数升到 `0.3.1`（**合并提交**，`0.3.1-dev.1`）

**合并**：`ci` 上 `ci.3`–`ci.51` 的 14 个提交合入 `dev`（`--no-ff`，基数 `119e833`，两边各自改过
`package.json` / `package-lock.json` / 本文件，源码全部自动合并）。这 14 个提交的内容见下面各条，
本次不重述。

**版本**：基数由 `0.3.0` 升到 `0.3.1`，按 `dev` 分支的标识规则写成 `0.3.1-dev.1`。
冲突处原为 `dev` 的 `0.3.0-dev.18` 与 `ci` 的 `0.3.0-ci.51`，合并时按本分支规则定，
lockfile 用 `npm install --package-lock-only` 同步。`engines.dsh` 未动，仍是
`>=0.3.0-alpha.1 <0.4.0-0`。

**为什么升基数**：`ci` 侧这批提交改了淡入模型（真逐字 + 块级淡入）、跟随（纯弹簧）、
折叠、markdown 主题、成员行进场，是行为变化而不是修 bug，`0.3.0` 的补丁位放不下。

**门禁**：check / build / verify / smoke 全绿，产物内 `API_VERSION = '0.3.1-dev.1'`。

**未验证**：这些改动在 `ci` 上由用户实测过（各条记了结论），但**合并后的 `dev` 产物没有重跑真机**。

## 2026-12-13 · 成员行出现时淡入（`0.3.0-ci.51`）

`src/88-member-enter.js`（新增，18 个片段）。`运行命令 / 编辑 / 上下文注入 / 思考` 四种成员行由宿主
在回合走到该步时挂载，此前是直接出现，与上方仍在逐字淡入的文字并列时读作一次闪现。

```
opacity 0 → 1
translateY 6px → 0
220ms，ease-out
```

三处刻意的克制，各自对应一个已知的失败模式：

| 决定 | 原因 |
|---|---|
| 只动**安装之后**新到的行 | 安装前已在页面上的是历史。否则每次刷新、切会话，整个对话会重演一遍入场 |
| **不测量**尺寸 | 折叠组里的行没有盒子；读尺寸会在每次到达时强制布局。盒为 0 时动画本来就画不出东西，这正是想要的结果 |
| 结束即 `cancel()`，不留 `fill` | 留 fill 会把内联 `opacity` / `transform` 留到会话结束，而宿主在工具组收起时往**同一批行**写 `height`、`margin-top`、`opacity`——两个所有者抢一个属性，结果就是行卡在半透明 |

宿主自己正在动画的行（带 `data-chat-motion`）直接跳过。系统减弱动效时整个模块不安装。

**怎么验证的**：`.debug/probe-member-enter.mjs` 在真实 Chromium 里跑产物，新到的行有 1 个 220ms
动画、安装前就在的行 0 个、结束后残留动画 0 个、内联 `opacity`/`transform` 均为 null、
计算后 `opacity` 为 1。

## 2026-12-13 · 跟随退回 ci.9 前的纯弹簧，补换容器恢复与折叠点击窗口（`0.3.0-ci.50`，已实测：跟随与重新进入均正常）

### 一、跟随之乱：把「追一个会抖的目标」整个拆掉

从 `8d77153`（揭示改为真逐字，并与跟随耦合让列按未画字符托底）起，跟随的帧循环变成
`lag = max(step.position, floor)`，`floor` 由 `pendingChars()` 换算成像素。**这个值随每画出一个
字符就下降一次**，所以偏移量每帧被硬移一次，读者看到的就是「输出过程中一直往上跳」。

此后我改了四轮，全部失败：

| 版本 | 改法 | 结果 |
|---|---|---|
| `ci.39`（`044bd59`） | `lag` 改为弹簧追 `floor` | 追的仍是同一个抖动的目标，仅把硬夹取换成平滑追随 |
| `ci.45` | 增长上限改为视口高度 90% | 抖动幅度被放大六倍，「严重跳动」 |
| `ci.45` | 每帧增量限 8px | 补偿只跟到 2px，可视跳动更大 |
| `ci.46` | 还给宿主 pin 的量按增长算 | 仍是同一结构 |

用户提示「看历史提交」后找到分界点：`8d77153` 之前，帧循环只有一行
`running.lag = step.position`，**纯弹簧归零，无 floor、无耦合**。`stream-slide.ts` 整文件回到
`cb6bf7b`（`8d77153` 的父提交，含其之前所有修复），跟随恢复正常。

**教训**：`holdBack` 那层耦合在结构上就是错的——它把一个每帧抖动几百像素的量当作偏移量的
目标/地板。无论用夹取还是弹簧去跟，抖动都会原样传递给读者。

### 二、重新进入会话回到顶部：两个原因，都在我们这边

**其一（`87-tail-restore.js`，本轮新增又修正）**：真机记录证明滚动容器在输出结束那一刻被整个
替换——旧元素停在 5873/6607（跟随尾部），新元素天生 `scrollTop = 0`，宿主只恢复到 3101/14351。
为此新增该模块：只在「容器被替换 + 换之前读者在尾部（≤48px）」时，等 260ms 把新容器放回底部，
只写一次。

第一版有必然触发的缺陷：`scrollTop = max(0, scrollHeight - clientHeight)`，切到另一个对话时
内容尚未挂载，差值为 0，**于是把新对话按到了最顶部**。三处收紧：

- 记录容器所属 `conversationSessionId`，**会话变了直接返回**（新对话开在哪由宿主决定）
- `scrollHeight <= clientHeight + 48` 时不写，继续等
- `scrollHeight` 需连续两帧不变才写

**其二（`84-fold.js`）**：折叠的 records 分支不区分「读者点的」与「宿主重渲染的」。打开会话挂载
几百行、结束时工具组整批改高度，每一行写一次内联 `height`，整列高度随之变动，超出新上限的
`scrollTop` 被浏览器钳制 → 跳顶部。改为只有**点击后 400ms 内**的变化才 roll。

`lastClickAt` 必须在 `onClickCapture` 的**所有早退之前**赋值：展开时内容尚未挂载，`content` 为
`null` 会走早退，真正的动画发生在随后挂载内容的那次 mutation 上。

### 三、诊断器补齐盲区（`99-scroll-diag.js`）

原本只拦截 `scrollTop` 属性赋值。新增 `scrollTo` / `scroll` 方法拦截，并给每条记录加 `via`
字段（`scrollTop` / `scrollTo` / `scroll`）。这一轮据此确认两处 `from: 0` 都不是方法调用造成的，
而是**元素被替换**——写入日志里根本没有对应的写入。

**怎么验证的**：`check / build / verify / smoke` 全绿；真机三份日志（写入栈、`scrollTo` 补齐后
的表格、滚动事件 `same` 标记）逐份对照；用户实测确认跟随与重新进入都正常。

## 2026-12-13 · 淡入时长随每帧取出量压缩，跟随偏移量改为弹簧追 floor（`0.3.0-ci.39`，淡入已实测，跟随失败已撤回）

### 一、块状淡入：根因是「每档时长」与「每帧取出量」不相干

令牌 `--dsh-claude-duration-stream-fade: 360ms`，16 档 → **每档 22.5ms**。「一个字符占一档」
要求速率 ≤ 44 字/秒，而 `MAX_FLUSH_CPS = 400` 是它的**九倍**：输出一快，同一档就挤进九个字符，
它们在同一帧被判为同一档，于是同时亮起。

改法不是调上限，而是让淡入时长跟着走：

```js
const taken1 = Math.max(1, revealChars)
const fadeMs = Math.max(CHAT_REVEAL_MIN_FADE_MS, CHAT_REVEAL_MS / taken1)
const staggerStep = fadeMs / CHAT_REVEAL_STEPS
run.fadeMs = fadeMs
```

- 一帧取 1 个 → `fadeMs` 仍 360ms，**观感与改动前完全一致**
- 一帧取 6 个 → `fadeMs` 60ms，每档 3.75ms，六个字符正好铺满原一档的间隔，**仍然依次起步**
- 下限 33ms（两帧）

`fadeMs` 记在每个 `run` 上，收尾判断 `age >= run.fadeMs` 用各自的值——否则短淡入的字符会在队列里滞留。

实测（`probe-block-fade.mjs`，真实 Chromium，逐帧统计各档覆盖字数）：

| 场景 | 最大单档占比 | 分布档数 | 挤在同档的字数 |
|---|---|---|---|
| 慢流 2 字/帧 | 0.22 → **0.17** | 3.1 → 7.7 | 11 → 8 |
| 快流 12 字/帧 | 0.33 → **0.08** | 3.5 → 11.6 | **49 → 11** |
| 突发 60 字/帧 | 0.31 → **0.09** | 7 → 11.6 | 54 → 15 |

用户实测确认「淡入正常了」。

### 二、跟随往上跳：偏移量被硬夹到 floor 上

`stream-slide.ts` 帧循环原本是：

```ts
const floor = holdBack()
const step = stepSpring(running.lag, running.velocity, 0, dt)
running.lag = Math.max(step.position, floor)   // 硬写
```

`floor` 由 `pendingChars()` 算成像素，而 `pendingChars` **每画出一个字符就下降一点**。`Math.max`
把偏移量直接贴到它上面，于是每画出一点字符，列就被硬移一次——输出过程中每帧都在发生。

改为让弹簧去追 floor：

```ts
const step = stepSpring(running.lag - floor, running.velocity, 0, dt)
running.lag = Math.max(0, floor + step.position)
```

floor 成为**目的地**而非限制：它不动时弹簧静止、零位移；它变化时由弹簧用几帧平滑跟过去。
floor 存在的原意不变——仍保证未绘制文字不会被追进视口。

**待实测。** 若仍跳，需要在真机记录每帧 `scrollTop` / `flow.style.transform` / `scrollHeight`，
不再靠探针推断。

### 三、这一轮撤回的一整批（重置到 `a559386`）

之前为「长会话卡顿」加的四项全部撤掉，因为它们反而引入了新问题：

| 撤回项 | 为什么 |
|---|---|
| `86-row-skip.js`（`content-visibility`） | 改变 `scrollHeight`，直接让跟随失效、往上跳 |
| 每帧标记回收 `unmarkFinished` | 每帧对每个 run 遍历整段文本索引，开销随内容平方增长 → 掉帧 → 每帧取更多字符 → 块状 |
| 会话范围过滤 | 一并回退，避免残留状态 |
| `staggerStep` 固定 15ms | 由「每帧压缩」取代 |

折叠缓动（展开改 `cubic-bezier(0.25,0.1,0.25,1)`、慢帧阈值 25→20ms）也一并重置，未提交。

**教训（第三次踩同一个坑）**：探针量的是我自己构造的场景，不是用户的真实会话。折叠那块因此改了
十七轮。今后行为型改动必须拿到真机数据再动手。

## 2026-12-13 · 折叠动画按真机记录的结构重写，markdown 主题与逐字统一（`0.3.0-ci.37`，**已提交**，用户实测确认折叠动画修好）

### 一、折叠动画：`src/84-fold.js`（新增，15 个片段）

折叠这块改了十七轮，前十六轮每一轮都破坏了界面。**根因不是难度，是方法**：所有探针都按我自己
假设的结构搭，它们证明的是「假设在假结构上自洽」。第十七轮先装了一个纯诊断版（不写任何样式、
不动任何事件），从真机读到结构，才照着改。

**真机记录的结构**（`__dshFoldLog`，此前每一轮都假设错了）：

```text
div._7syNpa_root[data-open]                    高度 25 → 302.3   ← 承载高度的是它
├─ div._7syNpa_header[data-disclosure-header]  高度恒为 25
│   └─ div._7syNpa_row[data-disclosure-row]    高度恒为 25
└─ div.o8Duxq_bodyWrap                         展开时插入，收起时移除
```

对照之下，之前错在哪：

| 轮次 | 假设 | 实际 |
|---|---|---|
| 第 1–12 轮 | 动画加在**展开体**上 | 收起时展开体被 React 移除，动画加在已离开 DOM 的元素上，什么都画不出 |
| 第 15 轮 | `row.parentElement` 是容器 | 那是 `header`，高度**恒为 25**，动画一次都没创建过 |
| 照抄上游 `foldExpandedBody` | 靠 `aria-controls` 找 body | 成员行按钮**没有** `aria-controls`（`controlAriaControls: null`），那条路对成员行永远返回空 |

现在动画加在 **`header` 的父元素**（root）上——三者中唯一既承载变化、又两个方向都留在 DOM 里的：

- **收起**：点击（capture）时把 root 钉在当前高度 → 滚到「减掉展开体」的高度。点击不放行，
  宿主随后移除内容，而 root 高度已不再依赖它
- **展开**：内容挂载后读 root 新高度 → 从收起时的高度滚上去。起点取上一次收尾记录的值；
  没有记录时用「root 高度 − 展开体高度」

两条查找路径都保留：点击从 row 往上走（row → header → root），mutation 从「谁持有 header」判定 root
（展开体与 root 自身都不带折叠属性）。

**排除**：`matches('[data-turn-process]')`（`已完成，用时 X`，宿主自己驱动 `flow-motion`）、
root 自身带 `data-chat-motion`（宿主正在动画）。

实测（`.debug/probe-fold6.mjs`，**按真机记录的结构**搭页面，真实 Chromium）：

| | 值 |
|---|---|
| `rootAnimated` / `headerAnimated` | **1 / 0**（动画在 root 上，不在恒高的 header 上） |
| `stillConnected` / `stillAnimating` | **true / 1**（内容移除后仍在跑） |
| `heightAfterShut` / `rowOnly` | **25 / 25**（精确回到行高，无残留空白） |
| `inlineCleared` | **true** |
| `openAnimations` / `heightAfterOpen` | **1 / 428** |

### 二、markdown 主题：`src/85-md-theme.js`（新增）

移植上游 `theme/typography.css` 的代码块与表格两部分：`.md-code-block` 1px 边框 + **圆角 16px** +
`overflow: clip`；`pre` / `pre code` `font-weight 500`、行高 `calc(23px + delta)`；行内芯片 4px 圆角、
`line-height 1.2`；表格 `border-collapse: collapse`、`min-width: 100%`、`table:has(thead)` 0.5px 边框
+ 圆角 16px + `overflow: clip`、表头 `color-mix 4%`、首末格 16px。

**`overflow: clip` 是关键**：圆角只描边不裁内容，表头底色与代码块背景是矩形，会从圆角外侧露出直角。
用 `clip` 而非 `hidden`，因为 `hidden` 会让自己变成滚动容器、抢走宿主的横向滚动。

实测（`probe-md-theme.mjs`）：`styleMounted true`、代码块 `border-radius 16px`、芯片 `4px`、
`border-collapse collapse`、`min-width 100%`、表头底色 4% 混合、首格 `padding-left 16px`。

### 三、逐字统一（`70-reveal-scan.js`）

此前是**两套机制**混着跑：正文逐字（队列 + 追赶）、代码块 `riseBlock` 整块 240ms 淡入（字符不入队）、
表格逐字。混合输出时三种节奏并排，就是「速度过快和跳过」的来源。

现在 `blocks = null`，`pre` 的字符照常入队、照常逐字；索引也不再跳过 `pre`。**全文只有一套逐字**。

代价要记：代码块着色那一帧（一个文本节点变成几百个 span）会重新建索引，桩里量到 3ms（1600 span）。
这是「真逐字」的固有成本。

### 四、必须记下的两个教训

**1. 模板字符串里的注释不能出现反引号。** 在 `85-md-theme.js` 的 CSS 注释里写了 `` `overflow: clip` ``，
而注释在模板字符串内部，反引号提前结束了模板 → `client.js` 语法错误 → **插件整体不加载**。
表现是探针 `__SPEC__ undefined` 但 `early: []`（没有语法错误报告）。`npm run check` 当时没拦住，
因为是「先写对、事后加注释」引入的。

**2. 探针用自造结构验证假设，等于没验证。** 折叠这块前十六轮的探针全部通过，真机全部失败。
`npm run check` 只在拼装产物时检查模板字符串完整性，**不等于**逻辑正确。

### 五、状态

- 揭示 / 追赶 / 滑动引擎：**`ci.9` 原版**，未动（`71-reveal.js`、`stream-slide.ts` 与 `b73db34` 一致）
- 撤回过的：`FIRST_SIGHT_LIMIT`、让路机制、`row-skip`、`retryGiveBack` 清除、`refreshCounter`、
  阈值 1200、`CAP_MAX 20`
- **仍未解决**：工具行重渲染时的 187.7px 视觉跳——与 `offset` 无关，是宿主把 `scrollTop` 一步
  pin 到末尾。要消除只能把 `scrollTop` 分帧缓动（接管滚动），未做。

**怎么验证的**：`check / build / verify / smoke` 全绿，`client.js` 468,014 字节，`verify` 28 条全过。

## 2026-12-13 · reveal 让路改上游方案、补首次判史，row-skip 与跟随三处修复（`0.3.0-ci.12`，**未采用，已撤回**）

按用户要求把 reveal 的缺失项补齐、让路改用上游做法，并把有收益的优化全部移植。

### 一、reveal 让路：改成上游的「完全停工」

原来（`ci.10`）让路时把队列**搬进 live 并置为已完成**（实色）。这保住了读者的文字，但
仍然每批写一次 pending 高亮、每帧 drain 一次——**在最忙的帧上做最不需要的事**。

上游是彻底停工：扫描端 `if (yielding) continue`、paint 端清空 `liveRuns` + 清高亮。
现在照做：

- `70-reveal-scan.js`：`if (performance.now() < state.yieldUntil) return`（在 scan 入口）
- `71-reveal.js`：让路时清空 `pendingRuns` / `liveRuns` / `paintedStepRuns` 并 `clearHighlights()`

断言随之改写：`an arrival during a slow stretch is not queued :: 0`、
`a slow stretch leaves nothing queued :: 0`。

### 二、reveal 补首次判史（`FIRST_SIGHT_LIMIT = 200`）

`previous === undefined && length > 200` → 记入 `historyContainers` 并跳过。一个引擎从没索引过、
且已有很长内容的容器是**恢复的会话**，不是正在写的回答；整段逐字淡等于一页半透明占位。

断言改写：`a container first seen long is history, not a fade :: 0 runs`、
`a table first seen whole is history, not a fade :: 0 characters`。

### 三、row-skip（新增 `src/86-row-skip.js`，16 个片段）

移植上游的行级跳过，**去掉它的 `node-key` 高度缓存**（只省一次量高，不值得为此维护一张表）。

- 打标：行挂载后 **两帧**量 `getBoundingClientRect().height`，写 `--dsh-motion-row-height`
  并打 `data-dsh-motion-laid-out`
- CSS：只有**打过标**的行才 `content-visibility: auto` + `contain-intrinsic-size: auto <h>`，
  未打标的行照常排版——这是「不塌陷」的来源
- 排除：读者自己的行、`[hidden]`、折叠中（`data-dsh-motion-rolling`）、流式容器内的行

实测（`probe-row-skip.mjs`，真实 Chromium）：40 行全部打标、`content-visibility auto`、
`contain-intrinsic-size auto 98.75px`、**`heightBefore 4382 → heightAfter 4382`（不塌陷）**；
分批插入时每批高度单调 +435 完全一致。

**一次插入 40 行且从未渲染**时会有 240px 的估计偏差（那正是 `ROW_SKIP_GUESS_PX`），
分批插入不会。真实宿主流式是逐行插入，故按分批场景交付。

### 四、跟随三处修复

1. **`retryGiveBack` 泄漏**：只在设置与完成时清，**从不在 `startSlide` 清**。新滑动开始后旧欠账
   仍会在之后的帧触发一次 `scrollTop -= lag`，与新的叠加 → 方向反转。现在 `startSlide` 开头置 `null`。
2. **`counters` 快照失效**：工具行重渲染替换原行后，新行不在快照里 → 它跟着列的 `transform`
   移动，读作「那行往反方向走」。新增 `refreshCounter`，在 `writeOffset` 里补进新的 pinned 行。
3. **`STRUCTURAL_GROWTH_PX` 120 → 240**：190px 的工具行增长原本被整帧接受（跳 190px），
   现在走补偿（`offsetPeak 236.8`、`offsetReversals 1`）。

**仍未解决**：工具行 `biggestVisualJump` 仍 187.7——与 `offset` 无关，是宿主在内容突增那一帧
把 `scrollTop` 一步 pin 到末尾。消除它只能把 `scrollTop` 分帧滑过去（接管滚动），未做。

### 五、一次性错误（要记）

在 `85-md-theme.js` 的 CSS 注释里写了反引号（`` `overflow: clip` ``），而注释在**模板字符串内部**
→ `client.js` 语法错误 → **插件整体不加载**。表现是探针 `__SPEC__ undefined` 但 `early: []`
（没有语法错误报告）。`probe-row-skip.mjs` 里我又犯了一次同样的错。

**教训：模板字符串内的注释不能出现反引号。**「`npm run check` 过」不等于「模板字符串完整」——
那次是我先写对、事后加注释才引入的，check 只在拼装产物时才报。

### 六、上游对比结论（三份逐函数审查）

- **批处理与帧管线**：`frame.ts` / `bus.ts` / `size-bus.ts` / `batch-select.ts` 与上游**逐字节相同**，
  无需移植
- **代码块与表格**：上游**没有任何块级分支**，全走逐字；token 重渲染那帧因
  `oldMiddle × newMiddle > 4096` 直接 `continue` → **上游就是闪**。我们用 `riseBlock`（每 fence 一次）
  与 `tailOnly`，实测 `riseCalls` 恒为 1
- **上游无速率估计、无队列、无 pending**；我们保留这三套（它们解决的正是「排好版未淡」的空洞）

**回归**：`fence only` `0/10/0`、`mixed batch` `0/27/0`、`fence mid-stream` `41/530.7/0`
（前两个的 10/27 是 row-skip 打标时的微调，真实逐行插入场景不出现）；
结束态 `finalOffset 0`、空白 26；折叠 `duration 200`、内联高度已清空；`verify` 28 条全过。

**怎么验证的**：`check / build / verify / smoke` 全绿，`client.js` 473,261 字节。**未在真实页面实测**。

## 2026-12-13 · 折叠展开动画落地，reveal 加慢帧让路与帧间隔补偿（`0.3.0-ci.10`，**待实测**）

按上游方案补齐三处。

### 一、折叠展开动画（新增 `src/84-fold.js`，14 个片段）

**此前 `ui.chatFold` 从未被提供**：`stream-slide.ts` 里 `foldBusy()` 恒为 `false`，那套「折叠时
让滑行让路」的 guard（`markHold` / `releaseHold` / `FOLLOW_HOLD_ATTR`）全是死代码。

照上游 `chat-fold/fold-glide.ts` 实现：

- **载体**：`body.animate` 动画 `height`（px），不是 transform——body 在流里，下面的一切都要跟着动
- **时长缓动**：`FOLD_ROLL_MS = 200`，`easing: 'ease-out'`，`fill: 'both'`
- **可见行程**：内容高于可见区（`foldVisibleReach`，遍历 `overflowY ≠ visible` 的祖先取最小
  `clientHeight`）时改**三段 keyframe**：0→`FOLD_VISIBLE_SHARE = 0.9` 走 ease-out、0.9 处 linear、
  末尾收口，让屏外高度不按可见速度冲过
- **慢帧偿还**：`foldHoldThroughStalls` 等价——每帧读 `animation.currentTime`，帧间隔
  > `FOLD_STALL_GAP_MS = 25` 时把 currentTime **回退** `gap - 16.7`，并延长 busy 窗口，roll 不会
  因为主线程忙而一下跳过一段
- **busy 窗口**：`busyUntil = now + 200 + FOLD_BUSY_GRACE_MS(50)`，`isBusy()` 供 follow 读
- **结束清理**：`removeProperty('height')`，body 回到由内容决定高度，后续重渲染不顶着陈旧内联值

配套：`40-dom.js` 补 `DISCLOSURE_ROW` / `DISCLOSURE_HEADER` / `EXPANDED_ATTRIBUTE`（值取自
vendor 的 `contracts/dom.ts`）；`90-install.js` 里 `createFoldGlide(ui)`，`motionReduced()` 时跳过，
teardown 一并摘除。

实测（`.debug/probe-fold.mjs`，真实 Chromium）：`keyframes ["0px","425px"]`、`duration 200`、
`easing ease-out`、结束后内联高度已清空。

### 二、逐字淡入：加慢帧让路与帧间隔补偿（节奏参数未动）

`CHAT_REVEAL_MS = 240`、16 档、`REVEAL_FLOOR = 0.25`、EMA 系数、追赶比例、错峰间隔**全部未改**。

- **帧间隔补偿**：原来 `slice = gap >= SLOW_FRAME_MS ? gap : min(gap, MAX_FRAME_STEP_MS)`——一次
  120ms 的停顿会让时钟一次走 120ms，所有排队字符同时变老，读作「整段被倒出来」。改为时钟只走
  `min(gap, MAX_FRAME_STEP_MS = 32)`，**余下的 88ms 还给字符**（`bornAt += owed`），fade 跨过忙
  区仍保持自己的长度。
- **慢帧让路**：连续 `CHAT_REVEAL_SLOW_FRAME_RUN = 4` 帧 > `48ms`，判定页面忙而非 hitching，
  `state.yieldUntil = now + 3000`，期间队列直接按已完成搬进 live（实色），淡入退场 3 秒后回来。
  逐字淡入在主线程已忙时本身就是成本。

断言同步：`a slow frame spends only its bounded slice on the clock :: clock 32.0`；
`a stall is given back to characters that have not started :: bornAt 1188.0`（原断言测的是旧的
「时钟走完整 gap」，属实现契约，随设计变更一并改写）。

### 三、表格与代码块

- **主题未移植**：我们是动效插件，vendored 里没有 `theme/typography.css` 那套皮肤；上游对代码块
  「只改宿主 token、不自己写 background」的做法在没有皮肤层时不适用。
- **淡入已是等价行为**：上游靠 `reveal-diff.ts` 的 4096 预算让「闭合后 token 重渲染不再重放淡入」；
  我们用 `state.risenBlocks` 达到同一效果——每个 `pre` 只 rise 一次，token 重渲染那一帧索引跳过
  fence、不会再触发。实测 `riseCalls` 在 1/200/480/1600 span 各场景恒为 1。
- **保持块级而非逐字**：上游代码块走逐字，我们保持整块淡入——这是上一轮实测后的选择（块内逐字
  在高亮重渲染那一帧会更贵），本次不动。

**回归**：真实浏览器三场景仍为 `0/0/0`、`0/0/0`、`42.1/494.2/0`；结束态 `finalOffset 0`、
空白 26（插件关闭基线）；`verify` 28 条全过。

**怎么验证的**：`check / build / verify / smoke` 全绿，`client.js` 459,040 字节。**未在真实页面实测**。

## 2026-12-13 · 撤回 `ci.8` 的落地改动，残留偏移改为不写滚动的静默收尾（`0.3.0-ci.9`，**已提交**，用户实测通过）

**症状**：`ci.8` 之后运行时出现上下大幅跳动。

**处理**：`stream-slide.ts` 整文件回退到 `d49364f`（`ci.7`，用户已验收）。`ci.8` 里三处改动
全部撤回：

- `landSlide` 贴尾时写 `scrollTop = 底部`——每次落地都写一次滚动位置，与宿主自己的 pin 抢写
- `LANDING_PX` 0.1 → 0.5——阈值放宽后流式中会提前落地（交还偏移）再重新起滑，形成拉锯
- `releaseStaleOffset`——在每次 `ResizeObserver` 回调里摘 transform 并 pin 到底

这三处都会产生**滚动位置写入**，而写入是唯一能和宿主 pin 打架的东西。撤回后回到已验证状态。

**只保留一处新改动**：静默收尾。

```ts
if (floor <= QUIET_STOP_PX && Math.abs(running.lag) <= QUIET_STOP_PX) {
  landSlide(false)
  return
}
```

`ci.7` 里弹簧收敛到 **0.11px** 就停住，刚好越过 `LANDING_PX = 0.1`，于是落地永不触发、
滑行循环每帧空转、offset 永远挂在列上。这条用 `landSlide(false)`——**摘掉 transform，不写滚动
位置**——所以它不会和宿主的 pin 争抢，也就不可能造成跳动。

不判速度：位置被 `floor` 夹住时弹簧的速度永远不会自然衰减（它是被夹住，不是收敛），
带速度条件的判据永远不成立——这是实测出来的。

**实测**（`.debug/probe-finish-bottom.mjs`，真实 Chromium + 真实产物）：

| | 改前（`ci.8`） | 改后（`ci.9`） | 插件关闭基线 |
|---|---|---|---|
| 结束后的 offset | 0.11（永不释放） | **0** | 0 |
| 答案下方空白 | 25.9 | **26.0** | 26.0 |

**回归**：三场景 `0/0/0`、`0/0/0`、`42.1/494.2/0`；发送场景 67.78 → 0、画面位移 0、反转 0；
流式场景 `offsetSpan 40.15`。均与 `ci.7` 一致。

**怎么验证的**：`check / build / verify / smoke` 全绿，`verify` 28 条全过。**未在真实页面实测**。

## 2026-12-13 · 输出完成后不留空白：残留偏移必须有归属（`0.3.0-ci.8`，**已提交，随后因跳动撤回**）

**症状**：输出完成后不贴底，下面留出一段空白。

**说明**：这条**未能在桩 harness 里复现**。真实 Chromium + 真实产物，A/B 对照（插件开／关）：

| | 答案下方空白 |
|---|---|
| 插件开 | 25.9 px |
| 插件关 | 26.0 px |

两者相同，说明探针里那 26px 是文档自身的 `padding` + 末段 `margin`，不是引擎造成的。探针里
`scrollHeight - clientHeight - scrollTop` 始终为 0，浏览器在内容收缩时会自己把 `scrollTop` 夹回。
所以下面三处是**按机制修的**，不是按复现修的。

**改了什么**（`stream-slide.ts`）：

1. **落地时按实际贡献量交还**。原来固定用 `scrollTop - lag`，假定 transform 一定撑大了
   `scrollHeight`。现在先移除 transform，再比较移除前后的 `scrollHeight`，用差值
   （`contributed`）作交还量。实测 transform 在三种情况下（普通 / `contain` / `will-change`）
   都恰好贡献 80px，但这层保险让「假定不成立」时不会把画面拉高一截。
2. **是否贴尾改按位置判断**，不再看 `data-chat-following-tail`。那个属性是宿主的标记，答案
   完成时它已经没了——而这正是关键的一刻：宿主完成时会再 pin 一次，那次 pin 包含我们的 offset；
   若随后再减去 offset，就停在底部上方。位置判据
   `scrollHeight - clientHeight - scrollTop <= lag + 1` 不依赖属性。
3. **新增 `releaseStaleOffset`**：流式结束（`slideWanted` 为假）且**没有滑行在跑**时，列上若仍有
   transform，就直接摘掉并在贴底时重新 pin。这正是「offset 没人还」的状态——没有字符会被画进
   那个距离，答案就会永远悬在自己底部上方 `offset` 处，即那段空白。

顺带：`LANDING_PX` 从 0.1 提到 0.5。实测弹簧收敛到 **0.11** 就停住，刚好越过阈值，于是落地
永不触发、滑行循环每帧空转。半个像素低于肉眼可见，且现在落地按实际贡献交还，这点残差不会
变成回弹。

**回归**：`probe-scenarios`（纯 fence / 混合块 / 中途插 fence）仍是 `0 / 0 / 0`、`0 / 0 / 0`、
`42.1 / 494.2 / 0`；`probe-send-jump` 仍是发送前 68.06、画面位移 0。

**怎么验证的**：`check / build / verify / smoke` 全绿，`verify` 28 条全过。**未在真实页面实测**。

## 2026-12-13 · 发送消息后不再跳一下：结构重排收尾要把偏移交还滚动位置（`0.3.0-ci.7`，**已提交**，用户实测通过）

**症状**：发送消息后画面跳一下。

**原因**：上一版（`ci.5`）新增的结构重排分支调的是 `landSlide(false)`，而 `landSlide` 的
`giveBack` 默认为 `true`。这个参数的意思是**把 offset 交还给滚动位置**：

```ts
if (giveBack && running.lag > 0.5) {
  const accepted = writeScroll(scroller, Math.max(0, scroller.scrollTop - running.lag), 'reader')
  ...
}
running.flow.style.removeProperty('transform')
```

offset 代表「宿主已经写过的某个位置」，去掉它而不同时移动滚动位置，整列文字就在一帧里
位移了那个距离。传 `false` 等于把当时正在携带的偏移（实测 61.88px）瞬间丢掉——这就是那一下跳。

发送消息正是最容易走到这条分支的时刻：读者自己那一大段行与宿主的 echo 行一起挂上来，
单帧增长必然超过 `STRUCTURAL_GROWTH_PX`，而那时流式滑行还带着 offset。

**改了什么**：`applyGrowth` 的结构重排分支改回 `landSlide(true)`。

**实测**（`.debug/probe-send-jump.mjs`，真实 Chromium + 真实产物；先快速流式让 offset 起来，
再挂入一个十四行的大行模拟发送）：

| | 值 |
|---|---|
| 发送前 offset | **61.88 px** |
| 发送后 offset | **0** |
| 发送后画面位移 | **0 px** |
| 方向反转 | **0** |

画面位移为 0 说明 `scrollTop` 同步减去了 61.88——交还生效。改之前这一下就是 61.88px 的跳。

**怎么验证的**：`check / build / verify / smoke` 全绿，`verify` 28 条全过。**未在真实页面实测**。

## 2026-12-13 · 代码块着色那一帧不再重建它的文本索引（`0.3.0-ci.6`，**已提交**，用户实测后要求提交）

**症状**：开始输出 markdown 与代码块时有卡顿。

**查到什么**：宿主把一个流式 fence 先当一个 text node 写，闭合后再用「一个 token 一个 span」
重渲染——几百到三千个文本节点替换掉原来那一个。`readContainerEntries` 对容器的每个文本节点建索引，
所以那一帧要把整块重建一遍。而 fence 的字符**从来不入队**（它走块级淡入），这个索引建完就再没被读过。

**改了什么**（`src/70-reveal-scan.js`）：

- `readContainerEntries` 跳过 `pre` 整棵子树，和已有的 `DOM.PROCESS_BODY` 用同一个跳过集。
  改为**手写遍历**而不是 TreeWalker：`FILTER_REJECT` 对文本节点只是逐个拒绝，仍要访问每个节点并
  上溯祖先找 fence；不进子树则一个都不访问。
- fence 的判定与 `riseBlock` 触发**上移到容器循环开头**（读完快照之后）。原来它依赖遍历 fence 内的
  字符，索引一跳过，这条路径就永远走不到；更早还有 `newMiddleLength === 0` 的提前 `continue`。
- `CHAT_REVEAL_BLOCK_MOUNT_CHARS`（240 字符阈值）删除：索引既然跳过 fence，fence 就必须**无条件**
  走块级淡入，否则它的字符既没索引也不入队，会永久透明。
- 新增 `raisePendingBlocks()`，在判定处与容器末尾各调一次，`state.risenBlocks` 保证只触发一次。

**实测**（`.debug/probe-codeblock-cost.mjs`，桩 harness）：

| 场景 | 改前 scan | 改后 scan | 入队字符 | 块级淡入 |
|---|---|---|---|---|
| fence 流式中（1 个文本节点） | 0.70 ms | **0.10 ms** | 0 | 1 次 |
| 着色 200 span | 0.35 ms | **0.15 ms** | 0 | 1 次 |
| 着色 480 span | 1.10 ms | **0.42 ms** | 0 | 1 次 |
| 着色 960 span | 1.91 ms | **0.46 ms** | 0 | 1 次 |
| 着色 1600 span | 3.01 ms | **1.47 ms** | 0 | 1 次 |

滚动三场景不受影响：纯 fence 与混合块 `offsetSpan 0 / jump 0 / bobs 0`，中途插 fence 仍是 42.1 / 494.2 / 0。

**测试桩同步**：`scripts/check-reveal.mjs` 与 `bench-reveal.mjs` 的 Fake 节点补 `nodeType`
（文本 3、元素 1），因为遍历改用了它。

**怎么验证的**：`check / build / verify / smoke` 全绿，`verify` 28 条全过。**未在真实页面实测**。

## 2026-12-13 · 结构性重排不再用 transform 补偿，等待上限与补偿上限分开（`0.3.0-ci.5`，**已提交**，用户实测认可）

**症状**：大量带 markdown 的文本进来时，平滑滚动上下跳。

**查到什么**：`transform` 会把 scroller 的 `overflow` 撑大正好一个 offset，而宿主是 pin 到
`scrollHeight` 的，所以 offset 变化与 `scrollTop` 变化必须同帧抵消。大批 markdown 挂载时这条
抵消链断掉了：实测 `offset` 冲到 240（旧 `LAG_MAX_PX`）并滞留整个淡入期，视觉位置在 90 帧里
净退 0.7px，中间经过 37 次 ±1px 的来回。

**改了什么**（`stream-slide.ts`）：

- 新增 `STRUCTURAL_GROWTH_PX = 120`：单帧增长超过它视为**重排**而非流式，直接接受宿主的定位，
  不做 offset 补偿。一屏内容没法用一屏内的位移去滑，硬补就是「推下去再拉回来」。
- 新增 `HOLD_BACK_MAX_PX = 120`：等待淡入的偏移上限。原来它和滑动补偿上限共用 `LAG_MAX_PX`
  （240），于是「等淡入」能推一整屏。
- 删掉已无人使用的 `LAG_MAX_PX`。

**三场景实测**（`.debug/probe-scenarios.mjs`，真实 Chromium + 真实产物，每帧 pin 到末尾）：

| 场景 | offset 摆动 | 单帧跳 | 方向反转 |
|---|---|---|---|
| 纯代码块（40 行 fence 整块挂载） | **0** | **0** | **0** |
| 混合块（标题 + 列表 + 表格 + 代码块） | **0** | **0** | **0** |
| 流式中途插代码块（24 行） | 42.1px | **494.2px** | **0** |

前两个完全平稳。第三个的 494px 与 offset 无关（offset 只有 42、反转 0），是宿主在内容突增那一帧
把 `scrollTop` 一步 pin 到末尾——fence 有多高就跳多高。`transform` 补偿治不了这个量级的位移，
要平滑只能把 `scrollTop` 分帧滑过去（接管滚动），风险高，用户实测后认为可接受，未做。

**怎么验证的**：`check / build / verify / smoke` 全绿，`verify` 28 条全过。三场景数据见上。

## 2026-12-13 · 揭示改为真逐字并与跟随耦合（`0.3.0-ci.4`，**已提交**，用户实测确认平滑）

**改了什么**：揭示引擎发布两个数，跟随引擎用它们决定滑行到哪里。

- `src/70-reveal-scan.js`：新增 `state.laidOutChars`——每次扫描找到的新字符数，
  **包括空白和块内字符**（它们都占了列的高度）。扫描末尾累加到 state 上等跟随读走。
- `src/71-reveal.js`：`createRevealEngine(ui)` 接上 bundle 共享的 `ui`，发布
  `ui.charFade = { pendingChars, takeLaidOutChars }`——前者是队列里还没画出来的字符数，
  后者是「自上次被读走以来新写了多少字符」，读后清零。
- `src/90-install.js`：`createRevealEngine(ui)`。
- `vendor/src/core/feature.ts`：新增 `CharFadeHandle`，`Ui` 上多一个可选 `charFade`。
- `vendor/.../chat-follow.ts`、`follow-guard.ts`：把两个读数接到滑动。
- `vendor/.../stream-slide.ts`：
  - `charHeight`——每字符多高，由「这次长了多少像素 ÷ 为它写了多少字符」学出来，0.7/0.3 平滑。
  - `holdBack()`——`min(LAG_MAX_PX, pendingChars × charHeight)`，被还没画的字符占的高度。
  - 弹簧的**目标**从 `0` 改成 `holdBack()`；落地判据改成「lag 与 holdBack 之差小于十分之一像素」。
  - `applyGrowth` 仍然只取 `grew`，**不**把 holdBack 瞬间并进去——那是内容落地那一刻下跳。

**为什么**：两个引擎原来各跑各的。宿主把文字一次排好版，滚动就把它当成「已到达」滑进视口，
而揭示还在队首一个字符一个字符地画。结果是读者盯着已经占位、还没上色的空白，等淡入追上来；
模型写得越快，未画的部分越多，空白就越长。这正是「开头淡入和占位出现时间不一致，后面一直在追」。

**实测**（`.debug/probe-install.mjs`，真实 Chromium、真实产物，按宿主的方式 `factory`→`apply` 装入；
410 行已溢出的对话、宿主每帧 pin 到尾部、开头一批 200 字符）：

| 帧 | 已写字符 | 未画字符的高度（offset） | scrollTop | 列高 |
|---|---|---|---|---|
| 0 | 200 | **157.9** | 490 | 1324 |
| 12 | 200 | 106.3 | 672 | 1272 |
| 48 | 200 | 20.0 | 586 | 1186 |
| 84 | 212 | **2.0** | 568 | 1168 |
| 96 | 248 | 25.2 | 617 | 1217 |
| 120 | 320 | 34.7 | 652 | 1252 |

- 队列画完，offset 归零（84 帧 2.0）；新字符到达，offset 重新抬起（96 帧 25.2）。
- offset 与「未画字符数 × 字符高度」一致：200 字符时 157.9，正是那 200 个字的高度。
- 视口底部因此落在已画内容的末尾，**未画的部分在视口下方，而不是留在视口里当空白**。
- 降级正确：`charFade` 关掉时 `ui.charFade` 不存在，`pendingChars()` 恒 0，滑行完全回到原来的行为。

**代价，需要你实测判断**：每来一批新字符，视口会先轻微后撤（示例里 84→96 帧退了 23 像素，
约每帧 2 像素），等画完再前进。这是耦合的必然——要让视口等淡入，它就得先停住。

**已按实测反馈缓解**（同一轮）：`holdBack` 现在减掉一行的余量、再只取六成高度
（`HOLD_BACK_FREE_CHARS = 32`、`HOLD_BACK_SHARE = 0.6`）。同一场景重测：

| | 改前 | 改后 |
|---|---|---|
| 首帧 offset（200 字符积压） | 157.9 | **135.7** |
| 单次后退（84→96 帧） | 20.9 像素 | **15.3 像素** |
| 队列排空落地 | 2.0 | **0.6** |

同时修掉「开头多个块同时淡入」：同一批的块按一档的步长依次进入（`riseBlock(block, at)`，
`delay = at × 一档`），实测三个块同批 delay 为 0 / 22.5 / 45 毫秒，不再是一起亮。

**再一轮：真正的原因在分桶，不在块。** 用户说「还是多块同时淡入，然后才变成逐字」。查下来是
`paint` 里的取档：`Math.max(0, floor(age / 淡入时长 × 档数))`——负 age（还没轮到）被夹到
**step 0**，而 step 0 是 `REVEAL_FLOOR = 25%`，**可见**。于是一个追赶帧取走的十几个字符
（`bornAt` 按一档错开，全部在未来）会在同一帧一起以最淡色浮现，之后才逐个变亮——这就是
「多块同时淡入，然后才逐字」。

改成负 age 归到 waiting 槽（`color: transparent`），和还没被取走的字符一样完全不可见。
实测同一帧：

| | 改前 | 改后 |
|---|---|---|
| 本帧取走字符 | 13 | 13 |
| 其中 `bornAt` 在未来 | 12 | 12 |
| 一次可见 | **13**（全进 step 0） | **1**（只有第 0 个） |
| 等待槽覆盖 | — | 199 字符（全部透明） |

`pendingChars()` 也随之把 liveRuns 里 `bornAt` 在未来的算进去——它们同样没被画出来，
不计入会让 `holdBack` 偏小。

**再一轮：开头空白。** 严格逐字与「没有空白」不可兼得——字符一进 DOM 就占了位置，未轮到的
必须不可见，那段就是空白；开头一批 200 字符同时到达，空白就有 199 个字宽。试过三种按行进入的
做法，全部撤回，理由都是观感：

| 做法 | 结果 |
|---|---|
| 整行 `opacity` 淡入 | 一整块均匀亮起，读作「开关了一下」，不是被写出来 |
| 整行 `clip-path` 从右收 | 实测**在 `p` 上根本不生效**（静态 `inset(0 50% 0 0)` 都裁不掉），等于没做 |
| `mask` 渐变扫过 | 静态 mask 生效；**动画不可用**——`mask-position` 把整行推没了，`mask-size` 与渐变 stop 插值都不生效 |

最终做法：**回到全部逐字，把吞吐和错峰调紧**。行内字符照常入队（真逐字），队列追赶
更快（`CHAT_REVEAL_CATCHUP_PER_FRAME` 16→4、`CAP_MAX` 16→40），同帧字符的出生间隔从
一档（22.5 ms）压到 **3 ms**（`CHAT_REVEAL_CATCHUP_STEP_MS`）。

实测（真实 `client.js` + 桩 harness）：

| 开头批次 | 队列从 200 降到 32 | 清空 |
|---|---|---|
| 200 字符 | **12 帧（0.2 秒）** | 之后回到每帧 4 个的严格逐字 |

逐帧追踪（每帧另写入 3 字符）：

```text
帧  backlog  取
0     200     40     ← 追赶放开
1     163     37
3     103     22
11    34      5
12    32      4      ← 回到逐字节奏
```

`visibleAtOnce` 仍为 **1**：一帧取走 40 个，仍只有第 0 个可见，其余 39 个在等待槽里完全不可见、
按 3 ms 间隔依次开始。所以前 0.2 秒是「快速逐字涌出」，之后是稳定逐字，中间没有整块亮起。

`rowMount` / `CHAT_REVEAL_ROW_SELECTOR` / `CHAT_REVEAL_ROW_FADE_CHARS` 已全部删除。

**再一轮：淡入与滚动的轻微卡顿。** 是我引入的：`holdBack()` 每帧被调用三次（弹簧目标、落地判据、
每次增长），而它原来每次都遍历 `pendingRuns` + `liveRuns`；队列上千时一帧就是几万步。
现在 `paint` 在它本来就要做的分桶循环里统计「未开始」的字符，存进 `state.pendingCharsCache`，
`pendingChars()` 只读这个数。逐字行为不变（实测一帧取 13 个仍只有 1 个可见）。

**没改的**：揭示引擎自己的节奏（上一轮那三处）一行未动；排队字符仍是 `transparent`；
块级淡入保持；`LAG_MAX_PX = 240` 的上限仍然管着 holdBack。

**怎么验证的**：`check / build / verify / smoke` 全绿，`client.js` 439,543 字节，`verify` 28 条全过。
**未在真实页面实测**。

## 2026-12-12 · 开头一批不再把淡入甩在后面：首帧不再空转，积压按到达速率追赶（`0.3.0-ci.3`，**已提交**，用户真机实测后要求提交）

**改了什么**：只动揭示引擎，跟随引擎一行未动。「未轮到的字符不可见」保持原样，没有动过。

- `src/71-reveal.js` `cover()`：引擎空闲后首批到达时，把帧时钟回拨一帧
  （`lastFrameAt = now - 一帧`）。原来 `lastFrameAt` 为 0，首批后的第一帧量到的间隔是 0，
  `if (backlog > 0 && gap > 0)` 整块跳过——那一帧一个字符都不取。
- `src/71-reveal.js` `paint()`：积压超过 `LIVE_LAG`（32）时，每帧取「到达速率 + 每 16 个积压多取 1」，
  夹在 5–16；被同帧取走的字符 `bornAt` 按位置错开一档，所以取十几个也是一排而不是一块。
  稳态流（积压 ≤32）走原来的 2–4，不受影响。
- `src/71-reveal.js` `paint()`：`queueDebt` 封顶一帧的量。原来无上限，积压被上限卡住时每帧涨 20，
  实测涨到 314 而队列几乎不动。
- `src/70-reveal-scan.js`：新增 `CHAT_REVEAL_CATCHUP_PER_FRAME = 16`、`CATCHUP_CAP_MIN = 5`、
  `CATCHUP_CAP_MAX = 16`。
- `scripts/check-reveal.mjs`：新增三条回归（首帧不空转、追赶快于增长、同帧字符错档）。

**为什么**：逐帧追踪（`.debug/probe-trace.mjs`，开头一批 200 字符、模型每帧写 3 个）量出的基线：

```text
帧  backlog  取   gap   debt
0     200     0     0     0     ← 首帧空转
1     203     4    17    21.7   ← 每帧取 4，模型写 3，净追赶 1
15    189     4   251   314     ← 债务每帧 +20，队列 15 帧只少了 11
```

净追赶 1 个/帧，200 字符要 200 帧（约 3.3 秒），而模型一直在往前写——这就是「开头淡入和占位
出现时间不一致，后面一直在追」。

**改后同一场景**：

```text
帧  backlog  取    debt
0     200    13    19.9
1     190    14    24.3
...
32      0     -     6.7    ← 32 帧清空（基线 200 帧）
```

**代价**：积压大时一帧会开始十几个字符的淡入，但它们错开一档，是一排推进的前沿而不是一块。
稳态流实测不受影响：60 帧里 58 帧取 3 个，与到达量一致。

**没改的**：排队字符仍是 `transparent`，必须轮到才可见；代码块的块级淡入保持；跟随引擎。

**怎么验证的**：`check / build / verify / smoke` 全绿，`verify` 28 条全过，`client.js` 435,430 字节。
**未在真实页面实测**。

## 2026-12-12 · 代码块改由块级淡入呈现，逐字留给正文（`0.3.0-ci.3`，**已提交**，随上一条一并实测）

**改了什么**：只动揭示引擎的两个文件，跟随引擎一行未动。

- `src/70-reveal-scan.js`：新增 `CHAT_REVEAL_BLOCK_SELECTOR = 'pre'`、
  `CHAT_REVEAL_BLOCK_MOUNT_CHARS = 240`；`createRevealState()` 新增 `risenBlocks`（WeakSet，按块元素记）。
  扫描时若本批新增字符 ≥240 且落在 `pre` 内，这些字符**不进队列**，块元素收集起来交给
  `hooks.riseBlock`；每元素只淡入一次（同一 `pre` 继续增长时，新增的少量字符照常逐字）。
- `src/71-reveal.js`：新增 `riseBlock(element)`——`element.animate([{opacity:0},{opacity:1}],
  {duration: CHAT_REVEAL_MS, easing: cubic-bezier(.22,.61,.36,1), fill:'backwards'})`，在扫描内同步调用。

**为什么**：代码块是宿主**一次排版好**的，字符早就占了位。按字符入队淡入，它要么一帧齐亮
（burst 绕过每帧上限，实测 1200 字符块首帧点亮 137 个），要么长时间积压——见下一条撤回记录，
积压会带来空白、颜色追赶和滚动卡顿。块级 opacity 是唯一不占队列的做法：一次合成动画，
零 range 注册，观感上块是淡入而不是瞬出。

**实测**（真实 `client.js` + 桩 harness，`.debug/probe-block-rise.mjs`）：

| 场景 | 结果 |
|---|---|
| 1500 字符代码块 | **入队 0**，`riseBlock` 1 次，`animate` duration 240 ms |
| 块后正文 9 字符 | **入队 9**（与文本长度一致，严格逐字） |
| 同容器第二个代码块 | 第 2 次 `riseBlock`（按元素，不按容器） |
| 表格（逐 chunk 重排） | 不受影响：≤240 字符且选择器不含 `table`，实测首帧 4、835 ms |

**代价**：块内部不再逐字，改为整块 240 ms 淡入。

**没改的**：跟随引擎。`LAG_MAX_PX = 240` 挡不住高于 240 px 的块，仍是观感取舍。

**怎么验证的**：`check / build / verify / smoke` 全绿（`client.js` 431,186 字节，`verify` 25 条全过，
`a long streaming block mounted whole fades`、表格四条断言均未受影响）。**未在真实页面实测**。

**版本**：`0.3.0-ci.2` → `0.3.0-ci.3`（`ci` 分支规则），lockfile 用
`npm install --package-lock-only` 同步，产物内 `API_VERSION = '0.3.0-ci.3'` 与
`package.json`、`package-lock.json` 三处一致。

### 附：上一版「块每帧上限」为什么撤回

先把块的每帧上限压到 6–32、并把一帧内取的字符 `bornAt` 错开，真机实测出现三个症状，全部由它引入：

1. **首段空白后才逐字**：块批被压到每帧 6 个，队列开始积压。排队字符画 `transparent`，
   而块的内容宿主已经排好版——占位在、颜色没到。
2. **输出比淡入快**：同一原因，队列越积越长。
3. **平滑滚动卡顿**：积压后 pending 高亮每帧要覆盖几千字符并重建 range，重绘成本随积压线性涨。

**根因**：对块来说「慢速逐字」和「不积压」不可兼得。块字符数由标记决定，不是模型一个个写的；
一帧只渲染一次，同帧取走的字符视觉上必然同档。把每帧数量压小只是把「一帧齐亮」换成「长时间积压」。
该版源码已 `git checkout` 回退，记录保留以免再试一遍。

## 2026-12-12 · 合并 `ci` 进 `dev` 后，版本标识改回本分支的（**本次提交**，`0.3.0-dev.18`）

**背景**：`ci` 快进合进 `dev`（`119e833`），`dev` 因此带着 `0.3.0-ci.2`。快进不产生新提交，
也就没有机会重新定版本号，版本标识与所在分支对不上。按 AGENTS.md，标识由分支决定：
`dev` → `-dev.N`。

**改了什么**：版本 `0.3.0-ci.2` → `0.3.0-dev.18`（`dev` 上一次是 `0.3.0-dev.17`，在 `6dc5d13`）。
lockfile 用 `npm install --package-lock-only` 同步，产物重建。**没有改任何源码，
也没有改 `engines.dsh`**——范围仍是合并带来的 `>=0.3.0-alpha.1 <0.4.0-0`。

**合并本身**：快进，无合并提交。`dev` 与 `ci` 的代码在此之前完全一致，区别只在版本标识。

**门禁**：check / build / verify / smoke 全绿，产物内 `API_VERSION = '0.3.0-dev.18'`。

**未验证**：没有在真实页面跑过。合并带来的范围变更在 rc1 上的核对是静态的，见下面 ci 那条。

## 2026-12-12 · 适配范围收到 0.3.0：`0.3.0-alpha.1`–`0.3.0`，不再声明 0.2.x（**已提交**，`0.3.0-ci.2`，**未在真实页面实测**）

**改了什么**：`engines.dsh` 由 `^0.2.3-alpha.4 || ^0.3.0-alpha.1` 改为
`>=0.3.0-alpha.1 <0.4.0-0`。版本 `0.3.0-ci.1` → `0.3.0-ci.2`，lockfile 用
`npm install --package-lock-only` 同步。**没有改任何源码。**

**为什么是源码零改动**：`ci` 分支此前三个提交（`b5c33f3`、`37e671e`、`4275367`）本来就只动过
`package.json`、`package-lock.json` 和这份 devlog——所谓「0.3.0-alpha.1 适配」只是放宽了声明范围，
源码与 `dev` 一行不差。所以这次也没有「0.2.2 / 0.2.3 的适配代码」可撤：源码里没有按宿主版本分支的
逻辑，唯一和 0.2.3 绑定的就是声明里那一段，这次去掉了。

**「撤销 0.2.2 的适配」没有可撤的对象**：本分支的声明从未包含 0.2.2。
`vendor/src/contracts/dom.ts` 头部注释写着「as dsh 0.2.2-rc.5 through 0.3.0 ship it」，
那只是说这些选择器是从 0.2.2 起读出来的，不是兼容分支。

### 核对（对着 rc1 的实际构建产物，不是源码）

本机已装 `@deepseek-ai/dsh-desktop 0.3.0-rc.1`
（`E:\IDE_DeepSeek\DeepSeek Harness\resources\app.asar`）。产物是宿主真正发到页面的东西，
所以全部核对都在它上面做，`0.3.0-alpha.1` 的产物作对照。

| 面 | rc1 对 alpha.1 | 怎么核的 |
|---|---|---|
| 插件读取的 43 个宿主属性 | **全部存在**，没有一个是 rc1 删掉的；也没有本来就失配的死选择器 | `.debug/audit-host-attrs.cjs`，扫 204 个 client bundle |
| `__ModuleLoader__.load({ id, factory })` | 未变，不注册就报 `loaded without registering` | `dsh-client-modules` |
| 同一 id 注册两次 | 仍抛 `duplicate factory registration` | 同上 |
| `engines.dsh` 判定 | 未变：`semver.satisfies(v, range, { includePrerelease: true })` | `dsh-app-boot/lib/index.js` |
| `data-streaming` 所在层级 | 未变，仍在 `AssistantMarkdown` 的根 `div` | `dsh-client-ui-chat` |
| 流式 markdown 渲染 | 未变：`StreamingRenderer` + `IncrementalMarkdownParser`，`UNSTABLE_TAIL_BLOCKS = 2` | `dsh-client-ui-primitives` |
| 跟随门禁、滚动容器、工具卡片、流行、输入框 | 写入元素与相邻属性**逐字相同** | `data-chat-following-tail`、`data-conversation-scroll`、`data-step-process-body`、`data-chat-flow-kind`、`data-composer-input` |
| 宿主自己写滚动 | 未变：`scrollTop=` 10 处、`scrollTo(` 4 处、`behavior: smooth` 2 处、`overflowAnchor` 2 处 | `ui-chat` 与 `ui-conversation` 的产物计数 |

### 范围的两个边界，都是实测出来的

用宿主自带的 `semver 7.8.5`、同样的 `includePrerelease: true` 验的：

| 宿主 | 结果 |
|---|---|
| `0.2.2-rc.5`、`0.2.3-alpha.4`、`0.2.3` | **拒载** |
| `0.3.0-alpha.1`、`0.3.0-rc.1`、`0.3.0`、`0.3.1`、`0.3.9` | **加载** |
| `0.4.0-alpha.1`、`0.4.0` | **拒载** |

**上界必须写 `<0.4.0-0`**：写成 `<0.4.0` 时，带 `includePrerelease` 的判定会把
`0.4.0-alpha.1` 放进来——实测确认。以后收到别的范围也要按这个写。

**门禁**：check / build / verify / smoke 全绿，`client.js` 产物内 `API_VERSION = '0.3.0-ci.2'`。

### 未验证

- **没有在 rc1 的真实页面上跑过。** 以上全部是对着产物的静态核对，能排除「选择器失配」，
  排除不了运行时行为差异。
- **`dev` 和 `ci` 不能同时装进一个 profile**：包名和加载 id 相同，宿主会抛
  `duplicate factory registration`。装 `ci` 之前先把 profile 里指向 `dev` 的 junction 换掉。
- 这次改动之后 `ci` 的产物在 0.2.3 宿主上会被拒载，这是预期行为。

## 2026-12-12 · 审查（续）：引擎在 0.3.0-alpha.1 上能否正常工作（**无代码改动**）

上一条核的是「选择器有没有失配」。这条核的是「加载后引擎会不会正常跑」——对着 0.3.0 的
源码，把插件依赖的每一处宿主行为读出来，和 0.2.3 对照。

### 加载链

| 问题 | 0.3.0-alpha.1 | 证据 |
|---|---|---|
| 产物注册方式 | **未变**，仍要求 `__ModuleLoader__.load({ id, factory })` | `client/modules/…/system.ts:382`：`loaded without registering "${id}" via __ModuleLoader__.load` |
| factory 返回形状 | **未变**，宿主自己的 client 包都是 `export { apply, inject }` | `ui-chat/src/client/index.ts:3` |
| `engines.dsh` 判定 | **未变**，`semver.satisfies(v, range, { includePrerelease: true })`，仍是唯一判据 | `boot/app-boot/…/plugin-compatibility.ts` |

**一个要记住的约束**（`system.ts:262–264`）：0.3.0 对**同一个 id 注册两次直接抛错**
`duplicate factory registration`。`dev` 和 `ci` 两个 worktree 的包名和加载 id 完全相同
（都是 `dsh-chat-smooth`），profile 目前只挂了 `dev` 那一份。**不要把两份装进同一个 profile。**

### DOM 结构

| 面 | 0.3.0-alpha.1 | 和 0.2.3 比 |
|---|---|---|
| 对话列 | `ChatView.tsx:260` `data-chat-flow=""`，在 `:257` 的根里面 | 父子关系未变 |
| 跟随门禁 | `ChatView.tsx:257` `data-chat-following-tail` 在根上 | 未变 |
| `data-chat-flow` 不唯一 | 组内容也带（`ChatGroupSeat.tsx:206`） | **不是 0.3.0 引入的**，0.2.3 同样 |
| 工具卡片 | `ChatGroupSeat.tsx:203` `data-step-process-body` | 未变 |

### 宿主自己写滚动的地方（插件滚动所有权的对立面）

`use-chat-viewport.ts` 有 9 处直接写 `scrollTop`，`use-scroll-follow.ts` 有 5 处 `scrollTo`，
其中两处是 `behavior: 'smooth'`。**这些都不是 0.3.0 新加的**：0.2.3 的压缩包里
`overflowAnchor=active?\`none\`:\`\`` 和现在的三元表达式逐字相同。插件的滚动所有权模型
本来就是在这个环境里写的，0.3.0 没有改变它。

### 纠正上一份核对的一处表述

`b5c33f3` 写 `data-chat-motion` 是「行级折叠动效，与插件列级 transform 不同层」。
**它其实在列上**（`ChatView.tsx:261`，和 `data-chat-flow` 同一个元素），CSS 通过
`.column[data-chat-motion] > :not([data-chat-motion])` 作用到每个直接子元素。
结论「不冲突」仍然成立——宿主的 `flow-motion.ts` 写的是**行**的 `height`/`opacity`/`translate`，
插件写的是**列**的 `translate3d`，元素不同、不互相覆盖——但理由不是「不同层」。

### 源码回答不了的

- **折叠时正在流式输出**：宿主的 `flow-motion.ts:294` 会给行写 `translate` 做位移补偿，
  插件同时给列写 `translate3d`。两者叠加时读者看到什么，只能实测。
- 以上全部是静态核对。**0.3.0-alpha.1 没有安装到 profile，没有在真实页面上跑过。**
  要装的话，先把 `dev` 的 junction 换掉，不要两份并存。

## 2026-12-12 · 审查：`dev.12`–`dev.17` 的改动在 0.3.0-alpha.1 上是否成立（**已提交 `37e671e`**）

`ci` 之前那份核对（`b5c33f3`）是在 `dev.11` 的代码上做的。本次把 `dev` 合进来之后，
逐面重核「`dev.12`–`dev.17` 新增或改动的东西有没有用到 0.3.0 上变了的东西」。
对照源：`dsh-v0.3.0-alpha.1` tag（`.debug/ref-harness-030`）与已安装的 0.2.3-alpha.4 `app.asar`。

**先看风险面有多大**：这 6 个提交**没有新增任何宿主选择器**——diff 里出现的 13 个 `data-*`
全是删掉的死代码，唯一新增的属性是插件自己的 `data-dsh-motion-reveal-c`。
新增的平台 API 只有 `createTreeWalker` 和 `StaticRange`，都是标准 Web API，与宿主版本无关。

### 逐面结论

| 面 | 0.3.0-alpha.1 | 怎么核的 |
|---|---|---|
| 插件读取的宿主属性（50 个） | **全部存在**，没有一个是 0.3.0 删掉的 | `.debug/audit-host-attrs.mjs` 扫 9528 个宿主源文件 |
| 插件写入的标记（49 个） | **无一与宿主重名**，前缀也不撞 | `.debug/audit-mark-collisions.mjs`；宿主 0.2.3 用 1247 个 `data-*`、0.3.0 用 1040 个 |
| `window.__ModuleLoader__.load({ id, factory })` | **未变** | 宿主自己的测试夹具插件就是这个形状 |
| `inject` 的两个包 | **都在**，包名未变 | `packages/client/ui-conversation`、`packages/client/ui-chat` |
| `data-step-process-body`（`dev` 新依赖） | **在**，`ChatGroupSeat.tsx:203` | 里面包着 `data-chat-flow`，位置关系没变 |
| `data-ds-dark-theme`（明暗主题） | **在**，仍在 `<body>` 上 | `shell-theme.js` 的 `toggleAttribute` |
| `data-chat-flow` 不唯一 | **不是 0.3.0 新引入的** | 0.2.3 里组内容同样带 `data-chat-flow=""`，两个版本形状一致；顶层列在 DOM 顺序上先出现 |

### 审查中纠正的四处误报（都是我的工具/判断问题，不是适配问题）

- `data-typing` 不是选择器，是配置值 `'typing'`（光标动效的模式名）。
- `data-text` / `data-in` / `data-lexical-editor` 是正则从 `data-textpreview-url`、`data-install-registry`
  这类长名字里截出来的。
- `data-ds-dark-theme`、`data-composer-composing` 一开始报「没找到」——宿主用
  `toggleAttribute('…')` 写，不是 JSX 属性语法，脚本有盲点。
- `data-current-subcall` 在 0.2.3 和 0.3.0 **都不存在**：`chat-rise.ts:33` 的注释写明是上游为
  0.2.3 之前留的兼容判断，两个版本上都是永不匹配的死分支。不是回归。

**结论**：`dev.12`–`dev.17` 的改动不依赖任何 0.3.0 上变了的东西。合并后的 `ci`（`c1a9931`）
源码与 `dev` 完全一致，门禁全绿。

**未验证**：以上都是对着源码核对，0.3.0-alpha.1 尚未安装到 profile，**没有在真实页面上跑过**。
源码核对能排除「选择器失配」，排除不了运行时行为差异。

## 2026-12-12 · 合并 `dev` 进 `ci`：带上 `dev.12`–`dev.17` 的全部改动（**已提交 `c1a9931`**，`0.3.0-ci.1`）

`ci` 之前只有一个提交（`b5c33f3`），且只改了 `engines`、版本号和 devlog——没有任何源码适配。
那份核对是在 `dev.11` 的代码上做的。本次把 `dev` 的 6 个提交合进来，源码全部自动合并、无冲突；
冲突只在 `package.json` / `package-lock.json` / `docs/devlog.md` 三个两边都改过的元数据文件。

- `engines.dsh` 保持兼容范围 `^0.2.3-alpha.4 || ^0.3.0-alpha.1`：`ci` 是适配 0.3.0 的**工作分支**，
  适配好的代码要合回 `dev`，所以它和 `dev` 声明同一个范围。`ci` 之前写成只声明 0.3.0，是理解反了。
- 版本 `0.3.0-ci.1`：`dev` 的 `0.3.0` 基数 + `ci` 标识。lockfile 用 `npm install --package-lock-only` 重新生成。
- devlog 两边的条目都保留，`dev` 的在前。

**待审查**：`dev.12`–`dev.17` 的改动有没有用到 0.3.0-alpha 上变了的东西——见下一条。

## 2026-12-12 · 扫描末尾的遮盖改为追加，不再每次重建整个队列（**已提交 `6dc5d13`**，`0.3.0-dev.17`）

**背景**：多个代码块连续输出时卡顿。真实页面同时有 2–4 个代码块，宿主自己记了 510–637ms 的主线程卡顿。

**机制**（`.debug/run-blocks-gap.mjs`）：每个代码块上色后排空要 1.5 秒，块之间不等就叠加——
不等时写入帧 9ms、上色帧 24–31ms；等上一块排空后写入帧回到 3.3ms。

**改法**：扫描末尾的 `cover` 之前每次都把**整个队列**重建一遍。一帧触发多次扫描，
每次几千次注册——实测每帧 370 次 `Highlight.add`，而帧末 pending 只持有 1 个区间。
改为只给本次新入队的 run 追加区间（`extendPending`），高亮没在持有队列时才全量重建一次
（`state.pendingCovered` 记录它上一次画了多少个 run）。合并也放宽到跨空白。

**实测**：每帧注册 **370 → 19**；第一帧的区间 17 → 1。

**但帧间隔几乎没变**：写入帧 9.4 → 7.6ms，上色帧 24–31 → 22–25ms。
这确认了一件之前只是怀疑的事：**高亮重绘的成本按区间覆盖的元素数计，
和区间个数、注册次数都无关。** 代码块上色后每个 token 一个 span，正在淡入的字必然横跨
几百个元素——这是 `::highlight` 的工作方式，插件侧改不了。

**回归**：未遮盖 0/60、像素无提前实色、逐字阶梯、排空为 0、门禁全绿。

**下一步**：试「代码块上色后直接显示、不再淡入」，在独立分支上，方便回滚。

## 2026-12-12 · 代码块卡顿：真实场景是「流式纯文本→一次性上色」；修索引遍历与上色丢字（**已提交 `ef7be0e`**，`0.3.0-dev.16`）

### 真实页面证据（第一次采到）

页面在 05:54Z 重载时装上了观察器，采到真实页面写代码块的样子：

```json
{"blockNodes":1,"records":1,"removedElements":0,"textRewrites":1,"charsGrown":11,"rewriteWhere":"text:append"}
```

**流式期间代码块是纯文本、只有 1 个文本节点，每批原地追加字符，不移除任何元素。** 宿主装了
`shiki` / `shiki-stream`，上色是流式结束后单独的一步。

**这推翻了之前所有探针的前提。** 之前一直模拟「每 chunk 整块重建、每 token 一个节点」——
那是比真实重得多的假场景。之前几轮「代码块卡顿」的修复，修的是一个不存在的场景
（那些修复本身没错，只是和真实卡顿无关）。

### 按真实流程重量

新探针 `.debug/run-colour-*.mjs`：先把代码块当纯文本流式写完，再一次性换成 3000 个 token span。

| 上色后 30 帧 | 帧间隔中位 |
|---|---|
| 不装插件 | 3.3ms |
| 装插件、淡入进行中 | 16ms，一路涨到 24ms |

插件自己的 JS 只占 1.6ms/帧，其余在浏览器侧。

### 改法（两处，均实测有效）

1. **索引遍历不再逐节点问祖先链。** 上次为工具卡片加的过滤器对每个文本节点做 `closest()`，
   代码块里没有工具卡片，白问 3240 次。改为先问容器：没有卡片就不挂过滤器。
   实测 3240 个节点：**2.60ms → 0.20ms**。
2. **上色不再丢掉正在淡入的字。** 上色时文本一个字符没变，但节点从 1 个变成 3000 个，
   扫描按节点比对，把整块读成「重写」——实测上色那一刻 4447 个淡入中的字和 2653 个排队的字
   变成 4 和 91，其余直接以实色出现。这是「输出比淡入快」在代码块上的形态。
   改为节点数相差超过 `CHAT_REVEAL_RECUT_NODES = 64` 时按**字符**找公共前后缀。
   修后 run 全部保住（进入 2837，保留 2837）。

顺带：淡入区间合并放宽到「同一档、中间只有空白」（`blankBetween`）。队列不收空白，
所以相邻的字永远不相邻，原来的严格条件在代码块里从不合并。

### 没解决的

run 保住之后，正在淡入的 3400 个字从 1 个区间碎成横跨几百个 span 的区间，
**浏览器每帧重画 16–24ms**，且随淡入推进上涨。试过两条路都无效：

- 合并区间：区间数从 1566 降到 7，但每个区间跨的 span 太多，重绘量没降。
- 把淡入规则的作用域从容器标记收窄到颜色键：15.9 vs 16.2ms。**已回退，没进这次提交。**

根因：高亮重绘的成本按区间覆盖的元素数计，而代码块上色后每个 token 一个元素。

### 顺带关掉的一个疑点

`npm run bench` 的比率从 3–4x 掉到 1.0x——不是退化。bench 每个 arm 只跑几十毫秒、没有预热，
同一构建能跑出 1.0x 和 3.9x。改为多轮交错、丢掉首轮、取中位，稳定在 1.8–2.0x。

### 回归

逐字淡入连续阶梯；新字符未遮盖 0/60；像素验证无提前实色；代码块后正文积压 0；门禁全绿。

**未验证**：多个代码块连续输出时的表现（下一步）。

## 2026-12-12 · 代码块卡顿：扫描末尾不再整遍重画；淡入回到逐字；清理死代码（**已提交 `afa153c`**，`0.3.0-dev.15`）

**用户要求**：审查架构、评估开销、优化插件，解决「输出代码块时特别卡」，淡入必须保留。
中途实测出一版回归（不是逐字、输出比淡入快、字符闪烁），已修，一并记在下面。

### 先把测量做对

之前我得出「JS 侧只有 2.4ms，其余在浏览器侧」——那个结论是错的：计时把扫描末尾的同步重绘
和帧回调分开量，漏掉了大半。改为在平台层包住 MutationObserver / ResizeObserver / rAF，再按
「不装插件 / 只装淡入 / 装除淡入外全部」做差（`.debug/run-frame-breakdown.mjs`）：

| 120 行代码块（每 chunk 整块重建） | 帧间隔中位 | 插件回调/帧 |
|---|---|---|
| 不装插件 | 3.30ms | 0 |
| 只装淡入（改前） | 8.30ms | 5.91ms |
| 装除淡入外全部 | 3.30ms | 0.12ms |

成本全在淡入自己的帧回调里。**根因**：每帧跑 1.98 次 paint——扫描末尾同步一次、rAF 又一次，
每次都清空并重建全部高亮、遍历一千多个 run。

### 改法

1. **run 仍然每字符一个**，但带上它所在的文本节点和节点内偏移（扫描时现成的，零成本）。
2. 扫描末尾的同步调用改为 **只遮盖**（`cover`）：直接由队列里的 run 生成 pending 区间，
   不再整遍重画淡入档。淡入档交给随后的帧。
3. `cover` 覆盖**整个队列**，不只是本次新到的——高亮是「一组区间」没有「追加」，
   只写新到的会把队列里其余字符瞬间暴露。
4. `cover` **只在没有帧排队时**才请求帧，否则每来一批就取消重排、帧循环饿死。
5. 一帧最多开始 **2–4 个字**（`CHAT_REVEAL_START_CAP_MIN/MAX`）：同帧取走的字同起点，
   取多了就是一段字一起亮。没取完的留给下一帧。
6. 爆发清空按**时间**算而不是按帧算：`backlog × frameMs / BURST_SECONDS`。
   按「每帧 N 个」在高刷屏上会按比例变慢。
7. 淡入档位 8 → **16**（`CHAT_REVEAL_STEPS`，声明挪到 05-styles.js，消除那里写死的 8 和 7）。
   档位是显示分辨率：8 档时相邻的字落在同一档，看起来是一起亮。

### 中途的回归，以及两条被推翻的路

用户实测 `dev.14` 的第一版报了三个问题，都是我引入的：

- **把 run 合并成「每节点一段」**——正文段落就是一个文本节点，整段成了几个 run，揭示时按预算切开，
  切出来的每一片盖在同一个节点上。这不是逐字，还让区间对不上（闪烁）。已回退。
- **「起点链」**：每个字的起点 = 上一个字的起点 + 固定间隔，想让同帧取走的字错开。
  间隔取一档（45ms）时每秒只能开始 22 个字，2500 字的批次要一分钟；取 4ms 时又有一长串字
  被提前取走、挤在最淡档等自己的起点——正是一起亮。整条设计已拆除。
- 教训：逐字靠的是**一帧取几个**，不是字之间的时间差。帧才是读者看到的单位。

### 实测

| | 改前 | 现在 |
|---|---|---|
| 120 行代码块，只装淡入：帧间隔中位 | 8.30ms | 6.50ms |
| 120 行代码块，全装：插件回调/帧 | 5.77ms | 1.74ms |
| 同步那遍每帧重建的区间 | 193 | 4 |
| 代码块之后的正文积压 | 从未清空 | 0 |
| 代码块单独挂载 | — | 0.8 秒清空 |

逐字淡入（按显示帧采样）：正文是连续阶梯 `151413121111109876543210`，每个字都比后一个靠前一档。
新字符未遮盖 0/60。像素验证：120 字的批次前 7 帧没有任何字以实色出现。
60Hz 节拍下 120 / 300 / 600 cps 的队列都清空。

**门禁**：build / verify / check / smoke 全绿。

### 架构精简（只读审计 + 逐项复核引用计数后才删）

- `30-bus.js` 手写的 `observeSize` 整段 73 行——`src/` 内 0 调用。
- `40-dom.js` 24 个 DOM 键里 13 个无人读（那些功能现在由 vendor 实现）。
- `70-reveal-scan.js` 7 个未用常量，及描述着早已不存在的旧设计的注释。
- 只写不读的 `lastArrivalCount` / `snapshotRevision` / `paintedRevision`。
- `notifyEnvironmentChange`（0 调用）、`IGNORE_ATTR`（只写不读）。

### 审计里两条不是死代码、没有动的

- **真 bug**：`83-send-flight.js:430` 写 `ui.isEntering`，vendor `chat-follow.ts:43` 读的是 `ui.chatSend`，
  字段名对不上，「消息正在进场」的信号从未送达。
- **死分支**：`FOLD_ATTR` 全树无写入点，`startMorph` 的 `capped` 永远 false，其下 5 处折叠分支从不走。

两条都涉及发送/跟随的行为，与卡顿无关，留待单独处理。

### 未验证

- 真实页面「代码块是否整块重建」从未核实——探针用的是最坏情况（每 chunk `replaceChildren`）。
  观察器写好了（`.debug/watch-code-block.js`）但需要页面重载才能装载，未采到数据，不在构建里。
- `npm run bench` 的索引复用比率从 3–4x 掉到 1.0x，原因未查。它量的不是淡入路径。
- 探针帧率是 303Hz，所有「每帧」数字都比真实 60Hz 页面 pessimistic；逐条帧率相关的修复都按时间而不是按帧写了。
## 2026-12-12 · 代码块之后的淡入跟不上：积压改按时间清空（**已提交 `723f6ac`**，`0.2.0-dev.13`）

**用户反馈**：输出完代码块之后，淡入有点跟不上。

**实测**（真实 60Hz 节拍，`.debug/run-after-block.mjs`）

| 代码块 | 挂载时积压 | 代码块之后 | 结果 |
|---|---|---|---|
| 20 行 | 472 | 165 | 640ms 清空 |
| 60 行 | 1346 | **947** | **1.5 秒后还剩 395，从未清空** |
| 120 行 | 2690 | **2172** | **从未清空** |

**根因**：代码块是**整块挂载**的，一次几千字符全部排队等逐字淡入。逐字淡入是按
`MAX_FLUSH_CPS = 400` 放的，2690 字符要五秒多——而代码块之后的文字还在不断加入，
队列永远追不上。

**改法**：队列深度超过 `CHAT_REVEAL_BURST_BACKLOG = 480` 时，改按**时间**清空
（`CHAT_REVEAL_BURST_SECONDS = 0.5`）而不是按速率，上限 `CHAT_REVEAL_BURST_CPS = 5400`
（约每帧 90 字符，仍是画出来而不是一次性出现）。

逐字淡入是为「被逐字写出来的文字」设计的；整块出现的代码块本来就该快速铺开。

**实测（改后）**

| 代码块 | 代码块之后 | 结果 |
|---|---|---|
| 60 行 | 388 | **1072ms 清空** |
| 120 行 | 445 | **1152ms 清空** |

**回归**：逐字淡入正常（120 字符 38 个不同可见计数）。新字符覆盖 2/60 帧漏 1–2 字，
是揭示字符落在相邻 step 边界上的既有边缘（回退到上一提交时为 1/60），不是这次引入。

**门禁**：check/build/smoke/verify 全绿，`client.js` 412,878 字节。

**未提交**：等用户实测。

## 2026-12-12 · 适配范围扩到 0.3.0-alpha.1；ci 分支单独检出（**已提交 `723f6ac`**，`0.2.0-dev.12`）

**背景**：profile 里曾被装进 `dsh-chat-smooth@0.2.0-ci.1`（另一分支 `ci` 的产物），它声明
`engines.dsh: ^0.3.0-alpha.1`，与当时宿主 `0.2.3-alpha.4` 不交，宿主按规则拒载。表现就是
「没有淡入、没有平滑滚动」——插件根本没运行。

**改动**：`engines.dsh` 由 `^0.2.3-alpha.4` 改为 `^0.2.3-alpha.4 || ^0.3.0-alpha.1`，
`package-lock.json` 用 `npm install --package-lock-only` 同步，版本递增到 `0.2.0-dev.12`。

**注意**：这条只放宽了**声明**。`dev` 分支的代码没有做 0.3.0 适配，宿主升到 0.3.0 时这个
版本会被放行加载，但行为未经验证——0.3.0 的适配在 `ci` 分支。

**分支隔离**：`ci` 分支（`b5c33f3`，`0.2.0-ci.1`）已用 `git worktree` 检出到
`E:\Word\新建文件夹\dsh-claude-motion-ci`，与 `dev` 工作区共享同一个 `.git`。当前 profile 的
junction 仍指向 `dev` 工作区，装的是 `0.2.0-dev.12`。

**门禁**：check/build/verify/smoke 全绿，`client.js` 410,702 字节（这条不改代码逻辑）。

**未提交**：等用户实测。

## 2026-12-12 · ci 分支：适配 DSH 0.3.0-alpha.1（**已提交 `b5c33f3`**，核对是在 `dev.11` 的代码上做的）

源：`dsh-v0.3.0-alpha.1` tag（`deepseek-ai/deepseek-harness`），clone 在 `.debug/ref-harness-030`。

### 核对结果（逐面）

| 面 | 结果 |
|---|---|
| 升级指南 `v0.2.3-alpha.4/` 全部 20 条 | 无一条涉及本插件 Surface（agent/session/forge/exec-host/模型目录等） |
| 两个 inject 包名 | 未变；源码目录从 `packages/` 改为 `packages/client/ui-*`，包名不变 |
| `__ModuleLoader__.load({id,factory})` | 协议未变，产物格式已匹配；无体积或结构限制 |
| factory 的 `apply`/`inject` 导出 | cordis 仍按命名导出识别；`slots` 服务仍在 client 上下文 |
| manifest `DshPackageManifest` / `DshClientManifest` | 字段未变：`dsh.bundle.patch` 支持字符串或数组；`dsh.client.inject` 为信息性包名依赖 |
| 版本校验 | `semver.satisfies(v, range, {includePrerelease:true})`；`engines.dsh` 仍是唯一判据 |
| 全部 60+ 个宿主 `data-*` 属性 | 均存在，含 vendor 契约属性（call-id/node-key/turn/group-part/process-activity/expandable/pending-steering/holding/phase）、`data-ds-dark-theme`、`data-state=running` |
| `data-phase` 与 `data-conversation-session` 父子关系 | 保持（ConversationMainPanel → ConversationContent） |
| CSS 令牌 46 个 `--dsh-claude-*` | 插件自包含（10-tokens.js），不依赖宿主主题 |
| 宿主新增 `data-chat-motion` | 行级折叠动效，与插件列级 transform 不同层，不冲突 |
| `data-chat-flow` 语义 | 现在组内元素也带此属性；`querySelector` 取第一个仍是顶层列 |

### 改动

- `engines.dsh`：`^0.2.3-alpha.4` → `^0.3.0-alpha.1`（必须带预发布后缀，否则 `^0.3.0` 拒绝 alpha）
- 版本：`0.2.0-dev.11` → `0.2.0-ci.1`（AGENTS.md 分支标识规则）
- lockfile 同步

**门禁**：check/build/smoke/verify 全绿。

**未实测**：0.3.0-alpha.1 尚未安装到 profile，无法在真实页面验证。

## 2026-12-11 · 服务报告卡顿：文本索引把状态卡片也算进去了（**本次提交**）

**拿到的真实数据**（`DSHDIAG`，宿主只把渲染层未捕获错误写进日志，借此在真实页面取证）：

```json
{"why":"process-seen","processBodies":28,"biggestProcessNodes":36,"streaming":3,
 "followingTail":1,"highlights":"pending:19","queue":19,"live":0,
 "transform":"translate3d(0px, 4.0678px, 0px)","fromBottom":0}
```

**推翻了我上一轮的猜测**：我原以为是「容器节点数太大」而加了 2400 节点预算——但实测
单个服务报告卡片最大只有 **36 个文本节点**，那条预算永远不会触发，是无效改动，已删除。

**真正的原因**：一个会话里有 **28 个** `[data-step-process-body]`（工具调用／服务报告／
思考行），它们都在 `[data-streaming]` 容器内部。宿主每次更新都把其中一个整块重写，而
`readContainerEntries` 会把容器里**所有**文本节点重新索引一遍——包括这些卡片的状态文字，
而它们本来就不该淡入。

**改法**：`createTreeWalker` 加 `acceptNode`，跳过 `DOM.PROCESS_BODY` 子树。

**实测**（90 帧流式，每帧同时重写一个卡片）

| | 平均帧耗时 | 最差帧 |
|---|---|---|
| 改前（28 卡片） | **15.88ms** | 38.60ms |
| 改后（28 卡片） | **5.38ms** | 10.50ms |
| 无卡片（对照） | 5.38ms | — |

**快 2.7–3 倍**，且 15.88ms 正卡在一帧预算（16.7ms）边缘——这就是「服务报告时卡顿」。

**门禁**：check/build/smoke/verify 全绿，`client.js` 415,980 字节。

**问题 2 仍在等数据**：`fade-missing` / `follow-gone` 两个条件还没触发过。诊断只用于取证，已移除，不进入版本库。

**已实测确认**（用户：提交）。

## 2026-12-11 · 取证：服务报告卡顿与任务后动效消失（**已推翻**）

用户报了两个新问题，之前没有提过：

1. **任务执行中，模型返回服务报告时卡顿**
2. **任务结束后输出时，逐字淡入消失、平滑滚动消失、还有输出停顿**

### 已取得的真实页面数据

`[renderer.client]` 的未捕获错误是宿主唯一会写进日志的渲染层通道，用它在真实页面
抛一次快照（`DSHDIAG`），拿到第一个数据点：

```json
{"streaming":3,"flowChildren":3,"followingTail":1,"marked":6,"colored":82,
 "highlights":"pending:33 0:6 1:5 3:2 2:9 4:0 5:0 6:0 7:0",
 "queue":33,"live":22,"transform":"","fromBottom":0,"newestNodes":2,"newestChars":0}
```

**正常场景下淡入与平滑滚动都在工作**：`pending:33` 加五个 step 有内容、`followingTail:1`、
离底 0。所以两个问题都只在特定场景出现。

### 一条改动：超大容器不再淡入

`[data-step-process-body]`（工具调用／服务报告）在 `[data-streaming]` 内部，因此会被扫描。
这类卡片是状态显示，宿主每次更新都整块重写，索引与 diff 都随节点数增长。

```js
const CHAT_REVEAL_MAX_TEXT_NODES = 2400
if (entries.length > CHAT_REVEAL_MAX_TEXT_NODES) { /* 记录快照后跳过 */ }
```

**门槛按文本节点数，不是字符数**：纯文本回答无论多长都是 1 个节点，永不触发；120 行高亮
代码块约 960 节点，仍在淡入（已实测 covered 2320）。平滑滚动完全不受这条影响——它看列高。

**2400 是估计值**——后来实测卡片只有 36 个文本节点，这条预算无效，已删除（见下一条）。

### 诊断改成条件触发

一次性快照已用掉，现在只在四种情况记录，且只记一次：

| 触发 | 对应症状 |
|---|---|
| `fade-missing`：有 streaming、队列非空、无任何 step 高亮 | 淡入消失 |
| `follow-gone`：有 streaming 但 `[data-chat-following-tail]` 被撤 | 平滑滚动消失 |
| `backing-up`：队列 > 300 | 卡顿 |
| `process-seen`：首次出现工具调用容器 | 量卡片的真实节点数 |

**门禁**：check/build/smoke/verify 全绿，`client.js` 416,379 字节。

**结论**：预算无效，已删除。诊断代码随之移除，不进入版本库。

## 2026-12-11 · 1000 字跟不上：帧循环被饿死（**本次提交**）

**根因**：扫描每次都先 `cancelPaintFrame()` 取消已排队的真实帧，再同步重绘，然后重新排队。
扫描在 rAF 之前执行，于是**真实帧永远被取消**——逐帧日志显示每次 paint 都是 `redrawOnly`、
`previousFrameAt` 恒为 0、消费分支从未进入。1000 字在队列里堆到上限也**一个都不揭示**，
直到到达停止。

**改法**：扫描的同步重绘不再取消待执行的真实帧。它只负责给刚入队的字符上色（避免一帧
全强度文字闪烁），不测量、不推进时钟、不消费队列；真实帧仍然拥有它实际等待的间隔。

**实测**（1000 字）

| 到达速率 | 改前 | 改后 |
|---|---|---|
| 6 字符/帧 | 峰值 1000，结束剩 652 | 峰值 710，结束剩 328 |
| 10 字符/帧 | 峰值 1000，结束剩 602 | 峰值 789，**结束剩 0** |
| 20 字符/帧 | 峰值 1000，结束剩 535 | **结束剩 0** |

**未解决**：最初以为「1000 字跟不上」是速率问题，**实际是探针失真**——headless 的 rAF 是
300Hz，探针每 3.3ms 加 6 个字符 = 1800 cps，远超引擎 400 cps 上限，当然追不上。

**按真实 60Hz 节拍重测**（`.debug/run-realistic.mjs`）

| 到达速率 | 峰值队列 | 结束剩余 |
|---|---|---|
| 120 cps（2 字/帧） | **6** | 0 |
| 300 cps（5 字/帧） | **3** | 0 |
| 600 cps（10 字/帧） | 292 | 0 |

120 / 300 cps 队列几乎不积压——引擎跟得上。真正的问题只是帧循环被饿死（已修）。

**门禁**：check/build/smoke/verify 全绿，`client.js` 409,984 字节。

**已实测确认**（用户：提交）。

## 2026-12-11 · 代码块首次出现的卡顿：归因完成，未修（**无代码改动**）

**症状**：刚开始输出代码块时仍卡顿（重渲染的卡顿上一条已修）。

**归因**（.debug/run-scan-callback.mjs，在插件安装前挂钩 MutationObserver）

| 量 | 均值 |
|---|---|
| 整帧 | 30ms |
| 扫描回调（插件自己的 JS） | **4.42ms（10%）** |
| 其余 | 浏览器为 960 个节点做样式与布局 |

插件 JS 只占一成。其余是插件的**写入**让浏览器重做的样式/布局：每 span 两个属性
（960 × 2 = 1920 次写入）加上排队区的高亮注册。

**试过无效的两条，均已回退**

1. 排队区跨节点合并成一个 range。range 数确实从 840 降到 1（覆盖 3380/3380 完整），
   但首次出现仍是 27.4ms——瓶颈不在 range 数。
2. 按「标签+类+内联色」缓存颜色读取。840 次读共 0.74ms，缓存后 7 次读 0.78ms，
   没有收益。

**要再压只能放弃某个功能**：逐 span 标记是为了让每个 token 淡入**自己的**颜色。
若改为只标记容器，整块代码会用一个颜色淡入——960 次写入消失，卡顿应大幅下降，
但代码块的语法配色在淡入期间会变成单色。这是取舍，需要用户决定。

## 2026-12-11 · 代码块卡顿：颜色发布逐 span 读写交替（**本次提交**）

## 2026-12-11 · 代码块卡顿：颜色发布逐 span 读写交替（**本次提交**）

**症状**：输出到带语法高亮的代码块时卡顿。

**归因**（`.debug/run-scan-cost.mjs`，同一操作带/不带插件各测一次）

| 块 | 不带插件 | 带插件 | 插件增加 |
|---|---|---|---|
| 120 行带高亮（960 节点） | 3.3ms | 28.6ms | 平均 12.3ms，最差 25.3ms |
| 120 行纯文本（1 节点） | 3.3ms | 3.4ms | 0.1ms |

同样 3860 字符差 5.7 倍——取决于**节点数**，不是字符数。索引重建只占 0.69ms，不是瓶颈。
CPU profiler：19.9% 在 `createRunColorPublisher`。

**根因**：publisher 逐元素调用，每轮「标记 → `getComputedStyle` → 写」——**读跟在写后面，
每次读都强制一次样式重算**。840 个 span 就是 840 次重算。

**改法**

1. `createRunColorPublisher` 改为**批处理**：先收集本批要定的元素，再**一次读完所有颜色**，
   最后才写。三遍，不交替。
2. 颜色不再逐元素写内联样式，改为**每种颜色一条生成规则 + 一个 data 属性**命名它。
   840 个 span 只有 5 种颜色，于是 5 条规则、0 个内联样式。

**实测**（840 span / 5 色）

| 写法 | 耗时 |
|---|---|
| 交替读写（改前） | 5.27ms |
| 读完再写（改后） | **1.38ms** |

插件在 120 行高亮块上的开销：平均 12.3 → **6.5ms**，最差 25.3 → **9.4ms**（已在一帧内）。

**颜色正确性**（`.debug/run-colour-fidelity.mjs`）：140/140 span 的
`--dsh-motion-reveal-color` 等于元素自己的计算色，5 条生成规则，0 个内联样式。

**过程中的一次误判**：先改了「主题只读一次」的缓存，属性读取总共才 0.10ms，等于没改，撤了。

**门禁**：`check/build/smoke/verify` 全绿，`client.js` 401,157 字节。跳动 0 次，
代码块实色 0%，排队覆盖正确。

**已实测确认**（用户：提交；余留「刚开始输出代码块时」仍有卡顿，另查）。

## 2026-12-11 · 代码块「偶发」比淡入快：队列上限挤掉了整块（**本次提交**）

**症状**：带代码块时偶发输出比淡入快——整块直接实色出现。

**根因**：批次的可用容量是 `ACTIVE_LIMIT(2048) − live − pending`。块到达时队列已被
长段落填满，就只剩一点容量，超出部分**直接实色**。这就是「偶发」——取决于块到达那一刻
队列有多深。实测（`.debug/run-block-solid.mjs`）：

| 块到达时队列 | 块字符 | 直接实色 | 占比 |
|---|---|---|---|
| 0 | 1100 | 0 | 0% |
| 1693 | 1100 | 595 | **54%** |
| 2048 | 1100 | 1100 | **100%** |
| 2044 | 2500 | 2498 | 99.9% |

**改法**：`CHAT_REVEAL_ACTIVE_LIMIT` 2048 → 12000。

**为什么放开是安全的**：排队字符已合并成每个文本节点一段 range，**每帧的工作量不随队列
深度增长**。实测 500 / 2048 / 5000 / 10000 深，帧成本恒为 3.3ms（一帧 16.7ms）。

**改后实测**：四组全部 0–3 个字符实色（0%）。

**回归调整**：`a huge batch is still bounded in time` 原先靠 2048 截断才在 6000ms 内
落定；上限提高后 4000 字符全排队要 7081ms。断言改为 20000 字符、30000ms 上限，测的是
「超出上限的尾部被截断」这件事本身。

**代价**：60 行代码块（1660 字符）在深队列下揭示耗时 3463 → 3890ms——因为不再有字符
走实色捷径，全部老实排队。这是预期内的。

**门禁**：`check/build/smoke/verify` 全绿，`client.js` 398,195 字节。跳动 0 次。

**已实测确认**（用户：提交）。

## 2026-12-11 · 增长与偏移不同帧：已写定字符下跳一帧（**本次提交**）

**症状**：已写定字符在滚动途中上下跳动。

**改法**（`vendor/.../stream-slide.ts` 的 `applyGrowth`）：滑行途中注入增长时
**当场 `writeOffset`**。

**为什么**：宿主的 pin 先把 `scrollTop` 移了 `grew`，而偏移要等下一帧的弹簧才写。
中间这一帧画面少了一段偏移，**已写定的字整批下移一个增长量**，下一帧弹簧才开始还。
实测（`.debug/run-settled-top.mjs`，量真实 `getBoundingClientRect().top`）：

| | 回跳次数 | 最大回跳 |
|---|---|---|
| 改前 | 10 | **4.76px** |
| 改后 | 2 | 0.74px |

**过程里排除的**：

- 弹簧过冲：落定阶段 0 次反向，单调（`.debug/run-settle-overshoot.mjs`）。
- pin 取整：40 帧全部 `asked == given`，`scrollHeight` 是整数，取整零损失
  （`.debug/run-pin-rounding.mjs`）。**此前「取整导致回跳」的判断是错的。**
- 像素对齐：回跳 5–7 次降到 2 次，但幅度 0.83 → 1.00px，只是把小数抖动换成整像素
  抖动，已回退。

**剩余 0.74px**：安静帧里 `scrollTop` 仍在变（无增长、无 pin），是 transform 撑大
`scrollHeight`（小数）后浏览器重新钳位到整数所致。画面严格等于 `scrollTop − lag`
（残差每帧 0.00），所以这 0.74px 是钳位取整与小数偏移之差。

**门禁**：`check/build/smoke/verify` 全绿，`client.js` 397,397 字节。
跳动 0 次、反向抵消 0px、收缩一帧内、读者滚轮视觉恒等、落定单调。

**已实测确认**（用户：提交）。

## 2026-12-11 · 闪烁：排队区每帧逐字重建高亮（**本次提交**）

**症状**：输出时已揭示的字符闪烁、跳动。

**根因**（`.debug/run-highlight-writes.mjs` 实测，540 字符 / 90 帧流式）：

| | 改前 | 改后 |
|---|---|---|
| 每帧 `Highlight.clear` | 5.17 | 4.44 |
| 每帧 `Highlight.add` | **197.20** | **4.46** |

**两处重写**：

1. **排队区逐字建 range**。已揭示的步骤有相邻合并（`drawn[step]`），排队那段**没有**，
   一千个等待字符就是一千个 range，每帧整批重建。每次注册都是一次重绘，读者看到的
   就是已写好的字在闪。改后排队区相邻字符合并成一段。
   合并条件必须含 `lastNode === firstEntry.node`：结束偏移是按结束节点计的，跨节点
   合并会把 end 写进错误的节点坐标，高亮就盖不住该隐藏的字。
2. **「没变就跳过」比的是容器版本号**。`textChanged = paintedRevision !== snapshotRevision`，
   宿主每追加一次文本版本号就动，于是**所有步骤**——包括早已落定的——每帧全部重写。
   改为逐段比对节点与偏移；落定的步骤不关心容器变没变。

**覆盖正确性**（`.debug/run-pending-coverage.mjs`）：10/40/120 字符下，排队高亮 + 已揭示
高亮覆盖的字符数与总字符一致，合并没有漏字。

**另修**：落点处 `writeScroll` 被更高优先级拒写（返回 `false`）时，原代码仍摘掉
`transform`，偏移没还上 → 整列上移 lag → 宿主下一帧 pin 推回 = 一次 5.79px 回弹。
改为被拒时保留 `transform`、下一帧重试（最多 30 帧）。跳动探针 2 次 5.79px → **0 次**。

**门禁**：`check/build/smoke/verify` 全绿，`client.js` 397,369 字节，bench 9.3x。

**已实测确认**（用户：仍有轻微闪烁，但方向正确）。

**已量清但未修**：已写定字符的真实屏幕坐标在滚动途中回跳 0.5–0.9px（90 帧 5–7 次）。
画面位置严格等于 `scrollTop − lag`（残差每帧 0.00），而 `scrollTop` 是整数、`lag` 是小数，`r
两者小数位不同就无法精确抵消。把偏移对齐到设备像素试过：回跳 5–7 次降到 2 次，但幅度从`r
0.83px 升到 1.00px —— 整数对齐只是把小数抖动换成整像素抖动，已回退。

## 2026-12-11 · 提交：揭示改为队首消费队列

**本次提交只含队列模型**：70-reveal-scan.js 的字符入队、71-reveal.js 的每帧
队首消费、回归脚本改成队列语义。淡入随之变成严格按文档顺序推进。

**滚动跟随的三次尝试全部回退**（见下三条，均标「已回退」）：transform 追前沿、
scrollTop 追整段未揭示高度、按上游 `floor − min(lag, runway)` 驱动。第三次在你实测里
跟随恢复但出现底部越界，而探针页复现不出来——探针的滚动容器与等待行跟真实页面不同构。
按 AGENTS.md「不盲猜」，先回到可用状态，滚动留作单独议题。

**验证**：`check/build/smoke/verify` 全绿，`client.js` 394,169 字节，版本 0.2.0-dev.4。

## 2026-12-11 · 修「不会自动跟随」（**已回退**）

**症状**：上一个改动之后视口不再自动跟随。

**根因**：驱动用的门禁是 `slideWanted`，而它要求
`flow.closest('[data-chat-following-tail]')` 非空 —— 也就是**宿主自己的「我在贴底」标记**。
可我们刚刚把视口停在离底一个跑道的位置，宿主的 follow 据此判定读者已离开，撤掉该标记，
门禁随即关闭，驱动停止，从此再也不启动。**自己把自己锁死了。**

**改法**：新增 `driveWanted()` —— 与 `slideWanted` 相同，但**去掉宿主标记那一项**，
因为驱动视口这件事本身就是 follow。其余真正该否决的条件（减少动效、自己消息入场、
不在流式、读者接管、折叠动画中）全部保留。`onResize` 里也不再先查 `slideWanted`。

**实测**（`.debug/run-follow-check.mjs`）

| 阶段 | 离列底 |
|---|---|
| 写作中（front 还在 478px 处移动） | **96px**（正好一个跑道） |
| 写完之后（front = all，共 277 帧） | **0px** |

`check/build/smoke/verify` 全绿，`client.js` 394,168 字节。

**未验证**：真实 DSH 页面。跑道 96px 按两行估。
**未提交**：按用户要求。

## 2026-12-11 · 按上游公式重做滚动跟随（**已回退**）

**参考**：`dsh-smooth-stream` 的 `teleprompterGlide.ts`。它的公式是

```js
scrollTop = floor − min(requestedLag, reserve)
```

`floor` 是内容底，`requestedLag` 是未揭示的像素，`reserve` 是**预留跑道**
（约两行）。关键在 `min(...)`：视口最多落后一个跑道，永远不会被要求退到整块
未写内容之上——那正是我前两次尝试"追整段未揭示高度"失败的原因（要么视口冲进
透明区，要么积压一大段再追赶跳跃）。

**之前两次失败的具体原因**

1. 用 transform 抵消宿主 pin，偏移量追到 735px 上限再衰减 → 视口要么跑在前面，要么追赶。
2. 驱动循环由宿主 pin 触发起步，一次 pin 只起步一次；被中止后再无人拉起，实测视口
   落后前沿 808px、每帧只回 2–3px。

**这次的实现**（`vendor/.../stream-slide.ts` 重写滑动核心）

- 删掉 transform 补偿，改为每帧写真实 `scrollTop`（`writeScroll(..., 'follow')`）。
- 目标 = `内容底 − min(未揭示, RUNWAY_MAX_PX=96)`，再夹在 `[0, max]`。
- 驱动循环**自持续**：`requestFrame` 链每帧推进，不依赖宿主 pin；读者接管
  （`readerAway`）或门禁关闭时立刻停止并交还。
- `src/71-reveal.js` 每帧发布 `__DSH_REVEAL_TRAIL__.frontPx`（第一个未揭示字符所在
  元素的位置，换算到列坐标），只在有队列时读一次 rect。

**验证**

- 视口逐帧向「内容底 − 跑道」收敛：离列底 399 → 282px，每帧约 7px（接近弹簧
  2200px/s 上限），单调、无回弹。
- `check/build/smoke/verify` 全绿，`client.js` 393,993 字节，bench 8.1x。

**未验证**：真实 DSH 页面。跑道 96px 是按两行估的，实际行高不同需要调。
前两次尝试都是我在探针里"看起来对"就交出去，这次同样只有探针证据，需要实测。

**未提交**：按用户要求。

## 2026-12-11 · 表格/代码块混合输出时视口跑在揭示前面（**已回退**）

**症状**：带 markdown 表或代码块的混合输出，视口飞速滚到底，淡入完全跟不上——
读者看到的是还没变实的一段透明区。

**根因**：宿主把内容整块写进 DOM 并 pin 到底**是跟着内容高度走的**，而本插件的淡入
是跟着队列走的。表格一次插入几百像素 → `scrollHeight` 立刻变大 → 宿主 pin 到底 →
视口跳过一段还没揭示的字符。滚动和揭示是两个时钟。

**改法**（让视口跟着揭示前沿）

1. `src/71-reveal.js` 每帧发布未揭示高度：`globalThis.__DSH_REVEAL_TRAIL__ = { pixels }`，
   用 `Range` 量「最后一个已揭示字符的底」到「列底」的距离。只在有排队或淡入时量。
2. `vendor/.../stream-slide.ts` 的弹簧**目标从 0 改为该值**：视口被挡在已写出的文字处，
   队列排空时目标回到 0，视口才落到末尾。新增 `TRAIL_MAX_PX = 1600` 作为上限
   （`LAG_MAX_PX = 240` 是给增长补偿的，管不了整块表格）。
3. 起点取 `max(增长, 未揭示高度)`，表格到达时一帧就把视口拉回正确位置。

**实测**（`.debug/run-trail-follow.mjs`，真实产物 + headless Chromium）

| 表格 | 未揭示高度 trail | 视口挡回 offset |
|---|---|---|
| 6 行 | 252px | 251px |
| 20 行 | 735 → 710px（队列在排空） | **704px**（改前被 240 上限卡在 245px） |

offset 逐帧跟随 trail 下降，说明视口是跟着揭示走、不是跟着布局走。

**已知副作用（实测）**：`run-jitter.mjs` 出现 1 次 1.44px 的回弹（增长停止那一帧），
阈值 1px。反向抵消仍是 0，静止回 0。

**门禁**：`check/build/smoke/verify` 全绿，`client.js` 397,734 字节。

**未提交**：按用户要求，修复后先不提交。

## 2026-12-11 · 改用 dsh-smooth-stream 的自适应揭示队列（**本次提交**）

**参考**：`Laplace-bit/dsh-smooth-stream`（`.debug/ref-smooth-stream`，已 clone）。

**它和我此前的做法根本不同**：它不是给每个字符排一个开始时刻，而是把到达的字符
放进**队列**，每帧用分数积分算出这一帧该从**队首**取几个：

```js
const speedCps = min(max, 90 + backlog^1.25 * 0.85)
const earned = debt + speedCps * dt/1000
const revealChars = min(backlog, floor(earned))
debt = earned - revealChars          // 小数余量跨帧累积
```

队首消费天然保证：顺序单调、逐字、自适应、不会因多批同帧到达而错乱。

**我原来的模型为什么必然坏**：`bornAt = now + rank * spacing`，`now` 是当前帧时钟。
一个突发是同一帧内的多次扫描，每次读到同一个 `now`，各批就并行淡入——实测后到的
字符比它前面的**早 317–651ms** 开始淡入（`.debug/front-monotonic.mjs`）。任何作用在
`bornAt` 上的规则都救不回来，因为错乱发生在生成 `bornAt` 的那一刻。

**改法**

- `src/70-reveal-scan.js`：新字符进 `state.pendingRuns`（文档顺序），不再算 `bornAt`。
  会话切换清空队列、容器消失时一并过滤、重写位移同样作用到队列、`ACTIVE_LIMIT`
  把队列算进容量。
- `src/71-reveal.js`：`paint` 每帧按上述公式从队首取 `revealChars` 个，标记
  `bornAt = clock` 移入 `liveRuns`；`queueDebt` 存小数余量。队列未空时继续调度帧。
- 队列里的字符画成 `--pending`（透明），所以是「逐字出现」而不是「整片灰」。

**验证**

- 前沿逆序：6/12 分块 × 0/1 帧间隔，四种组合 **0 次逆序**（改前 5–11 次、317–651ms）。
- 真实浏览器逐帧可见字符数：120 字符段落 `0→2→3→5→6→7→9→10→11→13→14→15`；
  400 字符 `0→1→3→5→7→9→11→13→15→17→19→21→23`（`run-per-char.mjs`）。
- 代码块落定：51/207/539/1099 字符 → 659/1069/1550/2354ms。
- 慢帧下淡入不再挂住：每帧 0/50/120ms 负载，60 字符落定 724/858/844ms
  （改用队列前是 1486/2216ms）。
- 回归改写为队列语义：`a batch is queued in document order`、`a batch is drained over
  frames, not lit at once`、`a later batch queues behind the earlier one`、
  `a huge batch is still bounded in time`（6000ms 上限）+ 三条时钟规则。
- `check/build/smoke/verify` 全绿，`client.js` 394,169 字节，bench 7.1x。

**未提交**：按用户要求，修复后先不提交。

## 2026-12-11 · 淡入不是逐字：前沿倒错（**未提交，等实测**）

**症状**（用户截图）：整段文字呈散落的灰块，实字与半透明字交错，不是一条推进的线。

**根因（实测）**：`bornAt` 原本写成 `now + rank * spacing`，而 `now` 是**当前帧的时钟**。
一个突发是同一帧里的多次扫描，每次读到的 `now` 相同，于是每批都从同一刻起排，
**各批并行淡入**。实测（`.debug/front-monotonic.mjs`）后到的字符比它前面的字符
**早 317–651ms** 开始淡入，逆序 5–11 处。

**改法**（`src/70-reveal-scan.js`）

1. 批次起点改为接续上一批的队尾：`start = max(now, state.nextBornAt)`，
   写完再更新 `nextBornAt = at`。前沿因此全局单调，永远按文档顺序推进。
2. 起点不退，只压缩间隔：队列深时按 `LATENCY_SOFT_MS / latency` 逐步收紧，
   而不是把后到的批次排到更早的位置。
3. 单批预算 `BATCH_SPREAD_MAX_MS = 1600` 作用在**间隔下限**上：小批次保住
   「一帧一字符」，大批次（2048 字符）不至于走 122 秒。

**验证**

- 前沿逆序：6/12 个分块、0 或 1 帧间隔，四种组合全部 **0 次逆序、0ms 提前**
  （改前 5–11 次、317–651ms）。
- 每帧开始淡入的字符：典型流式 2 个。
- 2048 字符整块：3412ms（改前一版是 122575ms，即 2 分钟）。
- 代码块落定：51/207/539/1099 字符都约 1950ms。
- `check/build/smoke/verify` 全绿，`client.js` 391,378 字节。

**已知未解决**

- 真实浏览器探针里 40 字符段落仍出现「一帧里 7 个字符同时可见」（`.debug/run-per-char.mjs`）。
  顺序是对的，说明不是排序问题，而是**两帧之间只画了一次**——`paint` 的调度或
  `paintedStepRuns` 跳过让多个字符跨过同一个绘制点。下一步查这一处。
- 顺带修掉的上一轮遗留：淡入时钟在慢帧（≥48ms）时按实际帧长推进，工具调用期间
  文字不再半透明挂住（见下一条）。

**未提交**：按用户要求，排查修复后先不提交。

## 2026-12-11 · 工具调用期间文字卡在半透明（淡入时钟钳位）——**未提交，等实测**

**症状**：模型做工具调用等一系列步骤时，回复文字淡入到一半就停住，迟迟不变实
（用户截图：整行半透明地挂着）。

**排查**

先排除本插件自身开销：在真实浏览器里包裹 rAF / ResizeObserver / MutationObserver
回调并计时（`.debug/run-perf-callbacks.mjs`）——

| 转录长度 | scan | paint | resize |
|---|---|---|---|
| 0 | 0.10ms | 0.00ms | 0.10ms |
| 20000 | 0.10ms | 0.00ms | 0.00ms |
| 80000 | 0.10ms | 0.00ms | 0.00ms |

长任务 0 个，强制布局 0ms。**本插件不是卡顿来源**；宿主日志里自己的
`host.health stall` 有 419–670ms。

**但本插件会放大它**。淡入时钟每帧最多推进 32ms：

```js
state.clock += Math.min(gap, CHAT_REVEAL_MAX_FRAME_STEP_MS)
```

60Hz 下 32ms 是两帧，360ms 的淡入就是 360ms。工具调用期间帧间隔 50ms+，同样的
钳位让 360ms 的淡入需要 12 帧——文字半透明地挂两秒多。实测（`.debug/run-fade-under-load.mjs`）：

| 每帧负载 | 60 字符落定（改前） | 改后 |
|---|---|---|
| 0ms | 1486ms | 1368ms |
| 50ms | **2216ms** | **1410ms** |
| 120ms | — | 1567ms |

**改法**（`src/71-reveal.js` + `src/70-reveal-scan.js`）

新增 `CHAT_REVEAL_SLOW_FRAME_MS = 48`：帧间隔 ≥48ms 视为「页面就是慢」，时钟按帧的
实际长度推进；<48ms 视为单次卡顿，仍按 32ms 钳位、在后续帧里摊还；≥1000ms 是隐藏
页面，不推进。

**验证**

- 三条回归：单次卡顿（40ms）→ 推进 32ms；慢帧（120ms）→ 推进 120ms；隐藏页面（4000ms）
  → 推进 0。
- 60 字符落定时间在 0/50/120ms 负载下收敛到 1368 / 1410 / 1567ms（改前 1486 / 2216）。
- 每帧开始淡入的字符仍 ≤2（`.debug/frames-per-batch.mjs`）。
- `check/build/smoke/verify` 全绿，`client.js` 390,458 字节。

**未验证 / 未提交**：真实 DSH 页面。按用户要求，排查修复后先不提交。

## 2026-12-11 · 滚动跳动第二次修复（**未完全修复**，用户实测仍有）

**用户实测结论**：本次改动**没有完全解决**「滚动时字符轻微跳动」。肉眼仍能看到，
录屏看不出来 —— 说明是亚像素或单帧级现象，不是录屏能捕捉的幅度。同时截到
**两句话同时淡入**（截图：一整行里前后两句一起在淡），说明淡入的起点分配也有问题。

**本条状态**：已按要求提交，作为"进行中"的一条；真实成因未定位。

**已在本次改动里做掉的（实测有效，但不彻底）**

1. 偏移增量改用列自身 border box（`applyHostMove(moved)` → `applyGrowth(grew)`），
   修掉了 lag 复利：原实测 lag 22 → 67 → 90 → 158，视觉位置 60 帧内 12 次回弹。
2. `LAG_MAX_PX = 240` 上限。
3. 去掉整像素量化：量化让 lag 在 0 与 1 之间反复切换，`transform` 被反复增删。

**改后的实测数字**

- 位移连续：176.00 → 172.46 → 170.87 → 169.21 …（量化时是整数跳变）
- 8px/帧增长期间 0 次可见回弹（阈值 1px）；**增长停止的瞬间 2 次，最大 4.94px**
- 反向抵消 `|列 + 行| = 0`；收缩最大单帧回落 0px；读者接管前后画面恒等 446 → 446
- `check/build/smoke/verify` 全绿，`client.js` 388,251 字节

**已知但未解决**

- 增长停止瞬间的 4.94px 回弹（落地时把 lag 还给 scrollTop，与宿主下一次 pin 的时序）。
- 「两句话同时淡入」：`bornAt` 的起点分配把本应先后出现的两批排到了同一时刻，
  或是 `paint` 的跳过逻辑把本该重写的档当成未变。
- 肉眼可见但录屏不可见，怀疑是亚像素栅格化差异（`translate3d` 的合成层采样）。

**下一步排查方向**（修复后先不提交，等实测）

- 用 CDP 的 `Page.startScreencast` 逐帧抓真实页面，而不是在探针页里模拟宿主。
- 查 `bornAt` 分配与 `paintedStepRuns` 跳过条件是否让两批字符落到同一档。

## 2026-12-11 · 输出滚动时已输出字符跳动（复利 bug）

**症状**：输出过程中自动滚动时，已经显示出来的字符在上下小幅跳动。

**根因（实测）**：滑动偏移 `lag` 的增量取自 `scrollTop` 的变化（`moved`），
而 `scrollTop` 已经被我们的 transform 污染了。

一条 transform 会把滚动容器的溢出区撑大正好等于它自己的偏移量。宿主贴底时读的
`scrollHeight` 因此包含当前 lag，它写下的位置 = 真实位置 + lag。于是

```
moved = 真实增长 + (lag 变化)
lag  += moved          ← 把 lag 自己又加了回去
```

每帧复利。实测序列（`.debug/run-jitter.mjs`，24px/帧增长）：

| 帧 | scrollTop | lag | 视觉位置 |
|---|---|---|---|
| 1 | 320 | 24 | 296 |
| 2 | 366 | 22 | 344 |
| 3 | 390 | **67** | **323** |
| 4 | 459 | **90** | 369 |
| 5 | 506 | **158** | **348** |

lag 从 22 涨到 158（不是衰减），视觉位置每两帧回落约 21px，60 帧里 12 次回弹。

**改法**（`vendor/src/features/chat-follow/stream-slide.ts`）

1. 偏移增量改用**列自身的 border box 变化**（`ResizeObserverEntry.borderBoxSize`）：
   布局尺寸不受 transform 影响，读到多少就是真实增长。
   `applyHostMove(moved)` → `applyGrowth(grew)`。
2. 新增 `LAG_MAX_PX = 240`。增长快于弹簧偿还时（实测 24px/帧 vs 弹簧 8px/帧），
   偏移会一路涨到 1200 的 lead 上限、等于内容永远落后大半屏。超过 240px 就落地重开。
3. **去掉整像素量化**。上一版把位移四舍五入到整设备像素，本意是避免字形每帧重新
   抗锯齿；实测代价是：流式输出时偏移长期停在 0.5px 附近，量化后反复在 0 和 1 之间
   切换，`transform` 被反复添加和移除，内容 1px 上下跳 —— 这就是"往上轻微跳动"。
   `translate3d` 已经把列放到合成层，亚像素位移由 GPU 采样、不重新栅格化字形，
   所以不需要量化。实测位移变为连续小数：176.00 → 172.46 → 170.87 → 169.21 …
   （量化时是 176 → 172 → 171 → 169 的整数跳变）。

**验证**

- `.debug/run-step-check.mjs`：位移连续，每帧变化 1.59–5.98px，无停滞帧。
- `.debug/run-jitter.mjs`：8px/帧（约 480px/s）增长期间 **0 次可见回弹**（阈值 1px）；
  增长停止的瞬间有 2 次，最大 4.94px。
- 反向抵消：`|列偏移 + 运行行偏移| = 0`（`.debug/run-counter-slide.mjs`）。
- 收缩：最大单帧回落 **0px**，静止回 0（`.debug/run-shrink-slide.mjs`）。
- 读者接管：滚轮前后画面恒等，`visual 446 → 446`，偏移 233 还给滚动位置后归零。
- `check/build/smoke/verify` 全绿，`client.js` 388,251 字节。

**过程中修掉的探针错误**（都不是产品代码问题）

- `translate3d(0px, Npx, 0px)` 的正则写成 `\(3d\)`，一直读到 lag=0。
- 同一正则要求结尾有 `)`，三参数形式匹配不上，`run-reader-scroll` 读不到滑行。
- 在模板字符串里写反引号，把探针自己的字符串截断。
- 取样在 ResizeObserver 之前，读到的永远是上一帧。

**未验证**：真实 DSH 页面，需要刷新。

## 2026-12-11 · 占位符整片半透明 + 淡入中途全部显现（两个真 bug）

**症状**（用户截图）：一整段字符同一时刻以半透明出现，淡入进行一点之后所有字符完全显现。

### 一、整片半透明：等待中的字符被画成了"最淡档"

`paint` 里 `const step = age <= 0 ? 0 : ...` —— 还没轮到的字符（`age <= 0`）被画进
**step 0**。宿主是把整批一次排好版的，所以整段同时以 25% 不透明度出现，然后逐个变实。
观感就是"一下子全是占位符"。

**改法**：新增一个专用档 `dsh-motion-reveal-pending`，规则是 `color: transparent`，
等待中的字符**完全不可见**，位置已由宿主预留。这才是逐字出现。

- `src/00-scope.js`：`REVEAL_PENDING_HIGHLIGHT`
- `src/05-styles.js`：先输出 pending 规则
- `src/71-reveal.js`：`showPending`、`pendingSlot`、`keepLast` 一并搬移；
  档位索引 `Math.min(CHAT_REVEAL_STEPS - 1, ...)` 防止越界

**实测**（真实产物 + headless Chromium，`.debug/run-per-char.mjs`）：

| 段落 | 第 1 帧等待中 | 可见字符逐帧 |
|---|---|---|
| 40 字符 | 40 | 0 → 6 → 7 → 12 → 13 → 14 → 15 → 16 → 17 |
| 120 字符 | 120 | 0 → 2 → 3 → 5 → 6 → 7 → 8 → 10 → 11 → 13 → 14 → 16 → 17 |
| 400 字符 | 400 | 0 → 2 → 4 → 6 → 8 → 10 → 12 → 14 → 16 → 18 → 20 → 22 → 24 |

40 帧内可见计数有 24–39 个不同值，即真的逐字，不是整批。

### 二、淡入中途全部显现：回答结束时作用域失效

高亮规则原本是

```css
body[data-dsh-motion-smooth] [data-streaming] [data-dsh-motion-reveal-run]
```

宿主在回答**结束时立刻移除 `data-streaming`**，而那段文字的淡入还在进行中。
8 条 step 规则同一帧全部不再匹配 → 整段跳回满色。这是"淡入进行一点之后所有字符
完全显现"的根因，也是每次回答结尾都会闪一下的原因。

**改法**：作用域去掉 `[data-streaming]`，只留 `body[data-dsh-motion-smooth]
[data-dsh-motion-reveal-run]`。那个标记本来就只打在本插件正在绘制的元素上。

**实测**：标记移除前后，仍在淡入的字符数 `2 → 2`（60 字符）、`4 → 6`（200 字符），
主体元素仍带标记，淡入继续绘制。

### 三、速度改回原值

按用户要求把上一轮调慢的参数改回：`BASE_CPS` 60 → **90**、`MAX_CPS` 180 → **600**。
同时**撤掉全局队列**（`nextBornAt`）——它让后来到达的字符排在已排队字符之后，是"整段
变暗"的另一半原因。恢复为每批按自身长度摊开、`BATCH_SPREAD_MAX_MS = 1600`。

**门禁**：`check/build/smoke/verify` 全绿，`client.js` 388,362 字节，bench 7.9x。

**未验证**：真实 DSH 页面，需要刷新。淡入时长仍是 360ms（未改回 240ms）。

## 2026-12-11 · 代码块仍然过快 + 自动滚动时已输出字符仍闪

### 一、输出过快：之前的速度只对"单批次"生效，流式根本不受控

**根因**：上一版按批次摊开——`spread = min(batchMs, 1600)`，而每个批次自己排自己的。
一个批次的摊开在一两次到达之间就走完了，所以下一批照样按提供方的速度出现；
代码块是很多次小重写，每次都很短，于是整块快。

**改法**（`src/70-reveal-scan.js`）：改成**全局队列**——每个字符排在已排队的字符后面
（`state.nextBornAt`），速率仍由积压决定（`60 + waiting^1.25 * 0.85`，上限 180 cps）。
两道上限分开：

| 常量 | 值 | 管什么 |
|---|---|---|
| `CHAT_REVEAL_QUEUE_MAX_MS` | 1200 | 跨批次：答案最多落后模型 1.2s |
| `CHAT_REVEAL_BATCH_MAX_MS` | 2400 | 单批次自身：再大也按自己的字符数走完，每个字符仍有独立时刻 |

队列排空时 `state.nextBornAt` 归零（`71-reveal.js` 清高亮处）。

**实测**（`.debug/batch-spread.mjs`，每个字符都有独立起点）：

| 批次 | 摊开 | 含淡入 |
|---|---|---|
| 60 字符 | 328ms | 688ms |
| 300 字符 | 1661ms | 2021ms |
| 600 字符 | 2396ms | 2756ms |
| 1200 字符 | 2398ms | 2758ms |

真实代码块落定（`.debug/run-code-block-pace.mjs`）：2 行 838ms、8 行 1333ms、
20 行 2756ms、40 行 2760ms。

### 二、闪烁：又找到两处，改了一处半

1. **整像素不够，要整设备像素**。上一版把位移量化到整 CSS 像素；在 125% 缩放下
   1 CSS 像素 = 1.25 设备像素，字形仍在亚像素上每帧重新抗锯齿。改为
   `Math.round(lag * devicePixelRatio) / devicePixelRatio`。

2. **`translate3d` + 整设备像素位移**：位移只走合成器，不重绘文字层。

3. **滚动范围会被 transform 撑大（未解决）**。实测：`scrollHeight - clientHeight`
   在有 `transform: translate3d(0, 200px, 0)` 时是 472，去掉后是 272——正好多 200px，
   等于 lag。弹簧衰减时这个范围每帧缩小，贴底的读者会被浏览器夹 `scrollTop`。
   试过三种挡法，**都没用**（实测数值不变）：`margin-bottom: -lag`、`contain: paint`、
   `overflow-anchor: none`。这是 transform 补偿的固有代价——除非改成由本插件自己
   每帧写 `scrollTop`（上游 dsh-smooth-stream 接管滚动时就是这么做的），那要同时处理
   宿主自己的 follow 写入，属于架构改动，单独做。

4. 高亮写入跳过（上一轮加的）保留：静止文本时从每帧 8 次降到 <1 次。

**门禁**：`check/build/smoke/verify` 全绿，`client.js` 386,232 字节，bench 9.0x。

**未验证**：真实 DSH 页面，需要刷新。

## 2026-12-11 · 滚动时的字符闪烁

**先读代码定位到的四处**

1. `follow-guard.ts:42` —— reader-hold 属性一出现就调 `slide.stop()`；
   `stop()` = `landSlide()` 直接 `removeProperty('transform')`。
   读到的实测：滚轮前 `top=672, transform="translate3d(0px, 353px, 0px)"`，
   滚轮后 `top=319, transform=""` —— 累積 353px 的偏移在一帧里被丢掉。

2. `writeOffset` 写的是小数（`translateY(13.65px)`）：文字每帧按不同的小数位置
   重新栅格化，字形抗锯齿每帧都不一样 —— 这就是"字符闪烁"。滚动时最明显。

3. 列的 `transform` 每帧变化会让 `scrollHeight` 跟着变。实测：有 transform 时
   `scrollHeight - clientHeight = 1025`，移除后 = 672，差值正好等于 lag 353。
   滚动范围每帧呼吸，读者滚动时映射到的内容就在动。

4. `paint` 每帧重写全部 8 档高亮，等于整片文字每帧重绘一次。

**改了什么**

- `landSlide(giveBack = true)`：落地前把残余距离还给滚动位置
  （`writeScroll(scroller, scrollTop - lag, 'reader')`），再移除 transform。
  两者是同一个画面，按构造恒等。`applyHostMove` 里宿主已经自己还过的那条路径传
  `false`，避免还两次。
- `writeOffset`：位移量化到**整像素**（`Math.round(lag)`），并改用
  `translate3d(0, Npx, 0)` 把列提升到合成层——整像素位移只走合成器，不重绘。
  取整为 0 时直接移除属性。
- `paint`：某档高亮的字符集合没变就跳过重写。用 `state.snapshotRevision`（每次
  扫描改文本索引时 +1）加上逐档的 run 引用比较，避免索引变化时用过期的区间。
  实测：静止文本（235 run）时从每帧 8 次写到 <1 次；流式高峰时第 0 档每帧都在变，
  省不掉——这条只对稳定段落有用。

**验证**

- 滚轮接管前后画面恒等：`672 - 353 = 319` 与 `319 - 0 = 319`，实测一致。
- 计数器反向抵消仍为 `|列 + 行| = 0`；多种增长速率下峰值有界、全部落定。
- 量化后 offset 序列为整数（`16, 15, 14, 14, 13 …`）并回 0。
- `check/build/smoke/verify` 全绿，`client.js` 385,822 字节，bench 8.7x。

**未解决、已量到的一条**

`scrollHeight` 仍会随列的 transform 每帧变化（第 3 条）。上游 dsh-smooth-stream 的
做法是同时调整临时边距/内边距，把滚动范围钉住；本插件还没做，因为给整列每帧改
`margin-bottom` 会触发列内布局。若刷新后滚动时仍有轻微跳动，下一个就做这条。

**未验证**：真实 DSH 页面，需要刷新。

## 2026-12-11 · 输出偏快、上下跳、闪烁三项

**一、闪烁：重写整批被跳过 → 新字符以满色闪现**

`.debug/fence-stream.mjs` 量到三种重渲染形状下入队的字符数（每个 240 字符的代码块，
每块 6 字符）：

| 形状 | 入队 | 现象 |
|---|---|---|
| 原地改 text（markdown 常见） | 240/240 | 正常 |
| 整块换 code + text 节点 | **66/240**（超出 diff 预算后整批跳过） | 后续字符满色闪现 |
| 换成多个 span（着色器形状） | 240/240 | 正常 |

根因：`oldMiddleLength × newMiddleLength > REWRITE_DIFF_BUDGET` 与
`未匹配数 > LOCAL_REWRITE_LIMIT` 两处直接 `continue`，新文本立刻以 100% 出现，
下一块又淡一点、再下一块不淡——就是闪。

改法：两处不再跳过，改为**只淡入本次新增的尾部**（`length - beforeLength`）。重渲染
没变长就没有新文本，不淡。改后三种形状都是 240/240。

**二、上下跳：`moved < 0` / `delta < 0` 时瞬移**

原来 `if (moved < 0) stopSlide()`、`if (delta < 0) stopSlide()` 会**立刻移除 transform**，
列在一帧内弹回所携带的偏移（最多几十 px），下一次增长再推下去。

改法（`vendor/.../stream-slide.ts`）：

- 新增 `applyHostMove(flow, scroller, moved)`：宿主往哪个方向写了位置，就在
  `glide.lag` 上`+moved`——向下写加宽弹簧要收的距离，向上写收窄它。不再瞬移。
- 删掉 `delta < 0` 与 `moved < 0` 的 `stopSlide`。
- `slideWanted` 不再为假时立刻 `landSlide`（那也是一次瞬移），改为让在跑的弹簧自己衰减落定。
- 落地阈值从弹簧自带的 0.5px / 10px·s⁻¹ 收紧到 `LANDING_PX = 0.1` /
  `LANDING_VELOCITY_PX_PER_SEC = 1`：一帧里滑行落地又起新滑行，0.5px 的门槛等于每次
  都把那半个像素放回屏幕。
- 顺带删掉因此失效的 `slideCarried`、`grew`、`height`。

验证（`.debug/run-shrink-slide.mjs`，真实产物）：增长→收缩→再增长，
**最大单帧回落 7.27px**（弹簧在 120px 未还距离上的正常速率，不是瞬移），最后回 0。
`.debug/run-counter-slide.mjs` 仍为 `|列 + 行| = 0`。
多种增长速率下峰值有界、全部落定：1×40 → 16px、4×40 → 56px、10×40 → 51px。

**三、输出偏快：淡入更短促**

- `--dsh-claude-duration-stream-fade` 240ms → **360ms**（`vendor/src/theme/tokens.ts`、
  `src/10-tokens.js`、`src/05-styles.js` 三处同步）。
- `CHAT_REVEAL_MAX_CPS` 600 → **360**。

改后摊开（`+ fade` 为完全落定）：60 字符 259+360ms、300 字符 833+360ms、
600 字符 1600+360ms。真实代码块落定：2 行 785ms、8 行 876ms、20 行 1640ms、40 行 1964ms。

**门禁**：`check/build/smoke/verify` 全绿，`client.js` 383,783 字节，bench 8.2x。

**未验证**：真实 DSH 页面，需要刷新。`keepLast()` 每帧在 code-pill 在场时会删除并重注册
本插件的高亮（同一任务内完成），是否也参与闪烁未单独测。

**待实测**：刷新后闪烁是否消失、是否还有上下跳、速度是否合适。

## 2026-12-11 · 代码块不再一闪而过（批次摊开时长按字符数给）

**症状**：带代码块时内容会"快速逐字输出完"——整块几乎瞬间出现。

**根因（实测）**：代码围栏是**整块作为单个批次**挂载的，而批次摊开时长被一个固定上限压死：

```js
const spreadMs = Math.min(batchMs, CHAT_REVEAL_BATCH_SPREAD_MAX_MS) // 120ms
const slots = Math.min(batchChars, 16)                              // 最多 16 个起点
```

于是 60 字符和 1200 字符**都只摊开 120ms**、曲线算出的 `batchMs`（1200 字符约 2000ms）
被丢掉。`.debug/batch-spread.mjs` 量到的基线：

| 字符数 | 摊开 | 含淡入合计 | 等效速率 |
|---|---|---|---|
| 60 | 120ms | 360ms | 167 cps |
| 600 | 120ms | 360ms | 1667 cps |
| 1200 | 120ms | 360ms | 3333 cps |

**改了什么**（`src/70-reveal-scan.js`）

1. `CHAT_REVEAL_BATCH_SPREAD_MAX_MS` 120 → **1600**。它现在的职责是拦住病态的大块
   （恢复的历史、被拒的回答），不是给代码块定速。
2. 删掉 `CHAT_REVEAL_SLOTS_MAX`、`CHAT_REVEAL_GROUP_STAGGER_MAX_MS`、
   `CHAT_REVEAL_GROUP_STAGGER_MIN_MS`，`bornAt` 改为按字符均匀分配
   （`spreadMs / (batchChars - 1)`）。16 个时刻是"块越大越快"的另一半原因：1000 字符和
   100 字符共用同样的 16 个时刻，大块自然快 10 倍。绘制侧本来就按**年龄**归到固定 8 档，
   所以时刻变多只是让波更细，不增加高亮区间数。
3. 摊开变长在这里是安全的：字符已由宿主排好版，轮到自己之前按 `REVEAL_FLOOR`（25% 不透明度）
   画着，所以长队列是"看着它逐渐实起来"，不是一块空白。

**验证**

- `.debug/batch-spread.mjs`：60→259ms、300→500ms、600→1000ms、1200→1600ms（封顶），
  每个字符都有独立起点（starts 数 = 字符数）。
- 真实产物 + headless Chromium（`.debug/run-code-block-pace.mjs`），代码块实际落定时长：

| 代码块 | 落定 |
|---|---|
| 2 行 51 字符 | 624ms |
| 8 行 207 字符 | 537ms |
| 20 行 539 字符 | 1010ms |
| 40 行 1099 字符 | 1827ms |

  四档都走完全部 8 个淡入档，零报错。
- 回归改写：删掉编码旧上限的 `a batch is cut into at most sixteen moments` 与
  `a batch never spreads past half a fade`，换成 `a batch sweeps rather than lighting at once`、
  `a batch spreads in proportion to its size`、`a huge batch is still bounded in time`。
- `check/build/smoke/verify` 全绿，`client.js` 382,369 字节。

**未验证**：真实 DSH 页面，需要刷新。围栏在流式过程中持续增长时会被
`CHAT_REVEAL_REWRITE_DIFF_BUDGET` 判为整体重写而跳过，这一条没有动。

**待实测**：刷新后代码块是否还一闪而过；短代码块（1–2 行）约 0.5s 是否偏慢。

## 2026-12-11 · 平滑滚动换成弹簧跟随（Claude-style 的 transform 补偿 + smooth-stream 的跟随引擎）

**要求**：平滑滚动动画用 Claude-style 的，跟随引擎结合 `dsh-smooth-stream`
（Laplace-bit/dsh-smooth-stream，108 stars，MIT）。

**分工**

- **动画曲线**：用本仓库 vendor 里已有的 `engine/spring.ts`——那就是 Claude-style 的
  临界阻尼弹簧（ω=28、限速 2400px/s、限加速度 24000px/s²），与
  `dsh-claude-style` v0.22.9 的 `packages/engine/src/scroll-ease.ts` 同源。
- **跟随引擎**：取 `dsh-smooth-stream` 的 `teleprompterGlide.ts` 的思路——把离目标
  的距离当弹簧状态逐帧积分、速度跨帧携带、帧间隔上限 32ms。
- **不取它的**部分：它自己接管滚动位置、把内容浮在视口上方、并给揭示引擎反向施加背压。
  本插件不写 `scrollTop`（宿主自己贴底），所以这些都不需要。

**改了什么**（`vendor/src/features/chat-follow/stream-slide.ts`）

1. 删掉 WAAPI 的 `flow.animate([translateY(from), translateY(0)], { duration, easing })`
   与 `counter.animate(...)`，以及依赖时钟的 `slideCarried()`/`slideDuration()`。
2. 改为每帧一次 `requestFrame`，用 `stepSpring(lag, velocity, 0, dt/1000)` 积分出这一帧
   该还回多少距离，再写 `transform: translateY(lag px)`；被钉住的行与粘住的思考表头
   写同样的距离取负，两者相消所以站着不动。
3. 成长中的新增长不再重启动画，只把 `lag` 加宽——速度保留，所以突发的多块不会被
   从头累积成越来越大的滞后。
4. 删掉按到达节奏算时长的 `grewAt`/`grewEvery`：弹簧不需要时长。
5. 落地时**移除** `transform` 属性，而不是写回先前读到的值。

**过程中的两个实测发现**

- **先写错了一次**：落地时恢复「创建滑行时读到的内联 transform」，而那个值可能是上一段
  滑行留下的，于是列被永久停在某个偏移上（探针里 `landed=false`、尾部恒为 24px）。
  改成移除属性后所有情形都落回 0。
- 弹簧**跨刷新率一致**：离线积分 1 / 3.3 / 8.3 / 16.7 / 32ms 五种帧间隔，落地时间都在
  257–288ms。

**验证（真实产物 + headless Chromium）**

- 滑行会跑起来并单调衰减：`1×40px`→峰 16px；`10×40px`→峰 277px；两种情形最后都回到 0。
- 反向抵消精确成立：连续 3 次增长期间，列偏移与运行行偏移之和每一帧都是 **0**，
  静止时两者都是 0（`.debug/run-counter-slide.mjs`）。
- `check/build/smoke/verify` 全绿，`client.js` 382,388 字节；bench 6.8x。

**未验证**

- 真实 DSH 页面。**需要刷新**让宿主加载新产物。headless 的 rAF 是 ~300Hz，真实页面是
  60/120Hz；弹簧按时间积分，理论上一致，但没有在 60Hz 的真实页面上量过。
- 进程体内滚动、长工具输出、折叠动画未动。

**待实测**：刷新后流式跟随是否还有跳动；高速吐字时视口是否平稳推移。

## 2026-12-11 · 在首次提交基线上重做三项淡入修复

**背景**：上一轮的洗色改动被撤销，工作区回到 `0f2fbb6`。但 `client.js` 是
gitignore 的构建产物，没有跟着回滚——先用首次提交的源码重新构建，再重新应用三项
**实测验证过**的修复（洗色那项是错的，不重做）。

**首次提交基线自身的三个缺陷（实测）**

| 场景 | 首次提交 |
|---|---|
| 200–2048 字符整块挂载 | 有淡入 |
| 3000 / 8000 字符整块挂载 | **无淡入**（整批被 `ACTIVE_LIMIT = 2048` 丢弃） |
| 卡顿 8 帧 >70 ms | 让位 1.2 s，期间到达的字符直接以最终颜色出现 |

**改了什么**

1. `src/70-reveal-scan.js`：删除让位闸门（`CHAT_REVEAL_SLOW_FRAME_MS`、
   `CHAT_REVEAL_SLOW_FRAME_RUN`、`CHAT_REVEAL_YIELD_MS`、`slowFrames`、`yieldUntil`、
   扫描里的 `if (yielding) continue`）。理由：实测本插件每帧开销 1–4 ms（1 万区间），
   主线程忙不是我们造成的；让位只是把「机器忙」变成「整块出现」。
2. 同文件：整批超过队列上限时由**丢弃**改为**截断**。3000 字符整块：入队 0 → 2048。
3. `src/71-reveal.js`：`revealYield` 删除；`paint` 去掉 `fromFrame` 参数；新增
   `keepLast()`，每帧一次扫 `CSS.highlights`，自己的高亮落后时删除重注册移到末尾。
   理由：实测同一段文字两个高亮都写 `color` 时后注册者覆盖先注册者，「删除再重注册」
   能改变胜负；code-pill 的语法高亮会盖掉淡入。
4. `scripts/check-reveal.mjs` / `bench-reveal.mjs`：painter 构造补 `keepLast`；
   让位相关 4 条断言换成新行为 4 条。

**验证（真实产物 + headless Chromium）**

- 整块挂载：200 / 1000 / 2048 / **3000 / 8000** 全部 `runMarks=1`。
- `keepLast`：无 pill / pill 先注册 / pill 中途注册三种情况，我们的高亮在 **17/17 帧**
  位于末尾，`foreign after ours: []`。
- 产物中 `yieldUntil` / `slowFrames` / `revealYield` 均为 0 处。
- `check/build/smoke/verify` 全绿，`client.js` 383,071 字节。

**未验证 / 未改动**

- **平滑滚动没有动**。首次提交的 vendor 是原始版本，上一轮对 `stream-slide.ts` 的
  增量重定向改动随回滚一起没了。如果刷新后平滑仍有问题，需要单独查。
- 真实 DSH 页面：需要刷新让宿主加载新产物。

**待实测**：刷新后淡入是否逐字、大块输出是否有淡入、卡顿时是否还整块出现。

## 2026-12-11 · 首次入库

把工作区初始化为 git 仓库并首次提交到 `dev`。

**入库范围**（103 个文件）：`AGENTS.md`、`docs/devlog.md`、`dsh-chat-smooth/` 下的
`src/`、`vendor/src/`、`vendor/entry.ts`、`vendor/LICENSE`、`vendor/NOTICE.md`、
`scripts/`、`locale/`、`docs/`、`package.json`、`package-lock.json`、`index.js`、
`cordis.patch.yml`、`icon.svg`。

**不入库**（`.gitignore`）：`node_modules/`；构建产物 `client.js` 与
`vendor/bundle.js`（由 `npm run build` 从源码重建）；参考克隆与本地探针
`.upstream/`、`.debug/`、`.streamdown/`、`dsh-streamdown/`。

**验证**：`check/build/smoke/verify` 全绿；`package.json` 与 `package-lock.json`
版本一致（`0.2.0-dev.1`）；103 个文件扫描无密钥类字符串；暂存区复核无忽略文件混入。

**注意**：`AGENTS.md` 描述的是 `packages/` 布局（旧结构），与当前 `dsh-chat-smooth/`
单包结构不符，待后续单独修正——一次提交一件事，不在本次改。

## 2026-12-10 · 位移改成增量重定向（实测三种方案）

用户问「新起点重绘能不能改成增量解析绘制」。先写探针量，再决定。

**探针**：`.debug/slide-continuity-probe.html` + `.debug/run-probe.mjs`，
headless Chromium 里同一到达模式（每 3 帧一次增长、宿主钉底）跑四种策略，
逐帧读列的实际绘制偏移。指标 = **没有增长的帧上最大单帧位移**（沿曲线走不算，
跳才算）与**落在静止位的帧数**。

**三轮实测**

| 策略 | 无增长帧最大跳变 (px) | 落在 0 的帧 |
|---|---|---|
| restart（取消再重开，原实现） | 9.64 / 19.18 / 10.51 | 1 / 1 / 2 |
| additive（叠加第二条动画） | 3.65 / 1.68 / 2.95 | 0 |
| **retarget（同一动画重写关键帧）** | **2.53 / 2.31 / 2.66** | **0** |
| spring（每帧积分写 transform） | 2.34 / 44.53 / 2.26 | 0 |

**结论**：`restart` 每轮都有 1–2 帧直接落在静止位（取消后那帧列没有任何动画），
跳变 10–19 px；`retarget` 跳变稳定在 ~2.5 px、从不落 0，四个方案里唯一稳定不抖的
（spring 某一轮 44 px，是积分被 32 ms 钳位后在首帧一次性偿还）。additive 数值也
好，但它离开合成器，且两条动画的距离不叠加，不取。

**改了什么**（`vendor/src/features/chat-follow/stream-slide.ts`）

- `startSlide`：不再 `stopSlide()` 再 `animate()`。运行中就
  `effect.setKeyframes(...)` + `currentTime = 0`，动画对象整个 run 只有一个；
  吸底行的反向位移同样重定向。`glide.counters` 从 `Animation[]` 改成
  `{ element, animation }[]`。
- 上一轮加的 `SLIDE_RESTART_MIN_PX = 4` 删除——重定向不需要"要不要重启"的判据。

**验证**：`check/build/smoke/verify` 全绿，`client.js` 380,953 字节。

**待实测**：表格快速输出时的轻微抖动是否消失。探针量的是真实浏览器，
但用的不是宿主页面；真机若仍有抖动，优先怀疑宿主的原生 smooth 滚动与我们叠加，
而不是这段位移。

## 2026-12-10 · 带 markdown 表格时整块跳出 + 轻微跳动

**症状**：输出含表格且很快时，整块瞬间出现，并伴随轻微跳动。

**根因 1：表格被判为全量重写，整批被预算闸门丢弃。**
宿主每来一个分块就把整张表按单元格重排——**每个文本节点都是新节点**，文本本身没变。
`commonPrefixOf` 要求 `kept.node === next.node`，于是 `prefix = 0`、`suffix = 0`，
整张表落进"重写"分支，`oldMiddle × newMiddle` 远超 `REWRITE_DIFF_BUDGET = 4096`
（实测 8×4 的表是 103,680），`continue` 掉 → 整批不淡入。
`.debug/table-trace.mjs` 复现：四轮重排 `prefix=0 suffix=0 queued=0`。

修：前缀/后缀改为**先比文本**、节点身份只用于"文本变了"时判断边界。
节点换了但文本相同的位置照旧算稳定。修后四轮 `prefix` 精确等于旧长度
（288→324→360→400），`oldMiddle=0`，每轮新增的行全部入队。

**根因 2：每次增长都重启位移动画。**
`startSlide` 无条件 `stopSlide()` 再开新动画。表格重排每帧都报零点几像素的增长，
于是每秒几十次"取消 → 重开"，重开的头一帧列站在原始偏移上 → 轻微抖动。
修：新增 `SLIDE_RESTART_MIN_PX = 4`——新距离比运行中的起点多不到 4 px 就不重启，
让已在跑的动画自己走完。

**验证**（新增 2 条）

```text
ok   a table mounted whole fades its first rows :: 288 runs for 288 characters
ok   every new row of a re-rendered table fades :: 36/36 36/36 40/40 40/40
```

第二条期望值按该行实际文本算（行号到两位数时单元格多一个字符）。
其余 22 条全过；`check/build/smoke/bench` 绿，`client.js` 380,573 字节。

**待实测**：表格快速输出是否还整块跳出；若仍跳，看 `REWRITE_DIFF_BUDGET` 是否
需要从 4096 提到 16384（表格重排时 `oldMiddle` 仍可能非零）。
轻微跳动若还在，把 `SLIDE_RESTART_MIN_PX` 提到 8。

## 2026-12-10 · 淡入跟不上占位 + 短输出「几个字后整块出现」

**症状 A：混合输出时淡入跟不上占位，观感卡顿。**
宿主先写文本节点并排版，淡入只是给已存在的字符上色；第 0 档原为 alpha 0%，
排队的字符是**透明**的，于是队列越长、空白区越长。

**症状 B：短输出时先出几个字符，后面整块直接淡入。**

**改了什么**（`src/70-reveal-scan.js`、`src/05-styles.js`）

1. **第 0 档从全透明改为 25%**（`REVEAL_FLOOR`）。宿主已经把字符排好版，
   起步不可见等于在已有的行里留洞。
2. **速率按总积压算**：原来 `waiting = 本批字符数`，高速流每批只有十几个字，
   于是每批都拿到起步值 90 cps，永远落后。改为 `state.liveRuns.length`（全部在排）。
3. **整批摊开封顶 120 ms**，且**不再跨批排队**（原来 `earliest = max(now, cursor)`
   会让后一批等前一批）。字符是宿主的，流式没有「等前一批亮完」这回事。
4. **交错单位从「文本节点」改成「槽位」**（最多 16 个，按批内位置分配）。
   按节点：单节点批次（流式最常见的情形）只有 1 个时刻 → 整批同时亮，这就是 B。
   按字符：整块挂载要几百个步长 → 摊开被压平。槽位两头都对。
5. **容器停止流式后仍把欠着的淡入做完**。短回答在最后几个字符到达后不久就被摘掉
   `data-streaming`，原代码立刻丢弃它的全部 run → 尾巴一整块变亮。现在保留在
   `liveContainers` 的 draining 列表里，等 run 走完再释放快照。

**验证**（新增 5 条）

```text
ok   every character of a short answer is queued :: 三=1 五个=2 字符=2 接着=2 就是一整段回答的正文了=11
ok   every piece of a short answer sweeps by position :: 三:1/1 五个:2/2 字符:2/2 接着:2/2 就是一整段回答的正文了:11/11
ok   the last piece of a short answer is not one moment :: 11 moments across 87.3 ms
ok   a batch is cut into at most sixteen moments :: 16 distinct moments for 134 characters
ok   a finished container keeps the fade it still owes :: 10 runs before the mark left, 10 after
```

第 1 条最初报 FAIL（「接着」只排进 1 个字）。用 `.debug/reveal-trace.mjs` 直接打
扫描内部值后确认 `middle` 全对——是测试用 `slice(before)` 取新 run，没算上 paint
对旧 run 的压缩；改成按对象身份取新增 run 后通过。

其余 20 条全过；`check/build/smoke/bench` 绿，`client.js` 379,864 字节，
bench 复用索引 5.1 ms vs 重建 16.5 ms（3.2x）。

**待实测**：混合输出时是否还觉得淡入滞后——若仍滞后，把 `CHAT_REVEAL_MAX_CPS`
（600）提高；`CHAT_REVEAL_BATCH_SPREAD_MAX_MS`（120）决定单批铺开多长。

## 2026-12-10 · 平滑滚动整块换成 dsh-smooth-chat 的实现，并修三处跳动

**换引擎**

`src/84-stream-slide.js`、`src/55-scroll-owner.js`、`src/50-scroll-ease.js` 删除；
`smoothFollow` 改为 vendor 的 `installFollow`。新增复制的 19 个文件：
`engine/{chat-dom,colour,scroll-ease,scroll-owner,spring}.ts`、`engine/scroll/*`（7 个）、
`features/chat-follow/*`（5 个 ts + css + manifest）。vendor 现在 71 个文件。

理由：本包那版把位移写成每帧手写 `style.transform`，主线程更重（读者报「卡」）；
copied 的 `stream-slide` 走 WAAPI 合成器动画，`scroll-owner` 的弹簧是真被调用的
（本包那半条链路一直是死代码）。顺带删掉 `conversationScroller / cachedScroller /
SCROLL_KEYS / isScrollbarStrip / FOLLOW_THRESHOLD_PX / PROCESS_RELEASE_THRESHOLD_PX`
（只在删掉的文件里用），`conversationSessionId` 挪进 `src/40-dom.js`（reveal 还在用）。

**三处跳动**

1. **提交后 1.2 秒整体让位**。`scroll/submission.ts` 原来用固定时间窗
   `SUBMISSION_HOLD_MS = 1200`，而工具行、思考行恰恰在发问后这一秒内出现，
   全部不滑。改为「echo 还在页面上才让位」：宿主跳到新消息的瞬间有 echo，
   echo 换成真行后射线就结束了，之后到达的行该滑。
2. **位移量超过列的真实增长**。`stream-slide.ts` 用宿主的 `scrollTop` 写入量当位移，
   但宿主也有自己的原生 smooth 滚动，两次尺寸报告之间原生动画已推进一段，
   那段被一并抵消 → 列被推得比增长更多 → 先下后上。改为
   `startSlide(flow, scroller, Math.min(moved, grew))`：只抵消列自身增长的部分。
3. **`streaming()` 判定太窄**。它只看最后三个 block 里的 `[data-streaming]` /
   `[data-shimmer]`。上下文注入行、工具行、思考行本身不带流式标记，整块插入时
   判定为假 → 不滑 → 宿主一次钉底。加一条：列里有 `[data-chat-running]`（本轮在跑）
   就算内容正在到达。

**验证**

```text
check ok: vendor bundle 239490 bytes
check ok: 13 fragments, 378204 bytes
smoke ok: apply ran / motions: smoothFollow,charFade,statusSweep,caretFollow,rowFade,messageEnter
all checks passed
```

`check-reveal.mjs` 里三条弹簧断言随之删除（弹簧已不在本包）。
其余 20 条 reveal 检查全过。

**待实测**

1. 宿主原生 smooth 与我们位移的叠加：现在只补 `min(moved, grew)`，若某类插入
   仍看到先下后上，说明 `grew` 比宿主该补偿的量小，把两侧兄弟行的高度变化也
   计入 `grew` 才能修。
2. `chat-follow` 自带「回到底部按钮居中到输入框」（`follow-tail.ts`），这是新行为，
   看位置对不对。
3. 进程体跟随（`process-follow.ts`）在长工具输出里是否稳定。

## 2026-12-10 · 字符闪动（一帧全亮）

**症状**：流式输出时字符会闪一下，主要是表格、代码块这类整块挂载的内容。

**三个来源**

1. **重批次被推迟投递（主因）**。`30-bus.js` 对权重 >100 的批次走 `setTimeout(0)`
   分片。表格/代码块的插入远超这个权重，于是浏览器先把新字符以全亮画了一帧，
   下一任务我们才把颜色压回最淡——那一帧就是闪。对方 `engine/bus.ts:148` 有
   `beforePaint` 通道处理同一件事，我们漏了。
   改：总线加 `beforePaint` 订阅者，在重批次里**同步**投递，延迟通道用
   `batchDeliveredSync` 跳过已投递的订阅；reveal 的订阅标记 `beforePaint: true`。
2. **同帧多个 paint**。`scheduleFrame` 每次新建帧任务却覆盖掉挂起帧的引用，
   不取消它；一帧内因此可能跑两次 `paint`，两次写同一批档位互相覆盖。
   改：入队前先取消挂起的那个，永远只留一个。
3. **让位窗口过长且太易触发**。连续 4 帧 >50 ms 就让位 3 秒，期间到来的字符全部
   直接全亮（`if (yielding) continue`）。渲染表格时的几帧重排就能满足这个条件。
   改：8 帧 >70 ms 才让位，窗口 1.2 秒。

**改了什么**

`src/30-bus.js`（`deliver` 的同步通道 + `drain` 跳过已投递）、
`src/71-reveal.js`（订阅标记 `beforePaint`、`scheduleFrame` 单帧保证）、
`src/70-reveal-scan.js`（让位阈值与窗口）。

**验证**

```text
npm run check && npm run build && npm run smoke && npm run verify

ok   a batch fades before any stall :: 13 runs
ok   a stall makes the engine give way :: deadline 1456 on a clock at 352
ok   an arrival during the yield is not faded :: 0 runs
ok   the fade comes back after the yield :: 11 runs after the deadline passed
```

其余 19 条全过；`client.js` 373,885 字节。

**说明**：第 1 条是总线时序，`scripts/` 里的 DOM 桩用的是空 `MutationObserver`，
触发不了真实批次，所以没有自动化回归——只能靠代码审阅加真机实测。若实测仍有
闪，下一个怀疑点是 `showStep` 每帧对 8 档 `clear()` 后重加（Chromium 在同一帧内
不绘制中间态，理论上不闪），可以改成"只改变化了的那一档"。

## 2026-12-10 · 淡入时钟与到期时间混基（整块瞬间输出的根因）

**症状**：装上后大段回答仍整块瞬间出现，同一宿主输出去掉本插件（用 dsh-smooth-chat）就没有。

**根因**：上一轮把扫描的「现在」换成了引擎自己的淡入时钟，`yieldUntil` 与
`foldQuietUntil` 却仍用 `performance.now()` 写入。淡入时钟从 0 起步、每帧最多
加 32 ms，墙钟是千万量级，于是 `now < state.yieldUntil` **恒为真**：
一次慢帧让位（连续 4 帧 >50 ms，渲染表格/代码块几乎必现）之后，该会话此后
永不淡入；切一次会话把时钟归零，同样的事再发生一次。`foldQuietUntil` 同理，
一次折叠之后那个容器就再也不淡。

**改了什么**（`src/70-reveal-scan.js`、`src/71-reveal.js`）

- `revealYield()`：`yieldUntil = state.clock + YIELD_MS`，删掉把时钟设成墙钟那行。
- 折叠静默：`until = state.clock + FOLD_QUIET_MS`。
- `paint` 的时钟推进提到最前，队列为空也推进——否则让位期间没有帧任务，
  时钟不动，期限永远到不了；隐藏页（gap ≥ 1000 ms）不推进，因为那是没人看的
  时间，不该算进绘制预算。
- 会话切换不再把 `state.clock` 归零（它单调递增，期限写在上面），改为只清
  `yieldUntil`；`foldQuietUntil` 本来整体重建。

**验证**（新增 4 条，锁住这个机制）

```text
ok   a batch fades before any stall :: 13 runs
ok   a stall makes the engine give way :: deadline 3128 on a clock at 160
ok   an arrival during the yield is not faded :: 0 runs
ok   the fade comes back after the yield :: 11 runs after the deadline passed
```

第二条是复现：期限 3128 落在时钟 160 上，若期限是墙钟量级（1e12），
时钟永远到不了。第四条走 200 帧让时钟越过期限，淡入恢复。

其余 19 条原有检查全过；`check/build/smoke/bench` 全绿。

**仍待确认**：结构性重写（表格重排）仍受 `REWRITE_DIFF_BUDGET = 4096` 与
`LOCAL_REWRITE_LIMIT = 64` 约束，超限时整批不淡。若实测仍有整块，
下一步把那两条从「放弃」改成「按文本节点降级」：节点身份与文本都没变的不动，
其余整块入队。

## 2026-12-10 · 按 dsh-smooth-stream 的自适应揭示与弹簧跟随改良流式

参考 `Laplace-bit/dsh-smooth-stream`（MIT，108 stars）的两个物理引擎，只借算法，不接管渲染。

**改了什么**

- `src/70-reveal-scan.js`：块间步长改为由积压决定。
  `rate = min(600, 90 + backlog^1.25 × 0.85)`（对方的 `computeQueueReveal` 曲线），
  一批的揭示时间 = `字符数 / rate`，再按块数切分，夹在 1–48 ms。
  删掉原有的「240 ms 滑动窗口 / 60 ms 局部时钟 / cursor 压缩」三件套。
- `src/70-reveal-scan.js` + `src/71-reveal.js`：淡入的年龄改读**引擎自己的时钟**。
  每帧最多推进 32 ms（对方的 `REVEAL_MAX_GROWTH_MS`），隐藏页或空闲时对齐墙钟；
  删掉原来「把空白时间从每个 bornAt 里减掉」的补偿——那正是长任务后一帧内
  所有积压字符一起变亮的来源。
- `src/84-stream-slide.js`：跟随从「固定 240 ms 的 WAAPI 曲线」换成**半隐式弹簧**。
  `k=260, c=32 (ζ≈0.99), 4 substeps, dt≤32 ms`，到达判定 0.5 px / 40 px·s⁻¹。
  新增长只做 `offset += grew` 并保留速度，不再 `stopSlide()` 重启；
  列的 `transform` 与吸底元素的反向位移每帧写一次，停止时清空。
  对方原值是 `k=130, c=24`，这里提硬一档，因为它扛的是一次突发的距离而不是整条流。
- `src/10-tokens.js`：删掉 `motionEaseAt / easeValueAt / bezierAt / parseCurve /
  KEYWORD_CURVES / CURVES`——弹簧不再读缓动曲线，整条求值链已无调用点。
- `scripts/check-reveal.mjs` 新增 5 条回归，并把旧的「整批不超过一个淡入周期」
  换成「整批花掉它积压所需的时间」。

**为什么**

旧实现有两处会读出「弹跳」：一是每次新增长都重启一条固定时长曲线，起点回退到
未偿还的距离，读者看到列先退一下再走；二是长任务后的空白补偿把几十上百毫秒
一次性从所有字符的年龄里扣掉，积压在同一帧里全部点亮。两者都不是参数没调好，
是模型本身的问题：曲线不能续，时间不能补。

**验证**

```text
npm run check && npm run build && npm run smoke && npm run verify

ok   a batch spends the time its backlog needs :: 280.6 ms against 280.6 ms of backlog
ok   a stalled frame advances the fade clock by one slice :: clock 32.0 ms after a 200 ms gap
ok   the slide never steps away from rest :: min 0.00, max 100.00
ok   the slide does not overshoot :: min 0.00
ok   the slide settles in about a third of a second :: 29 frames at 60Hz
ok   a stalled frame integrates one slice only :: 87.44 px after a 200 ms gap
```

改前：没有对应的检查；`slideCarried()` 会在每次 burst 时回退起点，
空白补偿会让一批字符同帧越过整段淡入。

**待实测**

1. 列上每帧写 `transform` 与 vendor 等待行的 `position: sticky` 同处一列：
   transform 会创建包含块，滑动的那几十毫秒里 sticky 可能短暂改变参照。实测看有没有抖。
2. 弹簧 `c=32` 在 30–60 px 的常规 burst 上应在一个 ~0.2 s 内静止；
   若观感偏软，把 `SLIDE_STIFFNESS` 提到 320 或 `SLIDE_DAMPING` 降到 30（ζ≈0.94）。
3. 揭示速率封顶 600 cps；若高速模型下仍看到整块落地，把上限提高或把
   `CHAT_REVEAL_PRESSURE` 从 0.85 降到 0.7（更依赖积压、更少受顶）。

## 2026-12-10 · 整块挂载的长回答与大批次的淡入

**改了什么**

- `src/70-reveal-scan.js` 去掉「容器首见时超过 200 字就算历史」这条判据
  （`CHAT_REVEAL_FIRST_SIGHT_LIMIT` 整个删除），只保留 `historyContainers`：
  安装基线、会话切换、引擎首轮扫过这三种才是历史。流式容器无论一出现就带多少字，
  都算正在到达。
- 同一文件把交错（bornAt 分配）的单位从「字符」改成「文本节点（块）」：
  一个文本节点内的字符取同一个出生时刻，步长按块数算（上限 8 ms、
  局部时钟 60 ms 内排完）。大批次不再因为「每个字符一个步长」把整批压进
  不到 60 ms，从而读起来像一次性全亮。
- `scripts/check-reveal.mjs` 加三条回归：整块挂载的长流式容器要淡入、
  同一块的字符同一时刻、一批多块保持先后且总跨度不超过一个淡入周期。

**为什么**

500 字、带代码块与表格的答案会同时命中两条闸门：表格与代码围栏是整块挂载的，
容器一出现就带几百字，被 200 字上限当成恢复的历史，整块直接全亮；侥幸进了淡入
路径的大批次，又会按字符数分配步长，500 个字在 60 ms 内排完（每字 0.12 ms），
肉眼读作一次性淡入。

**怎么验证**

```text
npm run check && npm run build && npm run smoke && npm run verify

ok   a long streaming block mounted whole fades :: 260 runs
ok   characters of one block start together
ok   blocks of one batch keep their order :: 12 blocks, 12 distinct starts
ok   a batch holds its stagger inside one fade :: 52.80 ms across the batch
```

改前：第一条会是 `0 runs`（整块被当历史跳过），第三条只能是「每个字符一个时刻」。

**待实测**：真机上 500 字带代码块与表格的回答，现在是按块序 60 ms 内依次淡入，
不再全篇同时；若仍显得「整体一亮」，下一步把块间步长提到 10–12 ms。

## 2026-12-10 · vendor dsh-smooth-chat 的等待行、行淡入淡出与光标

**改了什么**

- 新增 `dsh-chat-smooth/vendor/`：从 `E:\Word\HyperLink\dsh-smooth-chat`（MIT）复制
  `features/chat-wait/`、`features/caret/`、`features/chat-rise/` 及其依赖闭包
  46 个文件（`engine/`、`core/`、`shared/`、`contracts/`、`theme/tokens.ts`），
  连同四个样式表与 `LICENSE`／`NOTICE.md`。
- 构建切成两步：`scripts/build-vendor.mjs` 用 esbuild 把 vendor 的模块图压成一个
  IIFE（`vendor/bundle.js`，186 KB），`scripts/build.mjs` 把它放在 16 个片段之前
  再套 `__ModuleLoader__.load` 外壳。`npm run build` / `check` 都跑两步。
- 删除本包自有的扫光（`src/60-sweep.js`）与光标（`src/75-caret.js`），
  以及 `05-styles.js` 里对应的 CSS 与 `00-scope.js` 里对应的标记常量。
- `90-install.js` 重接装配：`statusSweep` → vendor 的等待行，`caretFollow` → vendor
  的光标，新增 `rowFade` → vendor 的行进场/退场淡入淡出；新增
  `readVendorPrefs()` + `installVendorPrefsBridge()` 把本包的六个开关投影成 vendor
  读的 `caretMotion`／`statusDetail`／`chatWait` 等字段，页面里不再有第二套开关。
- vendor 的 `core/prefs.ts` 改写为桥接层（读 `__DSH_CHAT_SMOOTH_PREFS__`），
  `core/switches.ts` 不复制。
- 标记归一（构建期替换，只落在样式文本上）：`data-dsh-smooth-chat` →
  `data-dsh-motion-smooth`、`data-dsh-claude-reader-hold` →
  `data-dsh-motion-reader-hold`、`data-dsh-claude-follow-hold` →
  `data-dsh-motion-follow-hold`，并把 `[data-dsh-claude-chat-follow]` 这个复合条件整体
  折成 `[data-dsh-motion-smooth]`（本包没有独立的 chat-follow 特性去写它）。
- `80-send-snapshot.js` 的快照清洗改为剔除 vendor 光标层（`data-dsh-claude-caret-layer`）。
- 版本 `0.1.1` → `0.2.0-dev.1`；`__DSH_CHAT_SMOOTH__.version` 改由构建从
  `package.json` 注入，不再硬编码。
- `docs/DETAIL.md` 与两份 locale 文案改为六项，并注明三项来自 dsh-smooth-chat。

**为什么**

- 用户要求把对方有用的部分直接并进来；本包自有扫光/光标在能力上明显更薄
  （扫光只叠一条带、光标没有镜像与退回分支）。
- 等待行的 sticky 钉底同时也解释了上一轮报的「运行行随流式下跳再上滑」：
  本包 `84-stream-slide.js` 的 `pinnedByLayout()` 只在 `position: sticky|fixed`
  时反向抵消，而宿主运行行是普通流内元素，校验永远为假。并进 vendor 后运行行
  真的被钉住，校验成立。

**怎么验证（待实测）**

```
npm run check && npm run build && npm run smoke && npm run verify
```

当前输出：`check ok: vendor bundle 186695 bytes` / `check ok: 16 fragments, 369114 bytes` /
`smoke ok: apply ran` / `motions: smoothFollow,charFade,statusSweep,caretFollow,rowFade,messageEnter` /
`smoke ok: teardown ran` / `all checks passed`。`bench` 复用索引 7.0 ms vs 重建 16.0 ms（2.3x）。

**未验证（必须在真机上看）**

1. 等待行是否真的重画（依赖 `ctx.get('locale').bind('chat')`；拿不到座位时 vendor
   会保留宿主原行不重画）。
2. sticky 钉底在真实流式下是否生效（`[data-dsh-claude-wait-tail]` 只在运行行是最后一行时写）。
3. 工具行淡入淡出覆盖到哪一层（vendor 只处理进程组体内的行与含 disclosure 的调用块）。
4. vendor 的 `data-dsh-claude-*` 自有标记（等待行、光标）与宿主同名属性是否冲突。