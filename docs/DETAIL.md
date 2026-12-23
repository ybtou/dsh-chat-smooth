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

DeepSeekRuntime `>=0.3.0-alpha.1 <0.4.0-0`，已在 **0.3.0-rc.3、0.3.0-rc.4 与 0.3.0-rc.5** 的宿主 DOM、`sessions.list` 与 `SessionEventStream` 上核对并适配（rc.5 以 GitHub 标签 `dsh-v0.3.0-rc.5` 的源码为准）；Chromium 内核（`::highlight()`、`@starting-style`、`content-visibility`、`checkVisibility`）。安装后需要重新组合该行（禁用再启用，或刷新页面）。

## 长对话性能助手（适配 DSH 0.3.0-rc.3 / rc.4 / rc.5）

两项独立于动效、默认开启的助手，各有自己的开关：

- **长对话省渲染** `longChatRender`：按 dsh-scroll-boost 的做法重写。聊天列顶层行 ≥24 条时，给每一行写入实测的内容盒高度（`contain-intrinsic-block-size: auto <N>px` 字面量，另有 `--dsh-motion-row-h` 供诊断），CSS 用 `content-visibility: auto` 让离屏行跳过布局与绘制；高度按 `data-chat-flow-key` + 宽度桶缓存在 localStorage（上限 4000 行），列宽变化时解除钉高、延迟重测，ResizeObserver 只读 `contentRect` 校正。长思考正文按直接块跳过，PTC 过程组按 step 跳过，已落定代码块的 `pre` 单独分块（均用实测高度）；流式中的思考正文不钉高，只由样式给 `contain: layout`。canvas/iframe/视频、编辑器、终端、`aria-live`、可编辑区、sticky/fixed 行不跳过。轨迹表仅在检测到未虚拟化时启用静态 `td:last-child` 规则。不启用 `will-change: scroll-position`（会改文字抗锯齿），不猜第三方容器。
- **会话列表节流** `sessionListGate`：包一层 `sessions.list` 的 `set` / `getSnapshot`。`ids`、`phase`、`byId` 的可见字段（忽略 `projectionValues`）变化立即发布；只有投影值变化时最多攒 1 秒再 flush 一次。卸载时恢复原方法。

`:has()` 消除：表格主题的 `table:has(thead)` 改为 `table[data-dsh-motion-has-thead]`，由 `85-md-theme.js` 的 MutationObserver 在表格出现时维护（参考 dsh-plugin-polish 的 parentState 思路）；composer 卡片采用它的 `contain: style`（不用 layout/paint，避免 fixed 浮层的包含块变化）。

开关可用 `__DSH_CHAT_SMOOTH__.set({ longChatRender: false })`、`set({ sessionListGate: false })` 关闭；`__DSH_CHAT_SMOOTH__.extras()` 返回当前生效的助手。

今天两次提交的优化被另外两个测试开关门控：`testPerfBoost` 对应 `9416233`（会话列表节流迁移），`testRenderPerf` 对应 `aa84736`（逐行高度缓存、内容可见性分块、`:has()` 替换与 composer `contain: style`）。二者默认开启，关闭时对应优化完全停住，方便单独 A/B 和回退；设置页会说明另一个开关因此不生效。

另有两个从社区性能插件移植并针对 0.3.0-rc.3 / rc.4 适配的实验开关（默认开启），同类的子优化合并为一个开关：

- **媒体按需加载** `testLazyMedia`（助手名 `lazyMedia`）：只处理聊天列里的 `img` / `video`。图片补 `loading=lazy`、`decoding=async`，视频补 `preload=metadata`；已由宿主或读者设置过的属性一律不覆盖（`eager` 仍 `eager`）。页面切到后台时暂停聊天列里正在播放的视频。每个被改写的属性先记录原值，关闭开关或卸载时按原样恢复（原本没有就移除）。来源：dsh-qingzhou M6 + dsh-perf-doctor lazyMedia。
- **后台休眠** `testBackgroundSleep`（助手名 `backgroundSleep`）：页面隐藏时在 `<html>` 写 `data-dsh-motion-parked`，样式暂停本插件的全部动画与过渡；隐藏满 45 秒后进入深睡（`data-dsh-motion-sleep`）：清空 `performance` 的 resource timing 条目，并停用长对话省渲染的观察器与定时器（内部 `deepAsleep` 状态门控 `longChatRender`）。页面可见时立即唤醒并重新挂上长对话扫描；关闭开关或卸载时也会唤醒它停掉的东西。来源：dsh-qingzhou deep sleep + dsh-perf-doctor pauseHidden。

另有三个从社区插件迁入的实验开关（默认开启）：

- **宿主样式失效修补** `cssDefuse`（来自 dsh-perf-freeze 0.3.0）：挂载时扫描 `document.styleSheets`，按 `data-path` 与 selector 形状改写三条会把 class 切换放大成整棵聊天树样式重算的宿主规则：theme `FontSettingsGroup` 的 `:nth-child(2) > :last-child`、settings-general `GeneralSection` 的 `:has(...)` 规则、第三方 `ds-harness-remote` 的 `.dshRemoteServiceAddress:has(form) > span`。只改 CSSOM 的 `selectorText`，`MutationObserver` 跟踪后续插入的样式，卸载时恢复原值；匹配不到就 no-op。代价是设置页最后一项可能多一条发丝底边。
- **轻量护航离屏** `lightGuardCss`（来自 dsh-light-guard 0.10.1）：注入 `[data-chat-turn]` 与 `[data-step-process]` 的 `content-visibility:auto`（占位 120px / 48px），并排除 `[hidden]` 祖先、已有 `[data-dsh-motion-row]` 的行及其后代；长对话助手未标记的行和步骤组才由它兜底。
- **流窗口裁剪** `streamTrim`（来自 dsh-light-guard 0.10.1）：包一层 `SessionEventStream.follow` / `readPage`，把首次请求钳到最多 100 条（`turnWindow.minMessages` 20、`minTurns` 1），并在前端内存中把超大的 `request/header.tools`（>120000 字符）、工具输出（>49152 字符）、工具调用参数（>16384 字符）折叠显示。原始日志与模型上下文不变；若检测到 `dsh-lag-guard` 或 `dsh-light-guard` 已打补丁则让位，卸载时恢复原方法。

**全局 Claude 字体** `claudeFont`（默认开启，来自 nwflower/dsh-claude-style）：界面用 Claude 无衬线栈（`--dsw-font-family`），对话正文用衬线栈（`--dsh-claude-font-prose`），代码用等宽栈（`--ds-font-family-code` / `--dsh-claude-font-code`），全局标题用衬线栈。随包分发 Inter、Noto Serif（含西里尔字形）与 JetBrains Mono 的 OFL 近似字体，经宿主 `/api/dsh-chat-smooth/fonts/<file>` 提供；Anthropic Sans / Serif / Mono 不随包分发，只有读者把文件放进 `$DSH_HOME/dsh-claude-style/fonts/`（或 `$DSH_HOME/dsh-chat-smooth/fonts/`）时，`/api/dsh-chat-smooth/webfonts` 才报告，浏览器再声明对应 `@font-face`。

**Antigravity 底栏输入框外观** `antigravityComposer`（默认开启，来自 DawnFz/dsh-antigravity-theme v1.0.10）：只搬上游底栏输入框的几何与控件——18px 双线托底卡片、欢迎页底部托盘与工作区行、36px 圆角附件条与浮动删除钮、工具栏顺序、黑白反色发送键和珊瑚红停止键，并适配 rc.4 的模型选择器与模型菜单；模型菜单的根、模型列表与推理等级三层面版统一以触发器左缘对齐并共用底部向上锚点，宽度交给宿主（根 240px）。它不带主题其余界面，也不锁死浅／深配色：表面、边框、阴影、焦点环、按钮对比、禁用与错误色全部使用宿主 `--dsw-alias-*`、`--dsw-elevation-*`、`--dsw-focus-ring-color` token，随 DSH 主题变化。规则限定在带 `data-dsh-motion-ag-composer` 标记的页面，不作用嵌入式会话，关闭即移除 `<style id="dsh-chat-smooth-ag-composer">` 与 body 标记。它是外观而非动效，不受「减少动态效果」停用，仅在该系统偏好下取消自身过渡。

**水波纹字符背景** `rippleBackground`（默认开启，来自 nwflower/dsh-claude-style v0.23.4 的 `home-ripple`）：把代码字体的数字与字母铺成字符网格，在漂移云层下每半秒换一批字符；在页面上按下鼠标或触摸，从落点向外荡开阻尼波动方程驱动的波纹，波前把字符染成链接蓝、波后留灰色余辉。上游只挂在新会话页，本插件挂到可见的主对话内容容器，因此新会话页与正在对话的页面都会生效，嵌入式会话不挂载。画布在内容之下且不拦截指针，颜色用 `--dsw-alias-label-secondary` / `--dsw-alias-link`，字体优先 `--dsh-claude-font-code`。画布与内容之间有一层磨砂模糊层：`backdrop-filter: blur(3px)` 加 20% `--dsw-alias-bg-base` 底色，保护正文可读性；减少动态效果时背景静止、不响应点击水波，页面隐藏时暂停计时，关闭开关会移除画布、模糊层与标记。

**公式渲染缓存**（宿主侧，始终启用，来自 wendou-chen/dsh-render-perf v0.1.0）：在 `clientModules.fetchBundle` 的内存响应中为 rc.3 / rc.4 / rc.5 的 `renderTexToReact` 加缓存，键为 `(displayMode, LaTeX)`，命中时复用已构建的 React 元素数组，跳过 KaTeX 编译、`DOMParser` 解析和节点映射，LRU 上限 20000。补丁只改送往浏览器的响应，不改磁盘；锚点不匹配时原样返回，卸载时恢复原方法；统计见 `globalThis.__DSH_MOTION_MATH_CACHE__`。更新后需硬刷新一次，避免浏览器继续使用旧的不可变组合包缓存。

**侧栏悬停预览拦截** `hoverPreviewGuard`（默认开启，来自 liyolin/dsh-we-scroll-guard v0.2.0）：在捕获阶段拦截侧栏 `[data-row-key]` 行的 `pointerover`，阻止 rc.3 / rc.4 / rc.5 的 HoverCard 预览打开及后续反复几何测量；触摸、输入框与可编辑区放行，点击、键盘聚焦与 CSS `:hover` 保留。关闭开关或卸载即恢复预览。

设置页下方新增「性能维护」区，全部按需执行、无后台轮询：

- **立即体检**：GET `/api/dsh-chat-smooth/scan`，只读扫描 `$DSH_HOME/sessions`、`storages`、大附件目录、当前 profile 的重型 bundle 与 SQLite 信号，返回会话数/体积、存储文件数/体积、Top 大文件与告警，并附带 Host RSS/堆与运行时长。
- **冷归档**：POST `/api/dsh-chat-smooth/archive/preview` 预览（默认 30 天、排除 10 分钟内活跃会话与子代理），`/archive/run` 把选中的会话目录从 `sessions/<workspace>/<sessionId>` 移到 `sessions-archive/<workspace>/<sessionId>`，同时移动 `session_projcache` 并在 `storages/dsh-chat-smooth/archive-index.json` 记账；只移动不删除。
- **已归档与还原**：GET `/api/dsh-chat-smooth/archive/list` 按标题搜索；POST `/api/dsh-chat-smooth/archive/restore` 原位移回并恢复投影缓存。宿主注册 `workspaceRegistry` 时同步 detach/attach，客户端在成功后调用 `sessions.refresh()` 刷新侧栏。
- 路由前缀 `/api/dsh-chat-smooth/`，沿用宿主 `connection.fetch.register` 的鉴权与 disposer；宿主代码在 `lib/`，客户端面板在 `src/97-maintenance.js`。

七个实验开关（`testPerfBoost`、`testRenderPerf`、`testLazyMedia`、`testBackgroundSleep`、`cssDefuse`、`lightGuardCss`、`streamTrim`）默认开启；关闭任一项后对应优化完全停住，便于单独 A/B 和回退。外观组 `claudeFont`、`antigravityComposer`、`rippleBackground` 与性能组的 `hoverPreviewGuard` 默认开启，不属于实验组；`antigravityComposer` 关闭后立即移除样式与 body 标记，`claudeFont` 关闭后移除字体样式与标记，`rippleBackground` 关闭后移除画布、模糊层与标记，`hoverPreviewGuard` 关闭后摘除悬停监听。公式渲染缓存由宿主半边接管，无客户端开关，宿主卸载时恢复资源方法。设置页位于「对话动效」，改动先进入草稿，点「保存设置」后请刷新界面生效。

**rc.3 适配要点。** ① rc.3 的思考摘要（ReasoningRow 的 `.summary`）也带 `data-streaming`，且运行行/摘要里的 TextShimmer 会在真实文字旁渲染一份 `inert`、`aria-hidden` 的装饰副本；逐字符淡入只以最外层 `data-streaming` 容器建索引并跳过隐藏/惰性副本，否则同一段文字会被索引两次。② rc.3 在「下次发送时收起」下由宿主用 `[data-chat-motion]` 自行驱动折叠过渡：列上整段运行期带空 `data-chat-motion` 作用域，正在折叠/揭示的行自己带 `data-chat-motion="collapse"|"reveal"`。逐行钉高与成员行淡入/行离场只对后者让位，属性移出后再重新钉高；空作用域不会关掉助手。③ rc.3 的运行行结构是 `row > span.runningContent > (span.runningIcon 鲸尾, TextShimmer)`，不再产出上游等待行样式读取的 `data-dsh-claude-part` 词元；等待行由脚本在该容器与鲸尾上临时补 `running-content` / `running-icon` 并在释放时精确还原原值。

**rc.4 适配要点。** rc.4 只有一处行为变更触及本插件：`bash` 的执行与回放允许调用省略 `description`（模型 schema 仍要求它），宿主终端卡片改为在缺失时以命令为标题。等待行的 `precise` 文案（`vendor/src/features/chat-wait/turn-activity.ts`）因此改为：有 `description` 仍优先用它并把首字母大写；缺失或为空白时对 `bash` / `pwsh` 回退到 `command` 首行、压缩空白并保留命令原大小写；非 shell 工具、`preparing` 阶段或连命令也没有的调用仍不读出细节。两版的运行行结构、`data-*` DOM 契约、设置/插槽接口、client-modules 清单与 `SessionEventStream` 运行时形状一致。

**rc.5 适配要点。** rc.5 让 `pwsh` 在执行期也接受省略 `description`（模型 schema 仍列为必填）；等待行继续用 `command` 首行作为精确文案，`pwsh` 调用还会把 loader 选到 `code` 状态。rc.5 让超时后转入后台任务的前台 shell 结果保持通用终端展示，这属于宿主工具卡片逻辑，本插件只读调用参数与运行状态，不需要改读取路径。宿主布局、插槽、client-modules 与 `SessionEventStream` 接口相对 rc.4 未变。

风险与边界：首次标记长列表时要在空闲分片里读一次布局，极长列表会分批完成；快速滚动时离屏行可能空白一瞬再补上；代码块 `pre` 的高度要等宿主的高亮完成后再由 ResizeObserver 校正；侧栏 token 数字最多晚 1 秒更新。
