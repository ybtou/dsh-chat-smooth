# devlog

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
