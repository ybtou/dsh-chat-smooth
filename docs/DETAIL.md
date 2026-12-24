# 对话动效 / Chat motion

给 DeepSeekRuntime 对话区加上六项动效：消息从输入框飞出、流式跟随平滑、逐字符淡入、等待行、行进场退场淡入淡出、跟随光标。

其中等待行、行淡入淡出与光标三项移植自 [dsh-smooth-chat](https://github.com/ybtou/dsh-smooth-chat)（MIT，见 `vendor/NOTICE.md`），源码在 `vendor/src/`；其余三项是本包自己的实现。两套代码共用本包的页面标记、开关表与卸载路径。

## 它做什么

| 动效 | 表现 | 触发 |
| --- | --- | --- |
| 消息飞入 | 按下发送后，整张输入卡的副本从原位飞到消息行的位置，形变、落位、交叉淡出，真实行接手 | Enter 或点击输入卡内的按钮；抓不到起点或两端不同屏则不飞 |
| 原地生长 | 消息行就在落点长出来（另一种入口，与飞入二选一） | 同上 |
| 流式跟随 | 流式输出时消息列被宿主顶上去的那一段，改为合成层位移回位；位移走亚步进弹簧（`k=260, c=32`），新增长只叠加不重启，长任务按 32 ms 钳位后分帧偿还 | 内容正在流式且宿主声明在跟随尾部 |
| 逐字符淡入 | 新到的字以低不透明度出现，在 240 ms 内升到本身颜色；块与块之间的间隔由积压决定（`90 + backlog^1.25 × 0.85` cps），大段到达按积压时间摊开而不是一次点亮。到达节奏改取 1.5s 滑动窗口，保留约 0.55s 队列缓冲（近期间隔更长时最多升到 1.2s），低于一字符／帧时按小数额度推进，短停顿按原节奏消耗缓冲，队列排空后重置帧预算 | 流式答案里新增的字符 |
| 等待行 | 运行中那一行重画：六态 corner-dots loader、按宿主快照写的状态文案、秒计时、超时徽章、扫光带，并用 sticky 钉在滚动口底部，内容长高时不被推走 | 有运行中的回合 |
| 行淡入淡出 | 进程块、工具行到达时淡入；宿主卸载的行先淡出再让出高度，下面的行不跳 | 行进入或离开一个已存在的进程组 |
| 跟随光标 | 输入光标自绘，移动时带过渡；测量失败退回原生光标 | 输入框获得焦点并处于折叠选区 |

折叠行（思考摘要、工具组等 DisclosureRow）的展开与收起同样走高度 glide：缓动为 `ease-out`，时长按可见位移的平方根缩放，最短 120ms、可见位移达到 400px 后保持 200ms 上限；高度动画期间在对话滚动容器上挂 `overflow-anchor: none` 暂停原生滚动锚定。宿主放在聊天列上的空 `data-chat-motion` 只是它自己的作用域，不阻止普通披露行做 glide；只跳过宿主真正以 `collapse`/`reveal` 驱动的行、该作用域内由宿主批次驱动的进程组，以及带 `aria-haspopup` 的弹层。打开途中再次点击从已绘制高度直接起收起动画，不取消仍在播放的展开动画。

等待行的 loader 为 corner-dots 合成动画：六种活动状态（default/search/write/read/code/think）各有预计算的循环关键帧，首次使用时缓存，由浏览器 Web Animations 在合成器播放；状态变化在循环接缝处以 hub 收拢再绽放过渡。系统要求减少动态效果时直接绘制所选状态的静止首帧。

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

DeepSeekRuntime `>=0.3.0-alpha.1 <0.5.0`，已在 **0.3.0-rc.3、0.3.0-rc.4、0.3.0-rc.5 与 0.4.0-alpha.1** 的宿主 DOM、`sessions.list` 与 `SessionEventStream` 上核对并适配（rc.5 以 GitHub 标签 `dsh-v0.3.0-rc.5`、alpha.1 以 `dsh-v0.4.0-alpha.1` 的源码为准）；Chromium 内核（`::highlight()`、`@starting-style`、`content-visibility`、`checkVisibility`）。安装后需要重新组合该行（禁用再启用，或刷新页面）。

## 长对话与性能助手（适配 DSH 0.3.0-rc.3 / rc.4 / rc.5 / 0.4.0-alpha.1）

只保留一个默认开启、不受「减少动态效果」影响的助手：

- **长对话省渲染** `longChatRender`：纯 CSS 离屏省渲染。`body[data-dsh-motion-smooth][data-dsh-motion-render-perf]` 下只为 `[data-chat-flow]` 内的顶层 `[data-chat-flow-key]:not([hidden])` 声明 `content-visibility: auto` 与 `contain-intrinsic-block-size: auto 120px`（`auto` 由浏览器记住上次真实渲染尺寸，无需脚本测量高度、ResizeObserver 或 localStorage 缓存）；过程组 body 内的行及宿主 `data-chat-motion="collapse"|"reveal"` 的行显式恢复 `content-visibility: visible`，避免嵌套占位与折叠冲突；流式中的思考正文只给 `contain: layout`。开关只负责挂/摘 body 上的一个标记，没有任何后台扫描、计时器或观察器。

`lazyMedia` 已在 0.4.0-alpha.1 收益审查中移除：宿主 `ui-primitives` 的 Markdown 图片与 `ImagePreview` 已原生写入 `loading="lazy"` / `decoding="async"`，插件侧仅剩视频 `preload=metadata` 的边缘增量，不值得保留一套 MutationObserver 与防抖扫描。

``:has()` 消除与样式隔离：表格主题统一使用 `table[data-dsh-motion-has-thead]`（由 `85-md-theme.js` 在挂载和表格相关变更时维护），不再随离屏开关切换 `table:has(thead)`；composer 卡片统一 `contain: style`（不用 layout/paint，避免 fixed 浮层的包含块变化）。

开关可用 `__DSH_CHAT_SMOOTH__.set({ longChatRender: false })` 实时切换（立即摘/挂 body 标记），`__DSH_CHAT_SMOOTH__.extras()` 返回当前生效的助手。早期版本的会话列表节流、流窗口裁剪、宿主 CSS 规则改写、后台休眠、侧栏悬停预览拦截与四个 `test*` 实验双门控已移除：它们经实测对聊天渲染收益为零或负收益（例如流窗口裁剪未命中宿主真实 `ev.data` 字段却压缩分页窗口；样式改写扫描全部样式表耗时十余毫秒却只影响设置弹窗并改变分隔线显示），或属拿功能换性能。

**全局 Claude 字体** `claudeFont`（默认开启，来自 nwflower/dsh-claude-style）：界面用 Claude 无衬线栈（`--dsw-font-family`），对话正文用衬线栈（`--dsh-claude-font-prose`），代码用等宽栈（`--ds-font-family-code` / `--dsh-claude-font-code`），全局标题用衬线栈。随包分发 Inter、Noto Serif（含西里尔字形）与 JetBrains Mono 的 OFL 近似字体，经宿主 `/api/dsh-chat-smooth/fonts/<file>` 提供；Anthropic Sans / Serif / Mono 不随包分发，只有读者把文件放进 `$DSH_HOME/dsh-claude-style/fonts/`（或 `$DSH_HOME/dsh-chat-smooth/fonts/`）时，`/api/dsh-chat-smooth/webfonts` 才报告，浏览器再声明对应 `@font-face`。

**Antigravity 底栏输入框外观** `antigravityComposer`（默认开启，来自 DawnFz/dsh-antigravity-theme v1.0.10）：只搬上游底栏输入框的几何与控件——18px 双线托底卡片、欢迎页底部托盘与工作区行、36px 圆角附件条与浮动删除钮、工具栏顺序、黑白反色发送键和珊瑚红停止键，并适配 rc.4 的模型选择器与模型菜单；模型菜单的根、模型列表与推理等级三层面版统一以触发器左缘对齐并共用底部向上锚点，宽度交给宿主（根 240px）。它不带主题其余界面，也不锁死浅／深配色：表面、边框、阴影、焦点环、按钮对比、禁用与错误色全部使用宿主 `--dsw-alias-*`、`--dsw-elevation-*`、`--dsw-focus-ring-color` token，随 DSH 主题变化。规则限定在带 `data-dsh-motion-ag-composer` 标记的页面，不作用嵌入式会话，关闭即移除 `<style id="dsh-chat-smooth-ag-composer">` 与 body 标记。它是外观而非动效，不受「减少动态效果」停用，仅在该系统偏好下取消自身过渡。

**水波纹字符背景** `rippleBackground`（默认开启，来自 nwflower/dsh-claude-style v0.23.4 的 `home-ripple`）：把代码字体的数字与字母铺成字符网格，在漂移云层下每半秒换一批字符；在页面上按下鼠标或触摸，从落点向外荡开阻尼波动方程驱动的波纹，波前把字符染成链接蓝、波后留灰色余辉。上游只挂在新会话页，本插件挂到可见的主对话内容容器，因此新会话页与正在对话的页面都会生效，嵌入式会话不挂载。画布在内容之下且不拦截指针，颜色用 `--dsw-alias-label-secondary` / `--dsw-alias-link`，字体优先 `--dsh-claude-font-code`。画布与内容之间有一层磨砂模糊层：`backdrop-filter: blur(3px)` 加 20% `--dsw-alias-bg-base` 底色，保护正文可读性；减少动态效果时背景静止、不响应点击水波，页面隐藏时暂停计时，关闭开关会移除画布、模糊层与标记。

**公式渲染缓存**（宿主侧，始终启用，来自 wendou-chen/dsh-render-perf v0.1.0）：在 `clientModules.fetchBundle` 的内存响应中为 rc.3 / rc.4 / rc.5 / 0.4.0-alpha.1 的 `renderTexToReact` 加缓存，键为 `(displayMode, LaTeX)`，命中时刷新 LRU 位置并复用已构建的 React 元素数组，跳过 KaTeX 编译、`DOMParser` 解析和节点映射；报错公式（`katex-error` 回退）的结果也进缓存，避免流式半截 LaTeX 反复触发 KaTeX 抛异常。LRU 上限 20000。补丁只改送往浏览器的响应、不改磁盘；补丁结果按源文本缓存并经 `vm.Script` 首次语法编译校验，改写响应带自有 `etag` 和 `immutable` 缓存头、支持 304 条件请求；锚点不匹配时原样返回，卸载时恢复原方法；统计见 `globalThis.__DSH_MOTION_MATH_CACHE__`。更新后需硬刷新一次，避免浏览器继续使用旧的不可变组合包缓存。

设置页下方还有「性能维护」区，全部按需执行、无后台轮询：

- **立即体检**：GET `/api/dsh-chat-smooth/scan`，只读扫描 `$DSH_HOME/sessions`、`storages`、大附件目录、当前 profile 的重型 bundle 与 SQLite 信号，返回会话数/体积、存储文件数/体积、Top 大文件与告警，并附带 Host RSS/堆与运行时长。
冷归档（早期的 `/archive/*` 路由与 `lib/archiver.js`）已在 0.4.0-alpha.1 适配中移除：它只移动目录，不释放磁盘，也不会清理 0.4.0-alpha.1 的 `sessionQuery` 会话索引与 write-behind `session_projcache` 域缓存，与宿主官方归档并存会造成状态漂移。宿主侧现在只注册只读的 `scan` 与字体路由（全部 GET/HEAD），沿用 `connection.fetch.register` 的鉴权与 disposer；宿主代码在 `lib/`，客户端面板在 `src/97-maintenance.js`。

`claudeFont`、`antigravityComposer`、`rippleBackground` 默认开启：关闭后立即移除各自的样式/画布与 body 标记。公式渲染缓存由宿主半边接管，无客户端开关，宿主卸载时恢复资源方法。设置页位于「对话动效」，「性能与无障碍」组只保留 `longChatRender` 与 `reducedMotion` 两项；改动先进入草稿，点「保存设置」后请刷新界面生效（页面句柄 `__DSH_CHAT_SMOOTH__.set` 实时修改同样生效）。

**rc.3 适配要点。** ① rc.3 的思考摘要（ReasoningRow 的 `.summary`）也带 `data-streaming`，且运行行/摘要里的 TextShimmer 会在真实文字旁渲染一份 `inert`、`aria-hidden` 的装饰副本；逐字符淡入只以最外层 `data-streaming` 容器建索引并跳过隐藏/惰性副本，否则同一段文字会被索引两次。② rc.3 在「下次发送时收起」下由宿主用 `[data-chat-motion]` 自行驱动折叠过渡：列上整段运行期带空 `data-chat-motion` 作用域，正在折叠/揭示的行自己带 `data-chat-motion="collapse"|"reveal"`。折叠 glide、成员行淡入/行离场只对后者让位；空作用域不会关掉这些动效。③ rc.3 的运行行结构是 `row > span.runningContent > (span.runningIcon 鲸尾, TextShimmer)`，不再产出上游等待行样式读取的 `data-dsh-claude-part` 词元；等待行由脚本在该容器与鲸尾上临时补 `running-content` / `running-icon` 并在释放时精确还原原值。
**rc.4 适配要点。** rc.4 只有一处行为变更触及本插件：`bash` 的执行与回放允许调用省略 `description`（模型 schema 仍要求它），宿主终端卡片改为在缺失时以命令为标题。等待行的 `precise` 文案（`vendor/src/features/chat-wait/turn-activity.ts`）因此改为：有 `description` 仍优先用它并把首字母大写；缺失或为空白时对 `bash` / `pwsh` 回退到 `command` 首行、压缩空白并保留命令原大小写；非 shell 工具、`preparing` 阶段或连命令也没有的调用仍不读出细节。两版的运行行结构、`data-*` DOM 契约、设置/插槽接口、client-modules 清单与 `SessionEventStream` 运行时形状一致。

**rc.5 适配要点。** rc.5 让 `pwsh` 在执行期也接受省略 `description`（模型 schema 仍列为必填）；等待行继续用 `command` 首行作为精确文案，`pwsh` 调用还会把 loader 选到 `code` 状态。rc.5 让超时后转入后台任务的前台 shell 结果保持通用终端展示，这属于宿主工具卡片逻辑，本插件只读调用参数与运行状态，不需要改读取路径。宿主布局、插槽、client-modules 与 `SessionEventStream` 接口相对 rc.4 未变。

**0.4.0-alpha.1 适配要点。** 依据 GitHub 标签 `dsh-v0.4.0-alpha.1`（`e018ed8`）核对：① 删除 `ChatSnapshot.legacy`（含 `runningCalls`），等待行改为从 `snapshot.nodes.values()` 取 `kind: "tool-call"` 且 `visibility !== "hidden"`、`data.root` 无 `kind` 且 `turn` 为数字的进行中调用，按 `anchorSeq` 排序，同时保留 rc.3~rc.5 的 `legacy.runningCalls` 优先路径；② 40+ `data-*` DOM 属性、`settings.section` 插槽、`clientModules.fetchBundle`、`renderTexToReact`、`workspaceRegistry` 与 `connection.fetch.register` 全部保持；③ 模型菜单的 `triggerEffort` 类名改为 `triggerCaption`，本插件未依赖旧类名，无需变更；④ 设置页 focus 轮廓改用仍存在的 `--dsw-focus-ring-color`；⑤ 纯 CSS `longChatRender` 改为只作用顶层 `[data-chat-flow-key]` 并避开过程组 body 与宿主折叠行；⑥ 移除无收益的 `lazyMedia` 与冷归档，保留只读体检与公式缓存。


风险与边界：`content-visibility: auto` 的占位初值在首次滚入离屏内容时由浏览器立即排版修正；水波纹背景依赖 WebGL2，不可用时自动停用；侧栏 token 数字最多晚 1 秒更新。
