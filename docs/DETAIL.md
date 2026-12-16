# 对话动效 / Chat motion

给 DeepSeekRuntime 对话区加上六项动效：消息从输入框飞出、流式跟随平滑、逐字符淡入、等待行、行进场退场淡入淡出、跟随光标。

其中等待行、行淡入淡出与光标三项移植自 [dsh-smooth-chat](https://github.com/ybtou/dsh-smooth-chat)（MIT，见 `vendor/NOTICE.md`），源码在 `vendor/src/`；其余三项是本包自己的实现。两套代码共用本包的页面标记、开关表与卸载路径。

## 它做什么

| 动效 | 表现 | 触发 |
| --- | --- | --- |
| 消息飞入 | 按下发送后，整张输入卡的副本从原位飞到消息行的位置，形变、落位、交叉淡出，真实行接手 | Enter 或点击输入卡内的按钮；抓不到起点或两端不同屏则不飞 |
| 原地生长 | 消息行就在落点长出来（另一种入口，与飞入二选一） | 同上 |
| 流式跟随 | 流式输出时消息列被宿主顶上去的那一段，改为合成层位移回位；位移走亚步进弹簧（`k=260, c=32`），新增长只叠加不重启，长任务按 32 ms 钳位后分帧偿还 | 内容正在流式且宿主声明在跟随尾部 |
| 逐字符淡入 | 新到的字以低不透明度出现，在 240 ms 内升到本身颜色；块与块之间的间隔由积压决定（`90 + backlog^1.25 × 0.85` cps），大段到达按积压时间摊开而不是一次点亮 | 流式答案里新增的字符 |
| 等待行 | 运行中那一行重画：四套 loader、按宿主快照写的状态文案、秒计时、超时徽章、扫光带，并用 sticky 钉在滚动口底部，内容长高时不被推走 | 有运行中的回合 |
| 行淡入淡出 | 进程块、工具行到达时淡入；宿主卸载的行先淡出再让出高度，下面的行不跳 | 行进入或离开一个已存在的进程组 |
| 跟随光标 | 输入光标自绘，移动时带过渡；测量失败退回原生光标 | 输入框获得焦点并处于折叠选区 |

## 怎么用

装好后默认全开。页面里有一个小句柄可供核对与临时切换：

```js
__DSH_CHAT_SMOOTH__.prefs()               // 当前选择
__DSH_CHAT_SMOOTH__.motions()             // 正在运行的动效名
__DSH_CHAT_SMOOTH__.set({ rowFade: false })
__DSH_CHAT_SMOOTH__.reset()
```

开关名：`messageEnter`、`smoothFollow`、`charFade`、`statusSweep`（等待行）、`caretFollow`、`rowFade`。选择存在 `localStorage` 的 `dsh-chat-smooth:prefs` 里。系统的「减少动态效果」是下限：它开着时，任何动效都不运行，正文照常出现。

移植的三项通过一个桥接读同一份选择（`src/90-install.js` 的 `readVendorPrefs`），页面里不存在第二套开关。

## 边界

- 只改写对话区自身的动效；不接管宿主的渲染、分页、折叠或工具行显示。
- 抓不到输入卡快照、消息行还没有盒子、两端不在同一屏，都不会起飞——宁可没有动效，也不留一个飞不完的替身。
- 每次飞行都有兜底定时器：即使宿主在飞行途中换掉节点，隐藏的行也一定会被放回来。
- 测量失败会把原生光标还回去，绝不留下一个看不见的光标。
- 等待行拿不到宿主的 locale 座位时，宿主的运行行原样保留，不重画。

## 依赖

DeepSeekRuntime `>=0.3.0-alpha.1 <0.4.0-0`，已在 **0.3.0-rc.2** 的宿主 DOM 与 `sessions.list` 上核对并适配；Chromium 内核（`::highlight()`、`@starting-style`、`content-visibility`、`checkVisibility`）。安装后需要重新组合该行（禁用再启用，或刷新页面）。

## 长对话性能助手（适配 DSH 0.3.0-rc.2）

两项独立于动效、默认开启的助手，各有自己的开关：

- **长对话省渲染** `longChatRender`：聊天列顶层行 ≥24 条时给列打 `data-dsh-motion-cv`，CSS 用 `content-visibility: auto` + `contain-intrinsic-size: auto var(--dsh-motion-cv-size)` 让滚出视口的行跳过布局与绘制；占位高度取前 30 行实测平均（下限 48px）。末尾 4 行与 `aria-busy` 行保持渲染，代码块 `pre` 单独按 300px 估算。空闲时每 2.5 秒巡检一次，流式/滚动/长任务时让路。
- **会话列表节流** `sessionListGate`：包一层 `sessions.list` 的 `set` / `getSnapshot`。`ids`、`phase`、`byId` 的可见字段（忽略 `projectionValues`）变化立即发布；只有投影值变化时最多攒 1 秒再 flush 一次。卸载时恢复原方法。

开关可用 `__DSH_CHAT_SMOOTH__.set({ longChatRender: false })`、`__DSH_CHAT_SMOOTH__.set({ sessionListGate: false })` 关闭；`__DSH_CHAT_SMOOTH__.extras()` 返回当前生效的助手。

风险：快速滚动时长列表中被跳过的行可能空白一瞬再补上；侧栏 token 数字最多晚 1 秒更新。
