# devlog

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
