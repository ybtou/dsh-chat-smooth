# 对话动效 / Chat motion

给 DeepSeekRuntime 对话区加上六项动效：消息从输入框飞出、流式跟随平滑、逐字符淡入、等待行、行进场退场淡入淡出、跟随光标。

其中等待行、行淡入淡出与光标三项移植自 [dsh-smooth-chat](https://github.com/ybtou/dsh-smooth-chat)（MIT，见 `vendor/NOTICE.md`），源码在 `vendor/src/`；其余三项是本包自己的实现。两套代码共用本包的页面标记、开关表与卸载路径。

## 它做什么

| 动效 | 表现 | 触发 |
| --- | --- | --- |
| 消息飞入 | 按下发送后，整张输入卡的副本从原位飞到消息行的位置，形变、落位、交叉淡出，真实行接手 | 在编辑区内按 Enter 或点击发送键（按下的 composer 卡片内取输入框；rc.1 的停止键即使同带 `_primary` 也按方形图标排除）；抓不到起点或两端不同屏则不飞 |
| 原地生长 | 消息行就在落点长出来（另一种入口，与飞入二选一） | 同上 |
| 流式跟随 | 流式输出时消息列被宿主顶上去的那一段，改为合成层位移回位；位移走亚步进弹簧（`k=260, c=32`），新增长只叠加不重启，长任务按 32 ms 钳位后分帧偿还 | 内容正在流式且宿主声明在跟随尾部 |
| 逐字符淡入 | 新到的字以低不透明度出现，在 240 ms 内升到本身颜色；块与块之间的间隔由积压决定（`90 + backlog^1.25 × 0.85` cps），大段到达按积压时间摊开而不是一次点亮。到达节奏改取 1.5s 滑动窗口，保留约 0.55s 队列缓冲（近期间隔更长时最多升到 1.2s），低于一字符／帧时按小数额度推进，短停顿按原节奏消耗缓冲，队列排空后重置帧预算 | 流式答案里新增的字符 |
| 等待行 | 运行中那一行重画：六态 corner-dots loader、按宿主快照写的状态文案、秒计时、超时徽章、扫光带，并用 sticky 钉在滚动口底部，内容长高时不被推走 | 有运行中的回合 |
| 行淡入淡出 | 进程块、工具行到达时淡入；宿主卸载的行先淡出再让出高度，下面的行不跳 | 行进入或离开一个已存在的进程组 |
| 跟随光标 | 输入光标自绘，移动时带过渡；测量失败退回原生光标 | 输入框获得焦点并处于折叠选区 |

折叠行（思考摘要、工具组等 DisclosureRow）的展开与收起同样走高度 glide：缓动为 `ease-out`，时长按可见位移的平方根缩放，最短 120ms、可见位移达到 400px 后保持 200ms 上限；高度动画期间在对话滚动容器上挂 `overflow-anchor: none` 暂停原生滚动锚定。宿主放在聊天列上的空 `data-chat-motion` 只是它自己的作用域，不阻止普通披露行做 glide；只跳过宿主真正以 `collapse`/`reveal` 驱动的行、该作用域内由宿主批次驱动的进程组，以及带 `aria-haspopup` 的弹层。打开途中再次点击从已绘制高度直接起收起动画，不取消仍在播放的展开动画。收起动画期间只有另一个折叠控件的点击被延后并在动画结束后重放；链接、复制等操作保留原始点击（含修饰键与用户激活），不会被捕获阶段吞掉。

等待行的 loader 为 20×20 的 corner-dots 合成动画：六种活动状态（default/search/write/read/code/think）各有预计算的循环关键帧，首次使用时缓存，由浏览器 Web Animations 在合成器播放；状态变化在循环接缝处以 hub 收拢再绽放过渡，准备工具调用时使用 `default` 状态。系统要求减少动态效果时直接绘制所选状态的静止首帧。等待行的归属按每个运行行监听整个 flow 槽，内容调序或可见性变化时重新判定是否吸附末尾；另一来源的替换文案要求 `textContent` 非空才接管，探测可见性前后同步恢复本插件的隐藏标记。

## 怎么用

装好后默认全开。页面里有一个小句柄可供核对与临时切换：

```js
__DSH_CHAT_SMOOTH__.prefs()               // 当前选择
__DSH_CHAT_SMOOTH__.motions()             // 正在运行的动效名
__DSH_CHAT_SMOOTH__.set({ rowFade: false })
__DSH_CHAT_SMOOTH__.reset()
```

开关名：`messageEnter`、`smoothFollow`、`charFade`、`statusSweep`（等待行）、`caretFollow`、`rowFade`。选择存在 `localStorage` 的 `dsh-chat-smooth:prefs` 里。系统的「减少动态效果」是下限：它开着时，任何动效都不运行，正文照常出现。DSH 设置侧栏的「对话动效」页提供这些开关：改动先进入草稿，点「保存设置」才写入，之后由用户自己刷新界面生效；另有「恢复默认」。

移植的三项通过一个桥接读同一份选择（`src/90-install.js` 的 `readVendorPrefs`），页面里不存在第二套开关。

## 边界

- 动效本身只改写对话区自身的动效；性能助手另见下文：CSS 失效修补只改宿主 CSSOM，流窗口裁剪只改前端显示载荷（不改落盘日志与模型上下文），离屏规则只跳过绘制，不接管宿主分页或折叠。
- 抓不到输入卡快照、消息行还没有盒子、两端不在同一屏，都不会起飞——宁可没有动效，也不留一个飞不完的替身。
- 每次飞行都有兜底定时器：即使宿主在飞行途中换掉节点，隐藏的行也一定会被放回来。
- 测量失败会把原生光标还回去，绝不留下一个看不见的光标。
- 等待行拿不到宿主的 locale 座位时，宿主的运行行原样保留，不重画。

## 依赖

DeepSeekRuntime `>=0.3.0-alpha.1 <0.5.0`，已在 **0.3.0-rc.3、0.3.0-rc.4、0.3.0-rc.5、0.4.0-alpha.1、0.4.0-rc.1、0.4.0-rc.2 与 0.4.1-alpha.1** 的宿主 DOM、`sessions.list` 与 `SessionEventStream` 上核对并适配（rc.5 以 GitHub 标签 `dsh-v0.3.0-rc.5`、alpha.1 以 `dsh-v0.4.0-alpha.1`、rc.1 以 `dsh-v0.4.0-rc.1`、rc.2 以 `dsh-v0.4.0-rc.2`、0.4.1-alpha.1 以 `dsh-v0.4.1-alpha.1` 的源码为准；本机实机为 alpha.1）；Chromium 内核（`::highlight()`、`@starting-style`、`content-visibility`、`checkVisibility`）。安装后需要重新组合该行（禁用再启用，或刷新页面）。

## 长对话与性能助手（适配 DSH 0.3.0-rc.3 / rc.4 / rc.5 / 0.4.0-alpha.1 / rc.1 / rc.2 / 0.4.1-alpha.1）

只保留一个默认开启、不受「减少动态效果」影响的助手：

- **长对话省渲染** `longChatRender`：纯 CSS 离屏省渲染。`body[data-dsh-motion-smooth][data-dsh-motion-render-perf]` 下只为 `[data-chat-flow]` 内的顶层 `[data-chat-flow-key]:not([hidden]):not([data-chat-empty])` 声明 `content-visibility: auto` 与 `contain-intrinsic-block-size: auto 120px`（`auto` 由浏览器记住上次真实渲染尺寸，无需脚本测量高度、ResizeObserver 或 localStorage 缓存；rc.1 起用 `data-chat-empty` 标记的高度 0 占位行交还宿主）；过程组 body 内的行及宿主 `data-chat-motion="collapse"|"reveal"` 的行显式恢复 `content-visibility: visible`，避免嵌套占位与折叠冲突；流式中的思考正文只给 `contain: layout`。开关只负责挂/摘 body 上的一个标记，没有任何后台扫描、计时器或观察器。0.4.0-rc.2 与 0.4.1-alpha.1 的宿主仍没有为会话行做离屏跳过或虚拟化（只有 Turn 导航条使用虚拟列表），这条规则仍是长对话省布局/绘制的主要来源。

`lazyMedia` 已在 0.4.0-alpha.1 收益审查中移除：宿主 `ui-primitives` 的 Markdown 图片与 `ImagePreview` 已原生写入 `loading="lazy"` / `decoding="async"`，插件侧仅剩视频 `preload=metadata` 的边缘增量，不值得保留一套 MutationObserver 与防抖扫描。

0.4.1-alpha.1 收益复审移除了两项负优化：① `85-md-theme.js` 不再用 document 级 MutationObserver 维护 `data-dsh-motion-has-thead` 标记，表格主题回到原生 `table:has(thead)`——`:has()` 只在 table 元素上求值，而 0.4.1-alpha.1 宿主自己的 Markdown 样式表本来就使用 `:has()`；省掉的是每次向 `document.body` 插入节点都要遍历新增元素并 `querySelector('table, thead, tbody')` 的常驻观察器。② 删除 composer 卡片上的 `contain: style`：它只隔离 CSS 计数器与引号，并不隔离布局回流，对「Composer reflows stay local」没有实际收益。

开关可用 `__DSH_CHAT_SMOOTH__.set({ longChatRender: false })` 实时切换（立即摘/挂 body 标记），`__DSH_CHAT_SMOOTH__.extras()` 返回当前生效的助手。早期版本的会话列表节流、流窗口裁剪、宿主 CSS 规则改写、后台休眠、侧栏悬停预览拦截与四个 `test*` 实验双门控已移除：它们经实测对聊天渲染收益为零或负收益（例如流窗口裁剪未命中宿主真实 `ev.data` 字段却压缩分页窗口；样式改写扫描全部样式表耗时十余毫秒却只影响设置弹窗并改变分隔线显示），或属拿功能换性能。

**全局 Claude 字体** `claudeFont`（默认开启，来自 nwflower/dsh-claude-style）：界面用 Claude 无衬线栈（`--dsw-font-family`），对话正文用衬线栈（`--dsh-claude-font-prose`），代码用等宽栈（`--ds-font-family-code` / `--dsh-claude-font-code`），全局标题用衬线栈。随包分发 Inter、Noto Serif（含西里尔字形）与 JetBrains Mono 的 OFL 近似字体，经宿主 `/api/dsh-chat-smooth/fonts/<file>` 提供；Anthropic Sans / Serif / Mono 不随包分发，只有读者把文件放进 `$DSH_HOME/dsh-claude-style/fonts/`（或 `$DSH_HOME/dsh-chat-smooth/fonts/`）时，`/api/dsh-chat-smooth/webfonts` 才报告，浏览器再声明对应 `@font-face`。

**Antigravity 底栏输入框外观** `antigravityComposer`（默认开启，来自 DawnFz/dsh-antigravity-theme v1.0.10）：只搬上游底栏输入框的几何与控件——18px 双线托底卡片、欢迎页底部托盘与工作区行、36px 圆角附件条与浮动删除钮、工具栏顺序、黑白反色发送键和珊瑚红停止键，并适配 rc.4 的模型选择器与模型菜单；模型菜单的根、模型列表与推理等级三层面版统一以触发器左缘对齐并共用底部向上锚点，宽度交给宿主（根 240px）。它不带主题其余界面，也不锁死浅／深配色：表面、边框、阴影、焦点环、按钮对比、禁用与错误色全部使用宿主 `--dsw-alias-*`、`--dsw-elevation-*`、`--dsw-focus-ring-color` token，随 DSH 主题变化。规则限定在带 `data-dsh-motion-ag-composer` 标记的页面，不作用嵌入式会话，关闭即移除 `<style id="dsh-chat-smooth-ag-composer">` 与 body 标记。它是外观而非动效，不受「减少动态效果」停用，仅在该系统偏好下取消自身过渡。rc.1 给输入栏的模型与附件插槽各加一层 `display: contents` 的 `.model` / `.attachments` 包装，位于插槽锚点之上；底栏规则原本就从 `[data-slot='conversation.input.model']` 锚点与卡片直接子行 `.row` 出发，包装层不生成盒子，无需改动选择器。

**公式渲染缓存**（宿主侧，始终启用，来自 wendou-chen/dsh-render-perf v0.1.0）：在 `clientModules.fetchBundle` 的内存响应中为 rc.3 / rc.4 / rc.5 / 0.4.0-alpha.1 / 0.4.0-rc.1 / 0.4.0-rc.2 / 0.4.1-alpha.1 的 `renderTexToReact` 加缓存，键为 `(displayMode, LaTeX)`，命中时刷新 LRU 位置并复用已构建的 React 元素数组，跳过 KaTeX 编译、`DOMParser` 解析和节点映射；报错公式（`katex-error` 回退）的结果也进缓存，避免流式半截 LaTeX 反复触发 KaTeX 抛异常。LRU 上限 20000。补丁只改送往浏览器的响应、不改磁盘；补丁结果按源文本缓存并经 `vm.Script` 首次语法编译校验，改写响应带自有 `etag` 和 `immutable` 缓存头、支持 304 条件请求；锚点不匹配时原样返回，卸载时恢复原方法；统计见 `globalThis.__DSH_MOTION_MATH_CACHE__`。更新后需硬刷新一次，避免浏览器继续使用旧的不可变组合包缓存。

设置页下方还有「性能维护」区，全部按需执行、无后台轮询：

- **立即体检**：GET `/api/dsh-chat-smooth/scan`，只读扫描 `$DSH_HOME/sessions`、`storages`、大附件目录、当前 profile 的重型 bundle 与 SQLite 信号，返回会话数/体积、存储文件数/体积、Top 大文件与告警，并附带 Host RSS/堆与运行时长。
冷归档（早期的 `/archive/*` 路由与 `lib/archiver.js`）已在 0.4.0-alpha.1 适配中移除：它只移动目录，不释放磁盘，也不会清理 0.4.0-alpha.1 的 `sessionQuery` 会话索引与 write-behind `session_projcache` 域缓存，与宿主官方归档并存会造成状态漂移。宿主侧现在只注册只读的 `scan` 与字体路由（全部 GET/HEAD），沿用 `connection.fetch.register` 的鉴权与 disposer；宿主代码在 `lib/`，客户端面板在 `src/97-maintenance.js`。

`claudeFont`、`antigravityComposer` 默认开启：关闭后立即移除各自的样式与 body 标记。公式渲染缓存由宿主半边接管，无客户端开关，宿主卸载时恢复资源方法。设置页位于「对话动效」，「性能与无障碍」组只保留 `longChatRender` 与 `reducedMotion` 两项；改动先进入草稿，点「保存设置」后请刷新界面生效（页面句柄 `__DSH_CHAT_SMOOTH__.set` 实时修改同样生效）。

**rc.3 适配要点。** ① rc.3 的思考摘要（ReasoningRow 的 `.summary`）也带 `data-streaming`，且运行行/摘要里的 TextShimmer 会在真实文字旁渲染一份 `inert`、`aria-hidden` 的装饰副本；逐字符淡入只以最外层 `data-streaming` 容器建索引并跳过隐藏/惰性副本，否则同一段文字会被索引两次。② rc.3 在「下次发送时收起」下由宿主用 `[data-chat-motion]` 自行驱动折叠过渡：列上整段运行期带空 `data-chat-motion` 作用域，正在折叠/揭示的行自己带 `data-chat-motion="collapse"|"reveal"`。折叠 glide、成员行淡入/行离场只对后者让位；空作用域不会关掉这些动效。③ rc.3 的运行行结构是 `row > span.runningContent > (span.runningIcon 鲸尾, TextShimmer)`，不再产出上游等待行样式读取的 `data-dsh-claude-part` 词元；等待行由脚本在该容器与鲸尾上临时补 `running-content` / `running-icon` 并在释放时精确还原原值。
**rc.4 适配要点。** rc.4 只有一处行为变更触及本插件：`bash` 的执行与回放允许调用省略 `description`（模型 schema 仍要求它），宿主终端卡片改为在缺失时以命令为标题。等待行的 `precise` 文案（`vendor/src/features/chat-wait/turn-activity.ts`）因此改为：有 `description` 仍优先用它并把首字母大写；缺失或为空白时对 `bash` / `pwsh` 回退到 `command` 首行、压缩空白并保留命令原大小写；非 shell 工具、`preparing` 阶段或连命令也没有的调用仍不读出细节。两版的运行行结构、`data-*` DOM 契约、设置/插槽接口、client-modules 清单与 `SessionEventStream` 运行时形状一致。

**rc.5 适配要点。** rc.5 让 `pwsh` 在执行期也接受省略 `description`（模型 schema 仍列为必填）；等待行继续用 `command` 首行作为精确文案，`pwsh` 调用还会把 loader 选到 `code` 状态。rc.5 让超时后转入后台任务的前台 shell 结果保持通用终端展示，这属于宿主工具卡片逻辑，本插件只读调用参数与运行状态，不需要改读取路径。宿主布局、插槽、client-modules 与 `SessionEventStream` 接口相对 rc.4 未变。

**0.4.0-alpha.1 适配要点。** 依据 GitHub 标签 `dsh-v0.4.0-alpha.1`（`e018ed8`）核对：① 删除 `ChatSnapshot.legacy`（含 `runningCalls`），等待行改为从 `snapshot.nodes.values()` 取 `kind: "tool-call"` 且 `visibility !== "hidden"`、`data.root` 无 `kind` 且 `turn` 为数字的进行中调用，按 `anchorSeq` 排序，同时保留 rc.3~rc.5 的 `legacy.runningCalls` 优先路径；② 40+ `data-*` DOM 属性、`settings.section` 插槽、`clientModules.fetchBundle`、`renderTexToReact`、`workspaceRegistry` 与 `connection.fetch.register` 全部保持；③ 模型菜单的 `triggerEffort` 类名改为 `triggerCaption`，本插件未依赖旧类名，无需变更；④ 设置页 focus 轮廓改用仍存在的 `--dsw-focus-ring-color`；⑤ 纯 CSS `longChatRender` 改为只作用顶层 `[data-chat-flow-key]` 并避开过程组 body 与宿主折叠行；⑥ 移除无收益的 `lazyMedia` 与冷归档，保留只读体检与公式缓存。

**0.4.0-rc.1 适配要点。** 依据 GitHub 标签 `dsh-v0.4.0-rc.1`（`a27af8b272`）与 alpha.1 逐包比对，参考上游 `Nwflower/dsh-claude-style` 的兼容提交 `796452d`。① rc.1 在 `ChatNodeSeat` 给未结束 Turn 的 `turn-process` 行写 `data-chat-empty` 并由 `.flowItem[data-chat-empty]` 钉在高度 0：`longChatRender` 的 `content-visibility` 选择器排除这些占位行，过程组 body 与宿主折叠行的恢复规则不变。② rc.1 在 `ConversationRoot` 的 `.root` 声明一批 `--dsh-*: initial`（Chromium 继承自定义属性残留 workaround），并在 `ChatView.module.css` 的 `.column > *` 与 `InputBar.module.css` 的卡片子级/`.dock` 重置 `--dsh-chat-content-width`、`--dsh-composer-card-max-width`：表头表格的 `max-width` 改为显式 `100%`（即 Markdown 盒宽，对旧宿主等价）；Antigravity 读取这两个变量的位置在 `.composerHero` / `.heroWorkspaceRow` 上，不在被重置的层级内。③ rc.1 的 `DisclosureRow` 在指针点击（`event.detail > 0`）且行内存在未折叠选区时不再触发折叠；本插件 `84-fold.js` 在 document 捕获阶段先于宿主执行，因此镜像同一判断，命中时直接返回，不 `preventDefault`、不起高度动画。④ rc.1 的 `InputBar` 新增 `.attachments` 与 `.model` 两个 `display: contents` 包装及 `data-composer-session`，`.row[data-model-compact]` 的紧凑变量改挂到 `.model`：底栏皮肤从插槽锚点与卡片直接子行出发，仍命中；排序 `order` 规则与模型菜单未受影响。⑤ rc.1 的 `focus.css` 把指针焦点环抑制改为按聚焦控件上的 `data-dsh-pointer-focus`（`html body [data-dsh-pointer-focus]:focus-visible:not(:read-write)`），特异性高于插件设置页的 `.dsh-motion-settings-switch:focus-visible` 且插件使用 `--dsw-focus-ring-color` 主题 token，指针点击时由宿主统一抑制，插件不另写规则。⑥ `use-chat-scroll` 把 `data-conversation-overscroll` / `data-conversation-scroll-anchor` 从对话根 div 移到滚动口本身，`data-chat-steering-batch` 从消息气泡移到行节点；插件只读 `[data-conversation-scroll]` 与未变化的标记。⑦ 其余核对无破坏：`ChatView` 的 `data-chat-motion` 条件、`toBottomSlot` 位置、`RunningStatus` 的 `data-chat-running` / `data-holding` / `data-shimmer-text`、`MarkdownText` / `CodeBlock` 根类名、`katex.tsx`、`ModelSelect`、`sessions.binding`、`settings.section`、`clientModules.fetchBundle`、`connection.fetch.register` 均与 alpha.1 一致；`session-search-sqlite` 只写缓存目录。rc.1 适配本身不依赖上游自 `092f0e6` 以来的 `chat-wait` / `scroll-owner` / `stylesheet` 重构（`ba6d921`、`5c4e202`、`fb235e8` 等）；其中适用于本插件的修复随后另行同步，见下段。


**0.4.0-rc.2 适配要点。** 依据 GitHub 标签 `dsh-v0.4.0-rc.2`（`29eacede0b60`，相对 rc.1 共 27 个提交）逐文件比对客户端核心，参考 rc.2 新增的 `docs/core-guidelines/frontend.md` F.2「Limit style recalculation to what the interaction changes」。rc.2 只改 14 个客户端核心源文件：`--dsh-frame-leading-clearance` 收窄到 frame 与标题行（并对侧栏、右栏、底栏、浮层等重置），Windows 标题栏样式从 html 属性改为 `SidebarRoot` 的模块类、`html[data-windows-sidebar-collapsed]` 只给独立菜单宿主留偏移；`ui-sidebar-right` 新增 `data-sidebar-right-split` 且单栏面板的滑出距离改为 100%；`turn-tail` 的「可分支」门槛改为只要有最终文本答复且不是 `interrupted`，`MessageIconActions` 只改注释；`ui-chat` 的 `ChatView.module.css` 为 `[data-inbox-admitting]` 等新增相邻间距规则。本插件不读取这些变量、Windows 属性或侧栏面板标记，`ChatFlow` / `ChatNodeSeat` 的 flow 标记（`data-chat-flow-key`、`data-chat-empty`、`data-chat-motion`、`data-chat-running`）与 `DisclosureRow` 的 `data-disclosure-row` / `aria-expanded` 均未变；模型位、附件位、底栏 `card + dock`、`renderTexToReact` 锚点、`settings.section`、`sessions.binding`、`clientModules.fetchBundle`、`connection.fetch.register` 均未变。无需改选择器或宿主接口，补充 `scripts/check-rc2.mjs` 契约断言。

**0.4.0-rc.2 与 0.4.1-alpha.1 收益复审（2026-12-29）。** 0.4.1-alpha.1（`c66d0951286d`，相对 rc.2 约 329 个提交）的客户端核心仍是 Cordis 内部调整（`fiber.isReady` / `ctx.use`）、视觉 token（圆角改为缩放变量、Markdown 链接/列表/行内代码排版）、失败诊断展开、inbox admitting 拆层与 DisclosureRow 的空白点击区（`data-blank-expands`）；`ui-chat` / `ui-conversation` / `ui-primitives` / `ui-theme` / `ui-model-selection` 里本插件读取的 DOM 属性、槽位锚点、类名前缀与服务方法全部保留。新增的 `data-inbox-admitting` 只用于宿主投影的 admitting 行，本地提交仍带 `data-submission-echo`（`PendingSubmissionBubble` 的局部回声在 admitting 阶段保留 `echo`），`data-chat-steering-batch` 同时留在 flow 行（`ChatNodeSeat`）与用户行（`MessageItem`），本插件按本地回声与 flow 行工作，不受影响。`ChatFlow` 在 0.4.1-alpha.1 改为仅在 `RunningStatus` 有可见内容或输入时渲染运行行，先出现时再挂载——等待行以 `observeMatches('[data-chat-running]')` 发现运行行，无需改动。收益复审结论：保留 `longChatRender`（宿主仍无 transcript 虚拟化/离屏跳过，纯 CSS 规则无 JS 观察器）、流式 compact Markdown 的 `contain: layout`（宿主没有同等 containment 规则，隔离流式重排）、公式渲染缓存（rc.2 / 0.4.1-alpha.1 的 `katex.tsx` 与 `renderTexToReact` 未变，bundle 路由仍为 `/plugins/.../client.js`）、滚动容器替换后的尾部恢复、只读体检、Claude 字体与 Antigravity 底栏外观（纯 CSS）。移除三项负优化：`rippleBackground` 整个模块（全屏 WebGL2 画布、每半秒重排字符、持续 rAF、尺寸/可见性/主题观察者与 `backdrop-filter: blur(3px)` 全对话区遮罩——在 0.4.1-alpha.1 收窄 restyle 范围的方向上成本最高且与动效无关；删除 `vendor/src/features/home-ripple/`、`installRipple` 导出、`build-vendor.mjs` 的目录读取、偏好默认值、安装器与设置页开关）；表格 `:has()` 的 JS 标记与 document MutationObserver（回到原生 `table:has(thead)`）；composer `contain: style`（不隔离布局回流，无收益）。`engines.dsh` 维持 `>=0.3.0-alpha.1 <0.5.0`，已覆盖 `0.4.0-rc.2` 与 `0.4.1-alpha.1`；版本号保持 `0.4.0-ci`。本机实机仍为 DSH 0.4.0-alpha.1，rc.2 与 0.4.1-alpha.1 均为源码对照 + 离线夹具/契约检查。

**上游 12-25 修复同步（2026-12-27，上游 master `252effb`）。** 逐条评估后迁入：① `ba6d9210` 等待行归属与吸附——`chat-wait.ts` 用 `OwnershipWatch` 让每个运行行监听所在 flow 槽，内容调序、隐藏/显示或属性变化时清掉 `watch.verdict` 并在同一批重判；`write()` 每拍清 verdict 以覆盖纯 CSS/动画/媒体查询造成的可见性变化；不再按结构形状缓存一秒（移除 `tailVerdicts` / `foreignVerdicts` / `shapeOf` / `tailOf` / `foreignLineOwns`）。`running-owner.ts` 要求替换文案 `textContent.trim() !== ''`，未带本插件标记的宿主 words 直接按 `!checkVisibility` 判定，带标记时移除→探测→`finally` 恢复。保留本地 rc.3/rc.4 的 `markRunningParts`、`hostParts` 与内联 `release`。② `68b7182f` loader 20×20（CSS 与 `corner-dots-player.ts` 的 `LOADER_SIZE`），`activityChoice` 在 `newest === 'tool-call'` 时用 `default` 状态。③ `8f1122da` 折叠收起期间只把落在折叠控件上的点击排入 `queued` 并延后重放，链接、复制等其它点击不拦截、不重放；`foldControlAt` 与 rc.1 选区保护都排在 `shutting` 判断之前。④ `422fcd58` 发送快照收窄——`findComposerInput(scope)` 按按下的 composer 卡片取输入框，Enter 仅在 `[data-composer-input]` 内触发，点击仍按宿主 `button[class*="_primary"]` 但排除含 `:scope > svg > rect` 的停止键（rc.1 给独立停止按钮也加了 `_primary`），绘制面即卡片时复用 `box` 不再重复测量。未搬上游 `collect()`/`rectOf()` 重构。⑤ engine 的 `a4994172` + `3af9a5da` + `5a744f7c`——`vendor/src/engine/bus.ts`、`match-plan.ts` 取上游 master 版本并新增 `selector-features.ts`：选择器依赖提取按 seat/marker 统一、混合大小写属性不索引而交给 `Element.matches`、`partTokens` 要求双引号词元、`recordMatch` 导出；订阅改为单个插入有序 Set，观察选项按 target 原地更新并用 `takePendingMutations` 保留未送达记录，合并选择器注册与批次分发。本地精简 `host-seats.ts` 只用 `observeMatches` / `subscribeMutations`，无需改动。未迁入：`35cdb911` 揭示容量统一（本地自研揭示引擎故意保留 `CHAT_REVEAL_BURST_LIMIT=10000` / `ACTIVE_LIMIT=12000` 与 `pendingRuns` 队列，把超大到达切到队列容量而非整批放弃，方向相反）；`5c4e2021` scroll-owner 重构（本地已拆为 `engine/scroll/*` 模块化实现，功能等价，纯重构）；`fb235e85` stylesheet/sheet-rewrite 本插件未 vendor；`fd5e8012` 插件扩展 API、`565a62c6` 删未用导出、`dc536c9a` 清理导出、`7e036d44` page-scale（依赖未 vendor 的 scaled-layer）、`537b8992` scheduler（本地已裁剪）、`04787bf5` host-services（本地精简无相关绑定）以及主题/品牌/模型/吉祥物/通知/数据刷新类提交不适用。

**上游 12-28/29 兼容修复同步（2026-12-30，上游 master `972d02a4`）。** 上游自 `252effb` 起 15 个提交，逐条按已移植特性筛选；可迁入均来自 `a9743d02`（适配 0.4.0-rc.2 与 0.4.1-alpha.1）：① `chat-wait.css` 给 `.dsh-claude-chat-wait-dot` 的 `border-radius: 50%` 补 `corner-shape: round`，因为 0.4.1-alpha.1 宿主在 `@supports (corner-shape: superellipse(1.5))` 下对 `*`、`::before`、`::after` 全局声明 `corner-shape`，满圆会被拉成超椭圆；② 本插件 `src/84-fold.js` 的 `rollShut` 关闭确认在 `!body.isConnected` 之外接受 `body.hasAttribute('hidden')`，与上游 `fold-glide.ts` 同义，避免宿主保留已隐藏 body 时确认循环等到超时；③ `src/85-md-theme.js` 行内代码内边距按上游 `typography.css` 改为 `1px 4px`；④ `vendor/src/contracts/dom.ts` 新增 `INBOX_ADMITTING_SELECTOR = '[data-inbox-admitting]'` 并写入 `engine/chat-dom.ts` 的 `CHAT_READER_MESSAGE_ROW_SELECTOR`（与 pending steering、submission echo 并列；本插件当前的消息折叠/发送仍按本地回声与 flow 行工作）。另外，本插件自己的满圆控件（设置页开关轨道与圆钮、Antigravity 发送/停止按钮）同步补 `corner-shape: round`，使外观在 0.4.1-alpha.1 上保持圆形。未迁入：`225272b7` composer-markdown 草稿保持（未移植该功能）、`479f0fbe` header-band、`04028867` effort 档位色、`972d02a4` session-panel 文件输出追踪（均未移植）；`a9743d02` 的品牌/权限/消息操作/sodium/进程列/主题其余规则与数据刷新、发布、CI 提交不适用。
**Markdown 主题暂关（2026-12-31）。** `src/85-md-theme.js` 把规则拆为 `MD_CODE_THEME` 与 `MD_TABLE_THEME`，分别由 `MARKDOWN_CODE_THEME_ENABLED = false` 与 `MARKDOWN_TABLE_THEME_ENABLED = false` 控制拼接到 `MD_THEME`；两者均关闭时 `MD_THEME` 为空字符串，`mountMarkdownTheme()` 直接返回空清理函数，不向文档注入 `style#dsh-motion-md-theme`。当前代码围栏、行内代码 chip 与表格边框、宽度约束、单元格左右留白、表头底色、`--dsh-claude-inline-code-*` / `--dsh-claude-table-head` 变量均不生效，规则原样保留；将对应开关改回 `true` 并重新构建即可恢复。测试校验两个开关均为 false、挂载文本为空且两套规则仍完整保留，同时原生 `table:has(thead)` 规则未引入 JS 标记。

**DSH 0.4.1-alpha.2 适配（2027-01-01，上游标签 `dsh-v0.4.1-alpha.2`，`361c7c02f1cdfd9afb63042cbbdf7f909d127754`）。** 相对 alpha.1 的客户端变化中，与本插件相关的有三处：① `ui-conversation` 的 `InputBar` 把 `[data-input-scroll]` 收进新的 `.draft` 包裹层，并在卡片上加 `data-composer-expandable` / `data-composer-expanded` 与展开/收起按钮；展开态普通 Enter 只插入换行，不再提交。`src/80-send-snapshot.js` 的 `snapshotComposer` 按上游 `bdc47849` 改为 `pathWithin(card, scroll)` 索引路径解析并用 `chatSendElementAt(clone, scrollPath)` 取克隆滚动容器，同时钉住克隆草稿区的实测高度（`height` / `min-height:0` / `max-height:none`），避免 hero 状态 `.hero .input` 的最小高度丢失；`82-send-morph.js` 仍恢复长草稿滚动位置。`83-send-flight.js` 的 Enter 捕获在 `data-composer-expanded` 卡片上跳过，发送按钮仍正常捕获。`99-antigravity-composer.js` 对 `[data-composer-card][data-composer-expandable]` 的输入与占位符保留 32px 右侧留白，按上游 `093c14bb` 让附件条右侧避让 `--dsh-composer-attachment-clearance`，并按 `bdc47849` 给卡片加 `flex: 0 1 auto` 防止 alpha.2 的 `flex: 1 1 auto` 把卡片撑满 hero 列。② `ui-primitives` 的 `UserMessageBubble` 为纯文本消息启用 fitted bubble：外层 `[data-message-bubble]` 只负责裁剪，背景与内边距移到内层 `.lines`，并可带 `translateX` 偏移；`ChatView` 用 `UserMessageBubble.Group` 提供 React context，不增加 DOM 层级。发送形态新增 `chatSendBubblePaint` / `chatSendPaintX`：外层继续提供落点几何与 `data-message-bubble` 身份，背景、内边距、行高文本探针与克隆文字改取实际绘制面；`maxContentWidthOf` 与 `chatSendTextWindows` 同步接收绘制面参数。③ `ui-chat` 的 `flow-motion` 把 `held` 扩为 `batch || driver() !== null`，`use-chat-viewport` 在宿主折叠期间给 composer 加 `data-input-fold`；本插件仍只按 `[data-chat-motion]` 让位，不读取这两个新状态。其余变化：`ui-tool` 的 `headerAccessory` 缩略图位于 `DisclosureRow` 的折叠触发区之外，`foldControlAt` 不会把它当作折叠控件；`ui-workspace` 的删除会话/导航、`ui-primitives` 的 Markdown 图片排版改动不在本插件读取范围，Markdown 代码块/表格规则未变，且主题仍由两个开关暂时关闭。新增 `scripts/check-alpha2.mjs`（13 项）并接入 `npm run verify`。
风险与边界：`content-visibility: auto` 的占位初值在首次滚入离屏内容时由浏览器立即排版修正；公式缓存依赖宿主 bundle 锚点匹配，不匹配时原样返回、不加缓存。
