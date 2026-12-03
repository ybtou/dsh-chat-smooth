# 开发日志

每个版本一条记录：这一版改了什么、修了哪个问题、怎么验证的。最新在最前。

## 0.5.2 — 2026-12-03

### 流式批次：一次读、一次写，别在写之后再读

通读 `src/engine/bus/`、`src/engine/scheduler*`、`src/engine/frame.ts`、`src/features/{chat-reveal,row-skip,chat-rise,caret}`、`src/features/{chat-fold,chat-follow,chat-anchor}` 后改的两处，都与「同一件事做了两遍」有关。

- **取色改成先读后写**（新增 `features/chat-reveal/reveal-colour.ts`，`reveal-engine.ts` 里的内联实现搬出去）。原来是每个元素一串：写 `data-dsh-claude-reveal-run` → `getComputedStyle` 读颜色 → 写 `--dsh-claude-run-color`。两次写都让样式失效，中间的读于是每次都重新解析一遍样式；而 `reveal-paint.ts` 在一个宿主重建块的帧里会为几十个 run 依次走这条路。现在 `queue()` 只收集元素，`flush()` 先把这个批次所有形状的颜色读完，再统一写标记与变量：一批一次样式解析，不是每个元素一次。`reveal-diff.ts` 在同步 paint 之前 flush，`reveal-paint.ts` 在写高亮之前 flush，会话切换时 `forget()` 丢掉上一棵树留下的队列。
- **两个到达订阅共用一次行扫描**（`features/row-skip/row-skip.ts` 的 `rowsOf`）。`onCachedArrivals`（beforePaint，给缓存里已有高度的行先打标记）与 `onArrivals`（排队等第一次布局）原本各自对同一批新增子树跑一遍 `querySelectorAll('[data-chat-flow-kind]')`。批次的 additions 本来就是共享对象（`engine/bus/additions.ts`），按它缓存行列表即可，同一批只查一次。

### 量过但没改

合成页上量「交错读写 vs 先读后写」：2409 元素 / 14 条规则时两者都是 0–0.1ms，规则加到 1812 条、元素 2914 个仍是 0–0.1ms（`performance.now()` 精度下不可分辨）。也就是说 Chromium 的样式解析是增量的，这两处改动的收益在于**不再一帧里解析几十次**，不在于单次解析有多贵——单次在合成页上量不出来，真机上的量级要靠宿主那套样式表。行扫描那处的收益是可数的：每批少一半 `querySelectorAll`。

### 规模与验证

137 个源文件 / 11 444 行 / 521 个 export 行；`lib/client.js` 264 873 字节。`tsc --noEmit`、`node --test` 19 例、`scripts/test-dom.mjs` 12 例、`scripts/build.mjs` 7 特性、零引用导出复查 0。

## 0.5.1 — 2026-12-03

### 答案写完的那一帧：不再向上跳一下

「总结输出完之后向上跳一下」出现在答案写完的时刻，正是过程组整批收起的时刻。两处动作把这次收起变成了一帧可见的位移。

- **收起后不再把旧的滚动数字写回去**（`features/chat-fold/process-fold.ts` 的 `afterPress`）。原来按下折叠之后，若位置变了就写回按下前记下的 `scrollTop`（贴底时写 `scrollHeight`）。写旧数字等于把内容变了却不认内容：浏览器的钳底刚把位置按新高度收好，这一笔又把它推回去；读者不在底部时，上方矮了一段、正文却不跟着落，收起就成了正文整体向上跳。现在读的时候连同 `floor = scrollHeight - clientHeight` 一起记下，写的时候按列高差把位置放回新内容里：贴底的读者写到现在的底，其余读者写 `scrollTop + taken` 并夹在 `[0, floorNow]`。内容没变矮（`taken >= 0`）就一个像素都不写。
- **撤回固定高度前，等宿主真的收拢**（`features/chat-fold/glide/wait.ts` 的 `FOLD_SHUT_CONFIRM_FRAMES` 3 → 12）。收起靠 `fill: forwards` 把高度钉在 0，等宿主把这一组换成收起态再撤掉动画。原来只等 3 帧（约 50ms）：答案写完那一帧宿主正忙着换掉整段 markdown，常常收不拢，于是动画先被撤回、组体弹回展开高度，下一帧宿主再把它收起——这一弹一收就是那一跳。窗口放到 12 帧（约 200ms）；这只是退路，收拢照旧由 `settled()` 判定，正常路径一帧就返回。

### 规模与验证

136 个源文件 / 11 382 行 / 519 个 export 行；`lib/client.js` 263 540 → 263 917 字节。`tsc --noEmit`、`tsc -p test --noEmit` 通过；`node --test` 19 例全过；`scripts/test-dom.mjs` 12 例全过；`scripts/build.mjs` 7 个特性；零引用导出复查为 0。

## 0.5.0 — 2026-12-03

### 停顿：把流式路径上两处强制样式解析拿掉

「总结和长文本流式输出时停一下再继续」追到最后一层，是每个流式批次里夹着的强制样式解析：宿主写完一帧的 DOM 之后样式已脏，谁在这时读样式，谁就把整页的样式重算拽进这一批任务。读点只有两处，都在我们自己的代码里。

- **根字号不再每批读一次**（`features/row-skip/row-skip.ts`）。每批到达的行要拼「列宽|根字号」签名判断保留的行高是否还成立，而 `getComputedStyle(document.documentElement).fontSize` 是一次强制样式解析。现在 500ms 内复用上次读到的值（`ROOT_TEXT_TTL_MS`）：界面字号是读者手动改的东西，半秒发现足够。
- **取色按形状缓存，不再每片重读**（`features/chat-reveal/reveal-engine.ts` 的 `createRunColorPublisher`）。原来按元素缓存，而宿主每来一片就把这一块重新渲染、元素换新，缓存于是片片失效、片片重读。现在缓存键是「明暗主题 + 标签 + 类 + 父标签.父类」：同一形状的元素共用一次读。写内联变量前先用内联样式核对，自身或父元素已经有这个颜色就不写——内联样式同样是一次样式失效。

### 量过但不改的两处（附理由）

- **`::highlight` 里用 `currentColor` 代替取色**：不可行。构造两行同色文字，一行规则写 `color-mix(in srgb, currentColor 40%, transparent)`，另一行写死同一个 `rgb(210,40,40)`；截图逐像素统计（判据 `R-G > 20`），`currentColor` 那行 **0 个着色像素**，写死的那行 14 306 像素。Blink 的 highlight 伪元素不把 `currentColor` 解析成宿主元素的颜色，取色读不能整块删。
- **每帧 `clear()` 再 `add()` 全部高亮区间**：实测 13 580 段、8 档高亮重建一次 2.4ms（p90 2.9），按 `CHAT_REVEAL_ACTIVE_LIMIT` 的 2 048 段折算约 0.4ms/帧，与「一次几十毫秒的停顿」不在一个量级，改它不值当。

### 规模与验证

- `src` 136 个文件 / 11 362 行 / 519 个 `export` 行；`lib/client.js` 263 540 字节。
- `tsc --noEmit`、`tsc -p test --noEmit` 通过；`node --import ./test/alias-hook.mjs --test test/` 19/19；`node scripts/test-dom.mjs` 12/12；`node scripts/build.mjs` 7 个特性；零引用导出复查仍为 0。
- 真机停顿是否缩短**未验证**：本版的判据是「流式路径上不再有每批一次的强制样式解析」，需要真实会话里再采一次长任务才谈得上结论。

## 0.4.16 — 2026-12-03

### 性能：把三处每帧白干的活去掉

审计的性能清单有十来条，动手前逐条量了一遍「这行代码一帧真的会跑几次」。只留下真在热路径上的三处，其余附理由不动。

- **摘要计数不再一帧算两遍**（`features/chat-fold/process-summary.ts`）。一次 pass 的读半段为每个进程组算过 `readingOf`（走一遍组内的工具行），写半段的 `flush` 又对着同一批组算了一遍。现在读半段把结果放进 pass 的 `readings` 表，写半段直接取；表里没有的（例如 `queue` 迟到一环带进来的组）仍回落到现算。
- **列内判定的内层循环删掉**（`engine/scheduler/pass.ts` 的 `contentOnlyOf`）。原来对每条记录既查 `record.target` 是否在列内，又遍历 `record.addedNodes` 逐个 `contains`。`addedNodes` 必然是 `target` 的子节点，`target` 在列内则新增节点必在列内——内层循环与它的判据重复，删掉，把这条论证写进注释。
- **升起判据的顺序调整**（`features/chat-rise/chat-rise.ts` 的 `callBlock`）。原来先取 `textContent.trim()` 再查 `[aria-expanded]`；`textContent` 会走完整个新增子树，而大多数新增块一眼就能被选择器排除。现在先 `matches` 再 `querySelector`，两条都不成立才读文本。

### 量过但不改的三处（附理由）

- `caret` 那条「同一个元素读两遍 `getComputedStyle`」：`caretMeasurePlain` 与 `nativeCaretColour` 读的是同一个输入框，但都在同一帧的读相里，第二次命中已算干净的样式缓存；要合并就得把 `CSSStyleDeclaration` 穿过两个模块，换来的时间在中位数以下。
- `reveal-paint` 每帧为每段 `new StaticRange`：段的偏移每帧都在变，`StaticRange` 不可改，只能新建；换成可改的 `Range` 会让页面在每次 DOM 变更后修边界，注释里记着这条取舍（D40 的读相原则）。
- `size-bus` 的 `rebuildAfterHost`：`afterHost: true` 的重建只在 `chat-anchor` 落锚时发生（一次跳转一次），不在每帧路径上。

### 规模与验证

`src` 136 个 `.ts`、11 323 行、519 个 `export` 行；`lib/client.js` 262 768 → **262 829 bytes**（三处都是删逻辑或调顺序，体积基本不动）。`tsc --noEmit` 与 `tsc -p test --noEmit` 通过；`npm test` 19/19；`npm run test:dom` 12/12；`node ..\.debug\audit-dead.mjs` 零引用导出为 0。

## 0.4.15 — 2026-12-03

### 测试：仓里终于有测试了

审计里最重的一条不是死代码，而是「145 个源文件、零测试」：每次改动都靠真机看一眼，回归只能靠人。这一版立起两条通道，并把最该被钉住的曲线从页面里摘出来。

- 两条命令。`npm test` 跑纯函数的 `node --test`；`npm run test:dom` 在真的 Chromium 里跑需要文档的用例（`isConnected`、`compareDocumentPosition`、文本节点），需要 Edge 或 Chrome，路径可用 `EDGE_PATH` 指定。`npm run typecheck` 现在连测试一起检（`tsc --noEmit && tsc -p test --noEmit`）。
- 纯函数摘出来。`engine/spring.ts`（临界阻尼弹簧的 `stepSpring`/`springArrived` 与它的常数）从 `engine/scroll-ease.ts` 独立，后者只留页面相关的东西；`features/chat-reveal/reveal-stagger.ts`（`revealStagger`）从 `reveal-diff.ts` 里那个内联两行公式独立，步长与上限的常数跟着走。两处都不改行为，只改可读的位置。
- `test/spring.test.ts`（6 例）。不越过目标；短距离 167ms 覆盖 95%；速度上限 2400px/s；`springArrived` 的判据；`seconds = 0` 不动。写的时候发现 `scroll-ease.ts` 头注释说的「95% of a short gap in about 170ms」有前提：速度与加速度上限只在 30px 以内不咬合，1200px 的行程 167ms 只走 23%，所以用例把两种行程分开断言。
- `test/reveal-stagger.test.ts`（5 例）。单字符不排；一批的总铺开不超过一个淡入；步长上限 8ms、下限 1ms；字符越多步长越小。
- `test/row-heights.test.ts`（8 例）。`rowHeightKey` 把同一回合的推理行与答案行分开；`createRowHeightCache` 的 LRU（读一下就算最近用过）、非正数与非有限值不缓存、同键覆盖、清空。行元素只要 `getAttribute`，用一个假对象就够，不需要文档。
- `test/dom/reveal.html` + `scripts/test-dom.mjs`（12 例）。`extendRevealSnapshot` 的续接判据必须在真文档里验：7 个续接形状（末尾新段落、块闭合、列表加项、表格加行、嵌套插入、两条插入倒序上报、代理对与空白）要求索引与重新走一遍的结果逐节点同一、拼起来等于容器文本；5 个放弃形状（中间插入、有删除、末尾被改写、插入到更早的兄弟节点）要求返回 null。runner 自己用 esbuild 打包、拉起无头浏览器、说 CDP 读结果、退出时关掉浏览器并删掉临时 profile。
- 依赖与配置。`@types/node` 进 devDependencies（只为测试的类型检查）；`test/tsconfig.json` 单独开 `allowImportingTsExtensions` 与 `types: ["node"]`，`src` 的编译选项不放宽；`test/alias-hook.mjs` 用 `module.registerHooks` 把 `@dsh-chat-smooth/engine/*`、`@dsh-chat-smooth/contracts/*` 解析到 `src/`，与 `scripts/build.mjs` 给 esbuild 的是同一套映射。

规模：`src` 134 个 `.ts` / 11 296 行 → 136 个 / 11 316 行，export 声明 521 → 519（导出面没扩大，两个新模块各自导出它原来内联的东西）。`lib/client.js` 262 721 → 262 768 bytes。

验证：`npm test` 19 例全过；`npm run test:dom` 12 例全过；`npm run typecheck` 两条 tsc 都通过；`node scripts/build.mjs` 通过，7 个特性；零引用导出复查 0。

## 0.4.14 — 2026-12-03

### 重构：engine 层不再装聊天语义

审计里「模块放错了层」那一类。判据：这个函数的名字或选择器只在一种特性里有意义，那它就属于那个特性，不属于公共 engine。

- 进程组 → 回合的批量索引。`engine/host-seats.ts` 里的 `createProcessTurnReader`（按 flow 索引 `PROCESS_GROUP_SELECTOR` 的组与 `TURN_PROCESS_ANSWER_SELECTOR` 的回答行，按回合号归并）只有一个消费者 `chat-fold/process-fold.ts`，名字里每个概念都属于折叠。移进 `process-fold.ts` 作为模块内函数，`engine/host-seats.ts` 的 import 因此少三个选择器常量；`engine/host.ts` 这个 barrel 的导出面随之收窄。
- 气泡的找法。`engine/chat-dom.ts` 的 `userBubble`（先认宿主的 `MESSAGE_BUBBLE_SELECTOR` 标记，没有就广度优先找第一个有背景色的元素）只被 `chat-fold/message-fold.ts` 用，移进该文件。
- 颜色解析。`colorParts`/`colorAlpha` 是 `engine/colour.ts` 里 `resolveColour` 的上层用法（普通 `rgb()` 直接拆，其它形式画一个像素读回来），原来放在 `chat-dom.ts`，移回 `colour.ts` 与它们的底层实现相邻。`chat-dom.ts` 不再 import `./colour`，也不再碰 `MESSAGE_BUBBLE_SELECTOR`；它剩下的是滚动位置、列与行选择器这些真正跨特性的东西。

规模：`src` 134 个 `.ts` / 11 297 行 → 134 个 / 11 296 行，export 声明 523 → 521。`lib/client.js` 262 691 → 262 721 bytes（同一段代码换了位置）。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，7 个特性；逐名 grep 复查零引用导出 0，`createProcessTurnReader`/`userBubble`/`colorAlpha`/`colorParts` 的引用点全部落在新位置（`process-fold.ts`、`message-fold.ts`、`colour.ts`）。

## 0.4.13 — 2026-12-03

### 重构：把只有一个调用方的薄层并回去

审计里「文件数多于概念数」那一类。判据是两条同时成立：整个文件就是一个转发或一个函数，而且只有一个调用方；有独立语义、有自己的状态或文档的模块一律不并。

- 淡入差分的区间计算。`chat-reveal/diff/segments.ts`（23 行，`RevealRange` 与 `addedCharacterRanges`）只有 `reveal-diff.ts` 一个调用方，并进 `diff/match.ts`——同一件事的两半（匹配到的字符、新增的区间）现在在同一份代码里。
- 快照续接。`chat-reveal/reveal-extend.ts` 与 `reveal-text.ts` 里的 `appendRevealSnapshot` 本来就是同一个判据的两份实现，差别只在「没有插入、只有尾文本增长」这一种形状要不要认。合成一个 `extendRevealSnapshot`：`records` 为空或尾文本没有以原样开头就返回 null，有 `removedNodes` 返回 null，无插入时直接返回更新后的索引（不要求 `isConnected`，与原来的 `appendRevealSnapshot` 一致），有插入时要求尾部节点与每个新增节点都 `isConnected` 且文档序在后。`reveal-diff.ts` 因此从「两次调用取先成功的那次」变成一次调用，`reused === null` 才走整树重建。
- 折叠滚动。`chat-fold/glide/roll.ts`（12 行 `foldRoll`）与 `glide/selectors.ts`（6 行再导出）并进 `fold-glide.ts`：`FOLD_POPUP_SELECTOR`、`FOLD_INTENT_TTL_MS`、`foldRoll` 移到模块级，`FOLD_SKIPPED_CONTROL_SELECTOR` 直接从 `contracts/dom` 取。
- 摘要的隐藏测量 span。`summary/measure.ts` 与 `summary/write.ts` 各有一份 `fitOf`（都是 `summary.firstElementChild`）。这个不变量属于 `summaryOf` 的构造方，所以留一份在 `write.ts` 并作为模块级导出，`measure.ts` 与 `process-summary.ts` 从那里 import；`SummaryWriter` 接口不再暴露 `fitOf`。

判定保留、不并的三处：`engine/scroll/source.ts`（13 行，但 `ScrollSource` 的排序被 `engine/scroll/write.ts` 与 `engine/scroll-owner.ts` 两边共享，是约定而非转发）、`features/chat-follow/slide/hold.ts`（29 行，有状态的工厂与完整文档）、`engine/host-services.ts`（16 行，两个有名字的读者）。

规模：`src` 138 个 `.ts` / 11 326 行 / 527 个 export 声明 → 134 个 / 11 297 行 / 523 个（合并是搬家，行数几乎不动，少的是四个文件与它们各自的头注释）。`lib/client.js` 263 595 → 262 691 bytes。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，7 个特性；`reveal-text.ts` 合并后用无头 Chromium 重跑 `.debug/verify/test.html` 的 12 个用例全部通过（7 个续接形状 + 中间插入/有删除/末尾改写/插入到更早兄弟节点 4 个拒绝；「只有末尾文本增长」的期望由拒绝改为续接，因为合并后它由同一函数直接返回索引）。逐名 grep 复查零引用导出 0，残留引用（`glide/roll`、`glide/selectors`、`reveal-extend`、`diff/segments`、`appendRevealSnapshot`）0 命中。

## 0.4.12 — 2026-12-03

### 重构：注释不再承诺构建做不到的事

审计里「注释说的和代码做的不是一回事」那一类。五处要么改说法、要么把承诺做出来：

- `core/feature.ts`。`contracts` 原写「The build refuses host contract entries no manifest claims (D3)」，实际上全仓没有任何构建脚本读过这些 id，它们是给读者看的特性↔宿主契约对照；改成这么写。`cases`/`scenarios` 原写「End-to-end scenarios that guard this feature (D92)」，而守护它们的 harness 不在此仓（仓里没有任何测试）；改成「给仓外 harness 用的用例与场景名」。`FeatureStylesheetGenerated` 的注释指向 `scripts/build/feature-sheets.mjs`，这个文件不存在，规则表实际由特性自己的 installer 用 `features/sheets.ts` 建出来；注释改为指向后者。
- `FeatureStylesheetFile.file` 的承诺反过来做了出来。「manifest 点名的 .css 必须在目录里」原来是句空话：`scripts/generate.mjs` 只把目录里的 `.css` glob 成 sheet 记录，manifest 写错名字不会有任何提示，直到挂载时取到 undefined。现在 `generate.mjs` 读一遍 manifest 源码，凡是 `file: '…'` 点名而不在目录里的名字直接 `throw`。做过反向验证：把 `caret.manifest.ts` 的 `file: 'caret.css'` 改成 `nope.css`，`node scripts/generate.mjs` 抛 `features/caret/caret.manifest.ts names stylesheet "nope.css", which caret/ does not hold`；改回即通过。
- `engine/scroll-ease.ts`。头部原写「the build refuses any other importer」，构建里并没有 importer 守卫（`build.mjs` 只有一个路径别名插件），而且 `engine/scroll/handback.ts`、`engine/scroll/write.ts` 本来就 import 它。改成照实写「只有 scroll owner 自己的路径 import」。
- `engine/scheduler.ts`。`setInterval` 上方原写「skip background tabs and active conversations」，代码只有 `if (document.hidden) return; schedule()`，没有活动会话判断；改成「a hidden tab pays nothing for the tick」。

`chat-fold/summary/marks.ts` 头注释与 `process-summary.ts` 的措辞出入属于表达层面，未动。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，7 个特性，`lib/client.js` 263595 bytes（本批不改运行时路径）。

## 0.4.11 — 2026-12-03

### 重构：删掉没人用的那一半契约与转发层

一次全量审计找人挑出来的东西，按「零引用」判据逐条 grep 复核后删掉。判据只有一条：全仓没有任何文件提起这个名字（不是在别处被再导出、也不是只在本文件内部用）。

- 宿主服务契约。`src/contracts/services/` 原本 10 个文件，对应宿主 10 组服务；实际按名字读的只有 `locale` 与 `configForms` 两组。`sessions`、`models`、`slots`、`workspaces`、`permissions`、`conversation` 六组类型零消费者（`conversation` 只剩 `HostSkill` 一族，同样只在注释里被提到），整文件删除；`engine/host-services.ts` 16 个导出里 14 个没有调用方，删到只剩 `hostLocale`、`hostConfigForms`（153 行 → 16 行），连带 130 行 workspace-view 缓存机制一起消失。`engine/host-types.ts` 里那段「这些服务保持宽松类型」的注释列的是已删掉的六个读法，重写成现在真实的两组。
- 选择器契约。`contracts/dom.ts` 38 个零引用常量（前后两侧窗口与面板的一整套查询、菜单与弹窗、页头、插件页脚、会话行 key 等）连同各自的说明与分节标题删除，153 行剩 54 个全部有读者。
- 死链。`core/peer-plugin.ts` 的 `checkPeerPresence` 是 `announce`/`peerListeners`/`announced` 的唯一下游，而它自己没有调用方（真实路径是 `install.ts:41` 直接调 `parkForeignSheets`，`peerPresent` 按需现读），整链删除，`core/prefs.ts` 的 `notifyEnvironmentChange` 随之只剩空壳，一并删除。`contracts/account.ts` 整文件零引用删除。`session-rewind.ts` 的 `RewindFile`/`ConversationRevision`/`RewindAction` 三个类型零引用删除（该文件只剩 `REWIND_PEER_PACKAGE`）。
- 转发与再导出。`features/chat-reveal/reveal-engine.ts` 开头那份 19 个 `CHAT_REVEAL_*` 常量的再导出块（唯一导入方只要 `createChatRevealEngine`）、`createRunColorPublisher` 的 `export`、`glide/selectors.ts` 里多转发一次的 `FOLD_TOGGLE_SELECTOR`（`targets.ts` 直接从 contracts 取）、`scripts/build.mjs` 的 `PACKAGE_DIRS`（声明后从未使用，`:43` 的正则硬编码了同样的两个名字）全部去掉。
- 只在本文件用的声明。24 个内部符号去掉 `export` 之后 `tsc` 的 `noUnusedLocals` 直接点名 5 个真正无人使用的声明——`SettingsRowView`、`RowControlNames`、`hostChatSeat`、`inlineStyleAbove`、`findModelSlotIn`——整块删除。这条顺序值得记：先收窄可见性，由编译器告诉我们哪些连自己人都不用了。
- `fold-motion.css` 的 `--dsh-claude-reason-window-lines` 没有任何读者，删除。

规模：`src` 145 个 `.ts` / 12 135 行 / 669 个 export 声明 → 138 个 / 11 326 行 / 527 个。`lib/client.js` 264 410 → 263 595 bytes（删的几乎都是类型与注释，运行时只少了 peer 检测链、`prefs` 的一次性通知和一个宿主服务读法）。

验证：每删一批跑 `node node_modules/typescript/bin/tsc --noEmit`；最后 `node scripts/build.mjs` 通过，7 个特性；再用逐个名字 grep 的计数脚本复查，零引用导出为 0。观感与行为不变：这次删的都是没人调用的路径，`install.ts`、`scheduler.ts`、`reveal` 三个热路径未改判据。

## 0.4.10 — 2026-12-03

### 修复：长回答与总结输出时流式停顿（每批都重走整条消息 + 每帧重画两遍）

两条都在淡入引擎里，都是「随消息变长而变贵」的工作，正好对上「越长的输出、越是带小标题/列表/表格的总结，停顿越明显」。

索引。宿主的 markdown 层本身是增量的：`StreamingRenderer` 把已闭合的块冻结缓存，每片只重渲染最后一块。所以每片里唯一与消息长度成正比的是我们自己——`reveal-text.ts` 的 `appendRevealSnapshot` 只认「最后一个文本节点变长」，其余一律返回 null，`reveal-diff.ts` 就 `createTreeWalker` 把整条消息的文本节点重走一遍。而流式写总结时，**每一个小标题、每一个列表项、每一行的表格闭合，都是一次结构变更**，于是整条消息被反复重走。新增 `src/features/chat-reveal/reveal-extend.ts` 的 `extendRevealSnapshot`：一批变更只要「没有删除、文本只动到索引末尾那个节点且只增长、所有新增节点都排在它之后」，就在原索引上续接，不重走；任何一条不满足就退回整树重建（函数里逐条写明原因）。`reveal-diff.ts` 用 `reused = appended ?? extended` 取用，前缀/后缀与未落定片段的修剪只在真正重建时才算。

重画。扫描末尾为了「新字符当帧就是最淡的一档」会同步 `paint` 一次，紧接着 `scheduleFrame()` 排的那一帧落在同一个渲染步里，把同一张画面又画一遍——而一遍就是给每个未落定片段建一个 `StaticRange` 再重建整套 8 档 highlight，长回答时是几千个 Range。`reveal-paint.ts` 的 `paint(now, fromFrame)` 在 `fromFrame` 且距上次绘制不到半帧（`CHAT_REVEAL_NOMINAL_FRAME_MS / 2`）时只 `scheduleFrame()` 后返回，不更新 `lastFrameAt`，循环不断。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，7 个特性，`lib/client.js` 264410 bytes（0.4.9 是 262170）。索引那条用无头 Edge（`--headless=new`，独立 profile）跑了 12 个用例（`.debug/verify/`，esbuild 把 `reveal-extend.ts` 单独打成 IIFE，页面里造流式那种 DOM 并同步取 `MutationObserver.takeRecords()`）：7 个应当续接的形状——末尾长出新段落、块闭合开新块、列表追加一项、表格追加一行、嵌套插入、两条插入倒序上报、代理对与空白——返回的索引与「重新走一遍容器」的结果逐个文本节点比对，节点同一、起点同一、拼起来等于 `textContent`；5 个应当放弃的形状——中间插入、有删除、只有末尾文本增长、末尾被改写、插入到更早的兄弟节点里——都返回 null。真机上的停顿时长尚未采样，两条改动都只减少工作、不改观感（淡入档位、片段寿命、让路判据均未动）。

## 0.4.9 — 2026-12-02

### 变更：调用带来的块与组体成员行改用流式那套淡入，首次回答的跟随改成滑移落下

两处现象来自同一个判据：一块内容从无到有时，宿主是一帧挂上去的。

淡入。`src/shared/fade.ts` 新增 `fadeOpacityAt(step)` 与 `fadeInKeyframes()`，把流式淡入的八档阶梯抽成共用函数；`src/features/chat-reveal/reveal-steps.ts` 改用它算每档的透明度，公式不再有第二份。`src/features/chat-rise/chat-rise.ts` 重写成纯阶梯淡入：删掉 6px 上移，时长取 `--dsh-claude-duration-stream-fade`（240ms），线性推进八档，与流式正文同一套观感。认两种节点：组体里新到的一行（`PROCESS_ROW_SELECTOR`），以及调用带进来的那一块（自身不是折叠行、但内部含 `[data-disclosure-row]`）。整块挂载与一批超过四行仍然跳过。

滚动。`src/features/chat-follow/slide/params.ts` 新增 `GLIDE_WIDE_CARRY_PX = 1200` 与 `GLIDE_WIDE_SLIDE_MS = 560`；`stream-slide.ts` 的宽写分支（位移超过 `GLIDE_MAX_WRITE_PX`）在「回答正在写、且向下」时改由这两个值承担，收尾窗口仍用 `GLIDE_SETTLE_CARRY_PX` / `GLIDE_SETTLE_SLIDE_MS`。`slideWanted(flow, moved)` 多一个参数：位移为负（内容收缩）时直接放行，不等流式标记消失——收尾那一帧流式标记还在、跟随标记已经摘掉，旧判据会把收缩一帧落地。

验证。`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，7 个特性，`lib/client.js` 262170 bytes。

- 淡入：`.debug/_fadeprobe.js` 拦 `Element.prototype.animate`，一次工具调用记录 11 条动画，其中组体行 2 条、块 5 条，时长均为 240ms、关键帧 16 个（八档各两个 offset），其余 320ms 的是宿主自身动画。逐帧透明度 0.816 → 0.918 → 0.98 → 1，与八档表 0 / 0.2653 / 0.4898 / 0.6735 / 0.8163 / 0.9184 / 0.9796 / 1 对齐。
- 滚动：以 `[data-chat-flow]` 的 `rect.top` 为锚（同时含滚动与补偿位移）逐帧采样。新构建一段首次回答 90 秒、19783 帧：可见位移 ≤0.5px 的 17504 帧、≤2px 的 1864 帧、≤6px 的 361 帧、15–30px 的 8 帧、30–60px 的 7 帧、超过 60px 的 3 帧；`scrollTop` 单次写入最大 25.3px。同一套脚本在改动前的构建上跑一段（19311 帧）：出现一次 374px 的单帧写入（帧间隔 76ms），30–60px 的 11 帧、超过 60px 的 4 帧。两段内容不同，比较只看尾部：整屏一帧落地没有了，中段帧数减半。两次都出现的 149px 单帧位移来自工具调用结束时内容缩掉 149px（浏览器把越界的 `scrollTop` 钳回），与跟随滚动无关。
## 0.4.8 — 2026-12-02

### 修复：流式回答结束的那一刻页面向上跳一下

滚动容器 `[data-conversation-scroll]` 的计算样式里 `overflow-anchor` 是 `none`，遍查 305 张样式表没有一条规则写过它，锚定是在样式表之外被关掉的。关掉锚定之后，宿主在回答收尾时把正在输出的段落一次收掉几百像素，浏览器不再保持可见内容，只能把越界的 `scrollTop` 钳到新的底部，这一下就是跳。

两处改动：

- `src/features/chat-follow/chat-follow.css` 给会话滚动容器写 `overflow-anchor: auto`。
- `src/features/chat-follow/stream-slide.ts` 把收尾窗口（流式标记消失后 `GLIDE_SETTLE_MS` 内）里超过 `GLIDE_MAX_WRITE_PX` 的位移交给专门的滑动：承载上限 640px（`GLIDE_SETTLE_CARRY_PX`）、时长 600ms（`GLIDE_SETTLE_SLIDE_MS`）；切换会话、改窗口宽度这类宽位移仍然直接站住。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，7 个特性，`lib/client.js` 261261 bytes（0.4.7 是 260407）。实例重载后计算样式 `overflow-anchor` 由 `none` 变 `auto`。逐帧采样（`.debug/jump-arm6.js`）记录到内容一次骤减 1978px 时 `scrollTop` 同步减少 1978，可见内容不动；流式期间那些 ±28 到 45px 的位移由滑动接管并逐帧回位。
## 0.4.7 — 2026-12-02

### 新增：进程组里新到达的行从下方淡入

运行中的回合每长出一行「上下文注入」「思考」「工具调用」，宿主是把一个 `[data-chat-flow-kind]` 行追加进已经在屏上的组体，而不是每次挂一个新的组根。所以判据取「行所属的组体是否已经存在」，不看组根的 `hidden`。

新增特性 `src/features/chat-rise/`（`chat-rise.ts` 与 `chat-rise.manifest.ts`，order 215，跟随 `chatAnimations` 开关，不新增设置行）。订阅 `document.body` 的 childList：先收集本批新增的组根，再收集本批新增的行；行所属的组根就在本批里，说明这是整块挂载，跳过。一批超过四行同样跳过，会话切换与首次展开都会一次挂上整屏。

动画用 Web Animations：`opacity 0 → 1`、`translate3d(0, 6px, 0) → translate3d(0, 0, 0)`，200ms（`--dsh-claude-duration-move`）走 `--dsh-claude-ease-out`，`fill: none`。订阅带 `beforePaint`，首帧绘制时透明度已经是 0，不会先以不透明的样子出现一帧。

`keepMotionEngine` 从 `src/features/chat-reveal/motion-engine.ts` 移到 `src/core/motion-engine.ts`，两处共用；本特性没有样式表，创建时不带 body 属性。选择器 `PROCESS_ROW_SELECTOR` 写进 `src/contracts/dom.ts`。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，7 个特性，`lib/client.js` 260407 bytes（0.4.6 是 258237）。临时实例（`.debug/g7-home`，端口 3200，link 安装）覆盖新构建后用探针 `.debug/rise-probe.js` 读取：单行插入后 `getAnimations()` 命中，`effect.getTiming()` 为 `{duration: 200, easing: 'ease-out', fill: 'none'}`；逐帧采样透明度 `0.000 → 0.029 → 0.056 → … → 0.467`，位移 `translateY 6 → 5.83 → 5.67 → …`；五行一批与整块挂载里的行 `getAnimations()` 均为 0。

## 0.4.6 — 2026-12-02

### 变更：更新交给上游那套做法，安装走 `dsh plugin add`

插件自绘的更新入口整套撤掉。上游 `nwflower/dsh-claude-style` 没有插件内更新界面，它的 README 只给两条安装命令：npm 包，或 `#dist` 发布分支；更新就是重装。这一版照这个形状来。

改动：

- 删 `src/features/chat-update/` 整个目录（`apply.ts`、`check.ts`、`feed.ts`、`installed.ts`、`known.ts`、`copy.ts`、`detail/{card,offer,remote,section}.ts`、manifest 与样式表）。
- 删 `src/constants.ts` 的 `UPDATE_*` 八条、`src/contracts/prefs.ts` 的 `CHAT_UPDATE_*` 与 `PREFS.chatUpdate`、`src/core/handles.ts` 的 `chatUpdate` 句柄；`src/features/registry.generated.ts` 由构建重新生成。
- 删 `src/contracts/services/plugins.ts`（版本区块要读的插件清单与更新应答两种契约），以及 `src/engine/host-services.ts` 里只用在那里的 `profileBundles`、`updateProfileBundle`、`BundleUpdateAnswer`、`BundleUpdateOptions` 与两个私有 accessor。
- 两份 locale 去掉 `chatUpdateTitle/-Desc/-On/-Off`；两份 README 去掉「在线更新」特性行与「设置 → 通用」表，安装章节改成两条 `dsh plugin add` 命令；`docs/DETAIL.md` 去掉 Online update 一节。
- 新增 `scripts/publish-dist.mjs`（`npm run dist`）：从当前构建切出 `dist` 分支的提交，内容只有安装时要读的文件。分支上的 `package.json` 去掉 `scripts` 与 `devDependencies`，因此 GitHub 安装不执行 `prepare`，pnpm 不会再问 `allowBuilds`。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 258237 bytes（0.4.5 是 290685）。

## 0.4.5 — 2026-12-02

### 变更：去掉右下角的更新横幅

横幅是插件自己在页面右下角画的一张固定卡片：查到比当前构建新的版本就出现，带一个更新按钮或一条手动命令，关掉后把版本记进 localStorage。它挡在会话区上方，与插件其余部分安静的风格也不一致，所以整个去掉。

改动：

- 删 `src/features/chat-update/banner.ts`，连它构造的卡片、五种状态与复制按钮一起；`chat-update.css` 只剩详情页区块的规则。
- 删 `src/features/chat-update/dismissed.ts`，以及只给横幅用的 `UPDATE_BANNER_ATTR`、`UPDATE_BANNER_STATE_ATTR`、`UPDATE_DISMISS_STORAGE_KEY`。
- 定时检查保留（设置里「通用 → 在线更新」仍控制它）：查到版本后写进新的 `known.ts`，详情页区块在自身请求还没回来或失败时，用这条记录填「最新版本」一栏，不再出现「未能读到远端版本」的空档。
- `chat-update.copy.json` 去掉横幅的九条文案；插件元信息里的 `chatUpdateDesc` 改述为详情页入口。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 285279 bytes，产物里搜不到 `data-dsh-claude-update-state` 与 `update-dismissed`。临时 home（`.debug/g7-home`，端口 3200）装上这份构建后，页面上 `[data-dsh-claude-update]` 元素 0 个；插件详情页区块读作「版本 / 重新检查 / 当前版本 0.4.1 / 最新版本 0.4.1 / 已是最新版本」，点「重新检查」先回到「正在检查更新」再回落。
## 0.4.4 — 2026-12-02

### 修复：插件自己的文案跟随宿主语言，中文界面不再冒出英文

详情页的版本区块在中文界面上写着 `Version`、`Check again`、`Installed`、`Latest`。文案表里两种语言都在，问题在读不到宿主语言：`core/i18n.ts` 的 `activeLocale` 通过 `hostCtx` 取宿主 locale 服务的快照，而 `core/host-context.ts` 的 `hostCtx` 从 0.2.8 那次死代码清理之后一直是 `null`——唯一的写入者 `setHostContext` 当时没有任何调用点，被当作零引用导出删掉了。读不到语言就回退 `en`，于是横幅与详情区块的每一句都变成英文。

把写入者按现在的形状补回来：`host-context.ts` 加 `adoptHostContext(ctx)`，`entry.ts` 的 `apply` 一进来就调用它。语言服务仍由 `hostLocale` 从这份上下文里取，取不到时照旧回退英文。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 290685 bytes。临时 home（`.debug/g7-home`）里换成新构建后打开插件详情页，区块读作「版本 / 重新检查 / 当前版本 / 最新版本 / 已是最新版本」，`重新检查` 可点。

## 0.4.3 — 2026-12-02

### 修复：更新只认公开发布的版本，不再拿分支最新提交当新版本

原先的检查读的是默认分支上的 `package.json`，也就是仓库最新一次提交的版本号。那样一来，分支上写着 0.4.2 而 npm 上只有 0.4.1 时，插件会一直提示有一个并不存在的 0.4.2，点下去还会把一个未发布的提交装进来。

现在远端读数只取两处公开发布：GitHub Release 的最新 tag（`releases/latest` 的 `tag_name`），以及注册表的 `latest`。两者都读不到才算检查失败；读到则取较新的那个（`newestVersion` 比较，忽略预发布后缀）。要用于 Git 来源更新的提交，由 tag 再查一次 `commits/<tag>` 得到，而不是读分支头。

结论多出一档 `ahead`：副本版本高于已发布的最新版本时（本地源码、分支上跑在前面），区块写「已发布的最新版本是 X，这份副本比它新」，不再显示一个装不上的更新按钮。

Git 未 pin 的副本给出的命令从「pin 到分支头」改为「pin 到最新发布版本所在的提交」；发布提交读不到时退而给 `pnpm add github:ybtou/dsh-chat-smooth#semver:^<最新版本>`，由 pnpm 按语义化版本挑提交。

改动：`constants.ts` 的 `UPDATE_FEED_URL` 与 `UPDATE_COMMIT_URL` 换成 `UPDATE_RELEASE_URL`、`UPDATE_COMMIT_BASE`；`chat-update/feed.ts` 重写读数（`fetchReleaseTag`、`fetchReleaseCommit`、`fetchRegistryVersion`、`fetchNewestRelease`，另有 `twice` 让每次读取失败重试一次）；`detail/remote.ts` 与 `detail/offer.ts` 按新读数重写结论；`detail/card.ts` 与 `chat-update.copy.json` 补 `detailAhead` 并删去不再可达的同版本一说；`apply.ts` 的 Git 更新改为读发布 tag 与它的提交。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 290608 bytes。纯函数用 `.debug/check-offer.mjs` 逐个对过：Git 分支副本 0.3.4 给出指向 `3f173e1` 的命令、0.4.2 判为领先、注册表 0.4.0 判为可更新到 0.4.1、0.4.1 判为最新；只有注册表可读时命令退回 `#semver:^0.4.1`。临时 home（`.debug/g7-home`，不碰任何实例）里：按路径装的副本显示「Installed 0.4.2 / Latest 0.4.1 / 这份副本比它新」，注册表装 0.4.0 的副本显示「Update to 0.4.1」，点下去宿主把它装到 0.4.1，页面刷新后显示「This is the latest version」。tarui 与 NEXT 两个实例的 profile 文件逐字节未变。
## 0.4.2 — 2026-12-02

### 功能：详情页自带版本区块，按路径与 Git 装的副本也看得到更新

宿主的版本区块只在前端看到 `update` 字段时渲染，而那个字段由 `updateRefusal` 决定：注册表里按自己名字装的，或 pin 到完整 40 位 commit 的 Git 副本。按路径装的（`link:`）两种都不是，页面上就什么都没有；Git 副本即使 pin 了，宿主的 `listVersions` 对它也直接拒绝，所以区块在也不能替你选版本。

这一版在插件的详情页 slot `plugins.detail.section` 里自绘一块：`Version` 标题带「重新检查」，下面是当前版本与远端最新版本两行，再往下按来源给出下一步。slot 拿到的 subject 只有包名与版本，来源得自己读——`profileBundles(ctx)` 返回的 `source` 才是 pnpm spec，因此 `contracts/services/plugins.ts` 的 `HostPluginBundle` 补了 `source`。

来源判定与给出结论分成两个纯函数模块：`detail/offer.ts` 的 `readCopyAddress` 把 spec 读成 `registry` / `git-commit` / `git-branch` / `path` 之一（有 `#` 后 40 位十六进制的算 Git 提交，否则按形状归类），`readStanding` 把它与远端读数组合成「已是最新」「可更新」「给出命令」三种结论。远端读数来自 `detail/remote.ts` 的 `fetchRemoteRelease`：默认分支的 `package.json` 版本、`commits/main` 的提交、注册表的 `latest`，三路并发、逐项兜底，全失败才算检查失败。

结论按来源分：注册表副本比较版本，可直接按新版本更新；Git 提交副本比较提交与版本，有新提交就带着 `github:…#<sha>` 的 spec 更新；未 pin 的 Git 副本给 `pnpm add github:…#<sha>`，因为宿主拒绝更新没有固定提交的 Git 来源；按路径装的给 `git pull && npm run build`，命令旁边有复制按钮。

组件用 `React.createElement` 手写，React 由页面模块加载器提供：构建时把 `react`、`react-dom`、`react-dom/client` 设为 external，产物里只有一处 `require("react")`，与宿主共用同一份渲染器。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 289388 bytes。临时 home（`.debug/g7-home`，独立于任何实例）装 `link:` 副本后打开插件详情页，来源信息下方出现区块：`Version` / `Check again` / `Installed 0.4.1` / `Latest 0.4.1`，结论行为「This copy is installed by path; run git pull && npm run build in its folder.」并附可复制命令，按钮回到可点状态。tarui 与 NEXT 两个实例的 profile 文件未被改动。
## 0.4.1 — 2026-12-02

### 功能：Git 安装的副本也能在插件内一键更新

宿主只为两种来源画「版本 / 重新检查」区块：注册表里按自己名字装的，和 pin 到完整 40 位 commit 的 Git 副本。按路径装的（`link:`）两种都不是，详情页因而没有那一块。

Git 副本即使 pin 到了 commit，宿主的「重新检查」也答不出新版本：`listVersions` 对 Git 来源直接拒绝，理由是它没有版本列表。于是宿主的界面能显示区块，却不能替你选一个版本。

这一版把 Git 副本的更新交给插件自己的横幅：版本仍从仓库默认分支的 `package.json` 读，提交从 `commits/main` 读，两者一起组成 `github:ybtou/dsh-chat-smooth#<40 位 sha>` 交给 `updateBundle` 的 `spec`。宿主对 Git 更新要求调用方自己给出新提交与新版本，这个组合正好满足它。

安装 Git 副本时还有一道关：pnpm 12 不给 Git 宿主包跑 `prepare`，除非它在 `allowBuilds` 里。实测 `pnpm add github:ybtou/dsh-chat-smooth#3f173e1…` 报 `ERR_PNPM_GIT_DEP_PREPARE_NOT_ALLOWED`；把报错里给出的键写进 `pnpm-workspace.yaml` 的 `allowBuilds` 后，4.6 秒装完，`lib/client.js` 270115 bytes 由 `prepare` 构建出来。宿主把这道关做成两步：第一次更新返回 `pendingBuilds`（这些键已被记为未决），批准后再问一次才真的移动。插件在同一动作里完成这两步——读者按的是这个包自己的副本，批准的就是它自己的构建脚本。

改动：`constants.ts` 加 `UPDATE_COMMIT_URL` 与 `UPDATE_REPO_SPEC`；`chat-update/feed.ts` 加 `fetchLatestCommit`；`chat-update/apply.ts` 按来源分岔（注册表、Git、按路径），Git 分支先读提交再按 spec 更新，`pendingBuilds` 非空时自动批准重试；`engine/host-services.ts` 的 `updateProfileBundle` 透传 `spec` 与 `approvedBuilds`，并把 `pendingBuilds` 报回调用方。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 271714 bytes（改前 270115）。
## 0.4.0 — 2026-12-02

### 重构收官：十处第二份真相合并，八批拆分完成

这一版没有可见行为变化，把前八批拆分收在一起，版本进位到 0.4.0。

八批依次是：变更总线（`bus.ts` 639 → 19 行加七个模块）、宿主契约按服务分族（`contracts/services.ts` 485 行拆成十个文件加门面）、样式表顺序与句柄契约各归一处（`features/sheets.ts` 的 `MAIN_SHEETS`、`core/handles.ts`）、流式滑块（`stream-slide.ts` 478 → 312 行加五个模块）、调度器（`scheduler.ts` 470 → 239 行加四个模块）、光标状态机与滚动所有权（`caret-motion.ts` 437 → 232 行加三个模块，`scroll-owner.ts` 405 → 144 行加两个模块）、进程摘要（`process-summary.ts` 612 → 301 行加五个模块）、折叠几何与宿主契约余量（`contracts/dom.ts`、`core/feature.ts`）。

合并的第二份真相四处：样式表装载顺序原来写在 manifest 与 `core/stylesheet.ts` 两处，现在只在装配点算一次；句柄名字原来手写枚举，现在由 `HandleName` 从 `Handles` 推导；折叠的可见距离与时长判定原来散在折叠特性里，现在在 `features/chat-fold/glide/` 九个模块中各占一处；宿主契约里两次出现的同名查询各自收进它所属的族。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过；页面自报版本随这次构建变成 0.4.0（`body[data-dsh-chat-smooth-version]`）。逐批的分项实测数据记在 0.3.7.1 到 0.3.7.7 各段里。

## 0.3.7.7 — 2026-12-02

### 重构：光标状态机与滚动所有权各按职责拆开

`caret-motion.ts` 437 行把三件事写在一起：读一次输入框的状态判断光标该画在哪（选区是否折叠、宿主元素、颜色、层的几何）、把判定结果落到 DOM（建层、写接管标记、交还原生光标）、在输入框变化后重新排队。判定跟着宿主选择器变，落地跟着样式与动画走，观察跟着事件走。

拆成 `src/features/caret/motion/` 下三个模块：`plan.ts` 的 `resolveCaretPlan(deps)` 只产出 `CaretPlan`——off 短路、rich 面要求选区折叠且落在输入框内、plain 面要求首尾相同、颜色只在没有接管标记时读、宿主形状只在层宿主变更时读；`apply.ts` 的 `applyCaretPlan(pending, deps)` 只负责落地——off 清空全部层、断连的输入面释放并与观察脱钩、非目标层隐藏并摘标记、读数缺失或高度为 0 时交还原生光标、画完写接管标记；`watch.ts` 的 `createSurfaceWatch({ queue, mode })` 交出 `observeComposer`/`dropWatch`/`syncAfterFocusChange`/`stopAll`，输入框的变更观察与聚焦后 120ms 的复核都在里面。`caret-motion.ts` 剩 232 行，只有状态机与生命周期。

`scroll-owner.ts` 405 行同时管三件事：读者持有的记录（哪些容器被持有、他选的位置、位置修订号、尾部高度的地板、等待线的标记）、把读者的手势写成这些记录（滚轮、触摸、按键、滚动条拖动、片段匹配），以及装配（每个会话一次的认领、监听器的进出、写入器与交还跟随）。

拆成 `src/engine/scroll/holds.ts` 与 `gestures.ts`。`createReaderHolds(deps)` 交出持有记录的全部读写：`hold`/`release`/`stillHeld`/`releaseAtTail`/`positionOf`/`revisionOf`/`rememberPosition`/`towardEnd`/`aimDrag`/`beginDrag`/`endDrag`/`releaseAll`，滚动条拖动的三个监听器与尾部释放也在里面；`createScrollGestures({ holds, claim })` 交出 `noteIntent` 与 `noteScroll`。`scroll-owner.ts` 剩 144 行，只留装配与对外导出。

搬运时收窄了一处重复：`stillHeld` 与 `noteScroll` 原来各写一遍 `matches(PROCESS_BODY_SELECTOR) ? 4 : FOLLOW_THRESHOLD_PX`，现在只在 `holds.releaseThreshold` 里出现一次。`release` 在容器本来没被持有时直接返回，与原来的提前返回一致。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 270117 bytes（改前 267912，含光标三模块与滚动两模块）。真机（127.0.0.1:3080，CDP 9448）重载后 rows 377：十四步滚轮把位置从 26113 带到 22753，`data-dsh-claude-reader-hold` 挂上容器，37 帧里 median 20.9ms；滚回末尾后落在 26284（末尾 26285）且持有标记消失。控制台本插件 0 条，其余五十八条来自宿主的 session-controller（React #185）。

这一批未取到折叠逐帧数据：重载后的会话里所有进程组的组体都已经展开，可点的组头不改变高度，收起再展开也无高度差，因此折叠曲线的逐帧记录留待下一批补测。折叠路径本次只换了一个回调（写入器的 `readerHolds` 改为调用 `holds.stillHeld`），逻辑逐行照搬。

## 0.3.7.6 — 2026-12-02

### 重构：调度器拆出契约、事件路由、视口帧与相位执行

`scheduler.ts` 470 行做了四件事：声明功能句柄的十四个钩子与调度器的输入形状、把页面级事件（按下、按键、焦点、输入框输入）分发给各个特性、把尺寸变化与滚动合并到一帧里、跑一趟 pass 的读写两相并统计连续失败。它们的变化频率完全不同——钩子契约随特性增减而变，事件路由随宿主的 DOM 结构而变，相位执行只在失败处理上动。

拆成 `src/engine/scheduler/` 下的四个模块：`types.ts` 放三个关闭/重排原因、`FeatureHandle`、`SchedulerCalls`、`SchedulerUi`、`ChangeSource`、`SchedulerSources`、`FeatureHook`、`Dispatch`，以及被退休时打印那一行的 `reportFeatureFailure`；`routes.ts` 用 `createGlobalRoutes({ dispatch, each })` 交出 `add`/`remove`，六个监听器在同一个函数里成对出现；`viewport.ts` 用 `createViewportFrames(dispatch)` 交出 `add`/`remove`，把尺寸与滚动合并成一次读相与一次写相；`pass.ts` 用 `createPasses({ features, handleOf, retire })` 交出 `runSync`/`runMeasure`，两个失败计数留在里面，另导出 `contentOnlyOf(records)` 判断这一批是否只动了会话列。

`scheduler.ts` 剩 239 行，只留装配：handleOf 与 dispatch、两份订阅（语言与偏好、账户与启动器）、pass 队列、输入框卡片的尺寸观察、每分钟一次的时钟 pass，以及一次性撤销全部订阅的拆卸。对外导出的名字一个不少，`core/feature.ts`、`core/handles.ts`、`core/scheduler.ts`、`core/install.ts` 四个引用点一行未改。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 267912 bytes（改前 267279）。真机（127.0.0.1:3080，CDP 9448）重载后折叠仍逐帧：「列出大文件导出与装配表 3 次工具调用」143px 走 19 帧（31 → 31 → 32.8 → 38.5 → 50.2 → 65.7 → 92.8 → 103.7 → 112.4 → 119.4 → 126.2 → 130.4 → 134.6 → 137.1 → 139.1 → 140.6 → 141.7 → 142.3 → 142.8）。滚动所有权走一遍：十四步滚轮把位置带到容器持有，滚回末尾后落在 12409（末尾 12410）且持有标记消失。控制台本插件 0 条，其余记录来自宿主的 React #185。
## 0.3.7.5 — 2026-12-02

### 重构：流式滑块的时长、动画、停滞判定与持有标记各归一个模块

`stream-slide.ts` 478 行把四件事写在一起：算一次滑动该走多久、把滑动跑成一个 Web Animation、判断停住的思考行要不要释放持有、在容器上写持有标记。改时长要翻过动画的启动与收尾，看标记要知道它由谁在什么时机摘掉。

拆成 `src/features/chat-follow/slide/` 下的五个模块：`params.ts` 放选择器与九个时长/距离常量；`timing.ts` 放 `SlideRun`、`slideCarried`（按墙钟与缓动曲线反推还剩多少距离）与 `slideDuration`；`animation.ts` 用 `createSlideAnimation()` 交出 `start`/`running`/`carried`/`stop`，动画对象与内联偏移都在里面；`stuck.ts` 放 `stuckThinkHeaders`；`hold.ts` 用 `createHoldMark()` 交出 `mark`/`release`。

`stream-slide.ts` 只剩状态机：谁在流式、标记变化、要不要滑、起滑、每帧同步、停滞检查与成长检查、尺寸变化、释放。

一处判据改动值得记下：原来用 `glide === null` 判断滑动是否结束，这个变量在拆分后属于动画模块内部。换成「还剩多少距离为 0」会在动画时钟走完而 finish 回调尚未跑到的那一帧改变行为，于是动画模块多给了一个 `running()`（内部仍是动画对象是否存在），调用处一行逻辑未变。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 267279 bytes（改前 266744）。真机（127.0.0.1:3080，CDP 9448）重载后折叠仍逐帧：「思考」1838.2px 走 19 帧（25 → 25 → 30.1 → 40.8 → 58.3 → 90.3 → … → 1309.4），4166.7px 走 12 帧，59.9px 因宿主掉帧只采到 1 帧。滚动所有权走一遍：十四步滚轮把位置从 10328 带到 7688，`data-dsh-claude-reader-hold` 挂上容器，等待期间停在 7688 不动，滚回末尾后落在 11164（末尾 11165）且持有标记消失。控制台本插件 0 条，其余记录来自宿主的 React #185。
## 0.3.7.4 — 2026-12-02

### 重构：宿主契约按服务分族

`contracts/services.ts` 一个文件装了五十五个类型，横跨会话、工作区、插槽、模型、插件、语言、设置与权限十来种宿主服务。它是一个纯声明文件，改其中一处要在五百行里找位置，读的时候也分不清哪些类型属于同一个服务。

拆成 `src/contracts/services/` 下十个文件，一个文件一族：`snapshot.ts`（快照源与流的帧）、`lookup.ts`（插件上下文）、`sessions.ts`（会话列表、绑定、事件流、实时状态、`uiSession`、Agent Teams）、`workspaces.ts`（工作区列表与视图 store、`uiWorkspace`）、`slots.ts`（插槽注册、侧栏面板与固定、快捷键目录）、`models.ts`（模型目录与目录快照）、`conversation.ts`（输入框、技能目录、助手步骤）、`plugins.ts`（插件清单与两次回答）、`locale.ts`、`settings.ts`（`configForms`）、`permissions.ts`。

`services.ts` 变成门面，用 `export type *` 把十个文件的名字转出去，原来的文件头注释留着。三个引用点（`engine/host-services.ts`、`engine/host-types.ts`、`engine/settings-binding.ts`）一行未改。六个只在族内使用的类型保持不导出：`HostWorkspaceRow`、`HostSessionStatus`、`HostSessionProjectionValues`、`HostCommandResult`、`HostFormsDescription`、`HostConfigSnapshot`；它们各自被同族的导出接口引用，拆开之后没有一处需要跨文件可见。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 266744 bytes —— 与前一批逐字节相同，这一批只动了声明，产物不受影响。真机（127.0.0.1:3080，CDP 9448）重载后折叠仍逐帧：「上下文注入」174px 走 18 帧（33 → 33 → 34.1 → 38.1 → 46.4 → 64.4 → 81 → 102.9 → 114.5 → 127.5 → 137.9 → 146.2 → 152.8 → 159.3 → 164.3 → 167.3 → 169.6 → 171.4），同一行再测一次走 13 帧；加载期与重载后的控制台里本插件 0 条异常，其余记录来自宿主的 React #185。
## 0.3.7.3 — 2026-12-02

### 重构：变更总线拆出订阅表、分派、元素集合与标记订阅

`bus.ts` 639 行同时做六件事：保存订阅、把订阅并成一个 MutationObserver、决定一条记录该发给谁、把大批次切成若干时间片、按选择器维护元素集合、按属性维护标记集合。前一版把尺寸观察拆出去之后，剩下的部分仍然跨了三个层次——观察器附着、记录路由、查询缓存——改任何一处都要在一千行的上下文里找位置。

拆成 `src/engine/bus/` 下的七个模块：`table.ts` 只放订阅类型与两张表；`additions.ts` 把一批记录里新增的元素算一次；`selection.ts` 判断一条记录是否属于某个订阅（记录类型的批次级缓存、包含关系缓存、皮肤静默写入的判定都在这里）；`dispatch.ts` 负责交付——小批次当帧送达，超过一百权重的大批次切成 8ms 的片，`beforePaint` 的订阅照旧当帧跑；`subscriptions.ts` 维护那一个 MutationObserver，只在各订阅选项的并集变化时重连；`matches.ts` 是按选择器的引用计数集合；`marker.ts` 是按属性到达与离开的标记集合。`bus.ts` 剩 19 行，只把名字转出去，特性侧的 import 一行未改。

几处只能靠注释活下来的约束照原样搬了家：旧附着收下的记录只发给先前的订阅者；选择器一个 pass 都不再读时，集合要在这批记录里就剪掉离开的子树；元素还没进文档时仍按它本身判定；监听器在批次自己的回调里被唤醒。

验证：`tsc --noEmit` 与 `node scripts/build.mjs` 通过，`lib/client.js` 266744 bytes（改前 266417）。真机（127.0.0.1:3080，CDP 9448）重载后 20 个进程组、223 个展开行，本插件在这轮重载里没有一条异常（其余记录来自宿主 session-controller 的 React #185）。折叠仍然逐帧：「上下文注入」174px 走 19 帧（33 → 33 → 34.6 → 39.4 → 48.7 → 68.2 → 85.6 → 110.9 → 127.4 → 137.8 → 148 → 155.7 → 161.5 → 165.1 → 168.5 → 170.6 → 172.4 → 173.5 → 173.9），「思考」1828.9px 走 20 帧。

滚动所有权走一遍：十四个滚轮事件把位置从 9313 带到 5953，`data-dsh-claude-reader-hold` 挂上会话滚动容器；等待期间位置停在 5953 不动；滚回末尾后落在 9458（末尾 9459），持有标记消失。零引用导出总数为 57，与拆分前相同，新增模块一个也没有多出来。
## 0.3.7.2 — 2026-12-02

### 重构：滚动所有权的缓动、意图判定、提交检测与交还各归一个模块

`scroll-owner.ts` 609 行里放着四件互不相干的事：给每个容器记读者持有的位置与修订（还要把标记写到会话滚动容器上）、从事件判断读者的意图、把位置写下去并跑缓动、在读者回到末尾时把宿主的跟随重新点亮。它们的读者不同：意图判定是纯判断，提交检测只认一种节点，缓动写入要用来源排名，只有读者状态必须全局唯一。

拆成 `src/engine/scroll/` 下的五个模块：`source.ts` 放 `ScrollSource` 类型、来源排名与「只跟随末尾」的三个来源；`intent-shape.ts` 放意图事件表、三条判定（`isReaderScrollIntent`、`intentReaches`、`answersFollowTail`）、触摸判定与方向判定 `intentTowardEnd`；`submission.ts` 放提交行的检测与那 1200ms 的等待；`handback.ts` 用 `createFollowHandBack(ownerGeneration)` 交出 `handBackFollow`，五次查看与间隔都在里面；`write.ts` 用 `createScrollWriter({ readerHolds, claimConversation })` 交出 `writeScroll`、`easeScrollFor`、`easeScrollToEndFor`、`stopScrollFor`，缓动的来源表是它私有的 WeakMap。

`scroll-owner.ts` 剩 404 行，只留读者状态与装配：持有的容器、位置与修订、地板、拖动方向、滚动条拖拽、会话切换时的清理，以及必须读写这些状态的 `noteIntent`、`noteScroll`、`readerHolds`、`releaseAtTail` 与 `joinScrollOwner`。文件末尾按依赖顺序实例化两个工厂，再按原来的名字导出，取用方一行未改。

验证：`tsc --noEmit` 与 `node scripts/build.mjs` 通过，`lib/client.js` 266417 bytes（改前 265509）。真机（127.0.0.1:3080，CDP 9448）重载后 `data-dsh-chat-motion=dsh-chat-smooth`、`motion-animation=full`，折叠、跟随、淡入三个属性的标记都在，页面上 15 个进程组、188 个展开行。折叠逐帧与 0.3.7.1 一致：展开「上下文注入」174px 走 20 帧（33 → 34.1 → 38.1 → 46.3 → 57.2 → 76.7 → 94.4 → 114.5 → 133 → 144.2 → … → 173.9），「思考」866.7px 走 25 帧。

滚动所有权按读者的走法验证：向容器派发十四个滚轮事件并逐步上移位置，从 7585 到 4225，每步 240px，`data-dsh-claude-reader-hold` 出现在会话滚动容器上，随后 400ms 内位置停在 4225 不动（跟随没有抢回）；滚回末尾后位置落在 7643（末尾 7644），持有标记消失。这个页面重载后控制台没有来自本插件的异常，其余十九条来自宿主 session-controller 的 React #185。
## 0.3.7.1 — 2026-12-02

### 重构：进程摘要拆成计数、措辞、测量与写入

`process-summary.ts` 612 行同时管四件事：按行的类别数出四项数字、把数字与语言拼成句子、量一句话有多宽并判断组头放不放得下、往页面里写部件与滚动的数字。四件事的读者不同——前两件是纯逻辑，第三件每次都要读布局，第四件只在写的时候碰 DOM——混在一个闭包里，改其中一件都得先读懂另外三件。

拆成 `src/features/chat-fold/summary/` 下的五个模块：`counts.ts` 数行，`words.ts` 出句子（两种措辞、分隔符、`{count}` 的切分），`measure.ts` 量宽（宽度按句子与字体签名缓存，字体加载完丢弃），`write.ts` 写页面（组头的部件、滚动的数字、扫描带副本），`marks.ts` 放属性与类名常量。`process-summary.ts` 只剩 301 行的调度：谁在等下一帧、哪些组头当前看不见、一遍怎么读一半写一半。

验证：`tsc --noEmit` 与 `node scripts/build.mjs` 通过，`lib/client.js` 265509 bytes。真机（127.0.0.1:3080，CDP 9448）上组头只写完了测量用的隐藏 span、没有进入绘制；为判断这是不是拆分带进来的，把改动 stash 掉用上一版构建重测，同一个组头同样是空部件——所以这是既有行为（组头的 `checkVisibility` 在当前页面为假，摘要在尺寸报告回来后才画），拆分前后一致。折叠曲线未变：展开「上下文注入」仍是 duration=287，33 → 42.4 → 51.2 → 60.6 → 76.7 → 94.5。

## 0.3.7 — 2026-12-02

### 重构：特性装配点由目录扫描生成

加一个特性要改三处：`src/features/index.ts` 列出特性，`src/core/handles.ts` 加句柄名，`src/features/sheets.ts` 手写两份清单（`SHEET_TEXT` 与 `DECLARING`）连同对应 import。三处里任何一处漏写都只在运行时才发现：`SHEET_TEXT` 少一条要等挂载时抛错，多一条则静默多带一份样式。

`scripts/generate.mjs` 改成扫描 `src/features/` 下的目录：每个目录要有 `<name>/<name>.manifest.ts` 与 `<name>/<name>.ts`，缺一个直接抛错，目录里的 `*.css` 全部读成文本。产物 `src/features/registry.generated.ts` 导出两样东西——`FEATURES`（manifest 与安装函数拼好的数组）和 `FEATURE_SOURCES`（manifest 与它名下样式文本的对照）。`sheets.ts` 只遍历后者、按 rank 升序拼出 `MAIN_SHEETS`，不再 import 任何具体特性；`index.ts` 只剩一行 re-export。`scripts/build.mjs` 在打包前运行生成器，内容没变就不写盘，所以构建不会制造无谓改动。

一处纪律保留：manifest 点名的文件必须真在目录里，否则 `main sheets: no import for <id>/<file>` 仍会抛；它现在同时兜住「目录里少了那个 css」。

验证：`tsc --noEmit` 通过；`node scripts/build.mjs` 通过，`lib/client.js` 264944 bytes；真机（127.0.0.1:3080，CDP 9448）重载后样式表里五段的偏移是 2527 → 5003 → 6469 → 9818 → 11923，与 rank 55/160/170/205/210 一致；展开「上下文注入」仍是 duration=287 的逐帧曲线（33 → 42.4 → 51.2 → 60.6 → 76.7 → 94.5 → …），与 0.3.6 一致。

## 0.3.6 — 2026-12-02

### 修复：长行程展开比短行程快好几倍

折叠的时长按可见行程算（`FOLD_ROLL_PX_PER_MS = 0.63`），上下各截一次：最短 287ms，最长 487ms。上限是为「按一下就有反应」设的，但它在长内容上把时长砍掉的同时没有砍行程——174px 的行走 0.61 像素每毫秒，1100px 的行走 2.26，长的那条反而快三倍七。浏览器给窗口的出帧上限是一百帧每秒（实测 300 帧 rAF：中位 10.1ms、p90 13.4ms），1100px 摊到 487ms 里每帧要挪二十二个像素，在 300Hz 的显示器上就是一格一格的跳，这正是长会话里「卡顿」的观感。

`src/features/chat-fold/glide/geometry.ts` 把 `FOLD_ROLL_MAX_MS` 从 487 抬到 700：四百四十一像素以内按速度走完，更长的才截断，截断后每帧位移也从二十多像素降到十五个左右。最短的 287ms 与速度 0.63 未动，短折叠的手感与 0.3.3 一致。

验证（127.0.0.1:3080，CDP 9448 这个带 GPU 的可见窗口，逐帧取家族高度，出帧中位 10ms）：

| 行程 | 时长 | 采样帧数 |
| --- | --- | --- |
| 387px | 614ms | 67 |
| 455px | 700ms | 61 |
| 745px | 700ms | 92 |
| 779px | 700ms | 56 |
| 1137px | 700ms | 90 |
| 1493px | 700ms | 78 |

展开 1137px 的「思考」行，曲线 25 → 25 → 26 → 27 → 29 → 32 → 35 → 39 → 43 → 49 → 54 → 65 → 73 → 82 → 97 → 109 → 122 → 136 → 151 → 178 → 196 → 217 → 239 → 262 → 301 → 327 → 355 → 384 → 413 → 458 → 487 → 531 → 559 → 586 → 614 → 640 → 665 → 700 → 723 → 744 → 775 → 794 → 822 → 839 → 855 → 878 → 893 → 907 → 927 → 945 → 957 → 968 → 979 → 994 → 1008 → 1017 → 1025 → 1037 → 1045 → 1052 → 1063 → 1069 → 1078 → 1084 → 1092 → 1097 → 1102 → 1107 → 1111 → 1115 → 1119 → 1125 → 1128 → 1133 → 1136 → 1140 → 1142 → 1146 → 1148 → 1151 → 1152 → 1155 → 1156 → 1157 → 1158 → 1160 → 1160 → 1161 → 1161 → 1162，改前同一行是 570ms 走完。

54px 的小折叠仍是 287ms、16 个增长帧，没有变慢。
## 0.3.5 — 2026-12-02

### 新特性：有更新时在页面右下角提示

页面每 6 小时向发布页读一次 `package.json`（`https://raw.githubusercontent.com/ybtou/dsh-chat-smooth/main/package.json`），启动后 8 秒做第一次；读出的版本比当前构建新时，在右下角挂一条提示，带「更新」与关闭两个按钮。

分层（`src/features/chat-update/`，11 个文件）：

- `feed.ts` 判版本、读远端，`installed.ts` 读页面上的构建版本（`data-dsh-chat-smooth-version`，0.3.2 起写出），`dismissed.ts` 记住关闭过的版本。
- `check.ts` 管排期：递归 `setTimeout`，页面隐藏时排到下一个长间隔，`online` 事件立即重排，返回的函数停掉计时并中止在途请求。
- `apply.ts` 决定这一份副本能不能由宿主更新：向宿主的插件清单问 `update` 能力，只有 `registry` 副本交给 `remote.pluginManager.updateBundle`，按路径（`link:`）安装的与按提交 pin 的副本都回 `manual`。
- `banner.ts` 是那一条提示的全部状态机：`ready` → `busy` → `done` / `manual` / `failed`，`manual` 时按钮改成「复制命令」并复制 `git pull && npm run build`，`failed` 时按钮回到可重试。
- `chat-update.ts` 把上面几件接起来，`chat-update.manifest.ts`、`chat-update.css`、`chat-update.copy.json` 是外壳。

宿主侧只加了一个访问器：`src/engine/host-services.ts` 的 `updateProfileBundle`，宿主没给插件管理器或没给 `updateBundle` 时返回 `null`，让上层照着手动处理。`HostPluginBundle` 的契约补了 `update?: 'registry' | 'git'`。

验证（127.0.0.1:3080，CDP 9447；把 `raw.githubusercontent.com` 的 `package.json` 伪造成 `{version:'9.9.9'}`）：

- 启动 11 秒后提示出现：`state=ready`、`offered=9.9.9`、文案 `Version 9.9.9 is out`、按钮 `Update` 与 `×`。
- 点更新：`busy`（文案 `Updating to 9.9.9…`，按钮禁用）→ 2.7 秒后 `manual`，文案 `This copy is installed by path; run git pull && npm run build in its folder`，按钮 `Copy the command`。本机是 `link:` 安装，宿主更新不到，判断正确。
- 点关闭：提示立刻移除，`localStorage['dsh-chat-smooth:update-dismissed']='9.9.9'`；再重载并伪造同样响应，11 秒后页面无提示。
- 正常线上版本（0.3.4 对 0.3.4）不挂提示；`fetch` 失败只写一条 `console` 之外的静默跳过，页面其余行为不变。

`node node_modules/typescript/bin/tsc --noEmit` 与 `node scripts/build.mjs` 通过，`lib/client.js` 264847 bytes。

设置里多一项「设置 → 通用 → 在线更新」，默认检查，关掉后不再查询。
## 0.3.4 — 2026-12-02

### 修复：常展开回合里的成员行点开一帧到位

读者反映点「思考」「统计页面组与 disclosure 分布」这些行时没有过渡，高度一帧就到位；同一件事在别处有过渡。

成因：`src/features/chat-fold/fold-glide.ts` 对整段 `[data-group-expanded-mode]` 一律不接管。这条规则本来是给组头的——常展开时组头缩在一层对布局隐藏的外壳里，按它谁也不看见。但成员行也落在这段里面，于是它们一起走了宿主的瞬时开关。

改法：先算出这个控件是不是管着组体（`foldProcessBody`），只有组头才跳过；成员行是明面上的 disclosure，照常接管。

实测（127.0.0.1:3080，CDP 9447，逐帧 `getBoundingClientRect().height`）：

- 成员行 33 → 174px：33 → 38.1 → 60.7 → 121.3 → 146.2 → 160.4 → 168.5 → 172.6 → 174，约 330ms。改前第一帧就是 174。
- 普通 disclosure 33 → 174px：33 → 38.1 → 60.7 → 102.9 → 135.5 → 154.3 → 165.1 → 171 → 173.6，未退化。
- 常展开回合的组头：点击前后高度恒为 149，仍由宿主直接切换。

## 0.3.3 — 2026-12-02

### 调整：折叠时长缩短一成半

0.3.1 把时长按 0.55px/ms 给足之后，174px 的行程要 330ms，读者反馈偏慢。

改动（`src/features/chat-fold/glide/geometry.ts`）：

- `FOLD_ROLL_PX_PER_MS` 0.55 → 0.63、`FOLD_ROLL_MIN_MS` 330 → 287、`FOLD_ROLL_MAX_MS` 560 → 487：同一段行程的时长缩到原来的 1/1.15。

实测（127.0.0.1:3080，CDP 9447，逐帧 `getBoundingClientRect().height`）：

- 上下文注入 25 → 174px：动画 `duration=287`，19 帧，33 → 34.1 → 38.1 → 46.4 → 60.6 → 81 → 102.9 → 121.4 → 135.5 → 146.2 → 154.3 → 160.5 → 165.1 → 168.5 → 171 → 172.6 → 173.6 → 174。
- 收起 174 → 25px：174 → 172.9 → 168.9 → 160.6 → 146.3 → 125.8 → 103.9 → 85.6 → 71.5 → 60.8 → 52.8 → 46.5 → 41.9 → 38.5 → 36 → 34.3 → 33.4 → 33，动画段 283ms，末帧由宿主摘掉正文落到 25。

## 0.3.2 — 2026-12-02

### 新增：页面上的构建版本

`body` 上新增 `data-dsh-chat-smooth-version`，值取自构建时的 `package.json`。核对某个窗口跑的是哪一次构建，读这个属性即可，不必再靠某个 token 是否存在来推断。

- `scripts/build.mjs` 在模块外层写 `window.__dshChatSmoothVersion`；`src/core/install.ts` 装配时把它写到 `body`。属性名在 `src/constants.ts` 的 `VERSION_ATTR`。

实测：重载后该属性为 `0.3.2`。

## 0.3.1 — 2026-12-02

### 修复：忙碌页面上折叠看不出动画

五十来个进程组的会话里点开一行，内容一帧到位。逐帧采样 turn 19 的组（25 → 145px）只有五个有效帧，帧间隔 33ms。成因两层：

1. 时长按距离算：`foldRollDuration` 以 0.85px/ms 给 120px 行程 220ms。宿主渲染占住主线程时页面只到 30fps，220ms 剩六七帧。
2. 起播前的等待被自己吃掉：`startWhenSteady` 拿 24ms 的帧间隔判断「稳定」，30fps 下每帧都是 28ms，于是每次都等满两帧再起播，白扔 60–90ms。

改动：

- `glide/geometry.ts`：`FOLD_ROLL_PX_PER_MS` 0.85 → 0.55、`FOLD_ROLL_MIN_MS` 220 → 330、`FOLD_ROLL_MAX_MS` 460 → 560，按忙碌页面的帧率给时长。
- 短行程的 330ms 下限与新的最短时长重合，`FOLD_SHORT_SPAN_PX` 与 `FOLD_ROLL_SHORT_MS` 一并删除，`foldRoll` 只按可见距离算一次时长。
- 展开原本在长行程上用快起曲线 `--dsh-claude-ease-glide`（前五分之一走掉一半），统一改用 `--dsh-claude-ease-roll`；`FOLD_GLIDE_MIN_MS` 与 `foldRollKeys` 的 `duration` 参数随之删除。

### 修复：展开的第一帧已经在半途

`Animation.play()` 与 `currentTime = 0` 落在同一个任务里，回卷会被 play 恢复成播放前的时钟。点击后宿主排版占住主线程一百多毫秒，动画在创建时就已走过这段，第一帧可见的画面直接是三成到八成的高度。

改动：`foldRoll` 之后立刻 `pause()` 并在同一任务里 `currentTime = 0`；起播拆成两步——第一个写帧里回卷，下一帧才 `play()`，回卷跨过一帧才真正落地。起播等待模块 `glide/start.ts` 删除。

实测（127.0.0.1:3080，逐帧取 `getBoundingClientRect().height`）：

- 上下文注入 25 → 174px：33 → 33 → 33.8 → 36.7 → 42.5 → 52.3 → 67.2 → 86 → 104.8 → 120.7 → 133.3 → 143.2 → 151.1 → 157.2 → 162 → 165.8 → 168.6 → 170.8 → 172.3 → 173.3 → 173.9 → 174，20 帧 330ms。改前同一元素是 16 帧，第一帧就到 143。
- 收起 174 → 25px：174 → 173.2 → 170.3 → 164.4 → 154.6 → 139.7 → 120.9 → 102.1 → 86.4 → 73.6 → 63.7 → 55.9 → 49.8 → 45 → 41.2 → 38.3 → 36.2 → 34.6 → 33.6 → 33.1 → 25，20 帧，末帧由宿主收到收起态。
- 已知残留：首帧的 33 是表头 25 加正文内首行元素自身的 8px 盒高，不随高度动画消失。
## 0.3.0 — 2026-12-01

### 新增：新文字淡入

流式回答里新到的字符先以自身颜色的一小部分出现，八档在 240ms 内升回原色。`::highlight()` 不接受 `opacity`，所以透明度挂在 `color` 上：`src/features/chat-reveal/reveal-steps.ts` 用 `color-mix()` 在运行时拼出八条 `::highlight` 规则，颜色取自元素自身的 `--dsh-claude-run-color`，深浅主题都随当前文字颜色走。

- 扫描：`subscribeMutations` 只报流式容器内的变化。`reveal-diff.ts` 主持扫描，公共前后缀在 `chat-reveal/diff/text.ts`、局部重写的字符级对齐在 `chat-reveal/diff/match.ts`、区间合并在 `chat-reveal/diff/segments.ts`；整块重写（超过 64 个字符未匹配）与首屏历史（超过 200 个字符）都不重播。
- 缓存：每个容器的文本索引存在 `WeakMap` 里；末尾追加时按上一份索引复用，不重建 `TreeWalker` 遍历。
- 绘制：`reveal-paint.ts` 每帧只写一次高亮分段，`StaticRange` 不随 DOM 改动修正边界；新段建立后同步画一帧，字符到达的那一帧就是最淡的一档。

### 新增：输入框光标的跟随

光标由插件自己绘制，移动时带 80ms 过渡，不再瞬移。`src/features/caret/` 按职责拆成十一个模块：

- `surface.ts` 判定面：`[data-composer-input]` 走 range 测量，座位里的 `textarea` 与带标记的 `input` 走镜像测量。
- `motion/measure-rich.ts` 用 `range.getBoundingClientRect()`；矩形为空时找回车符自身的矩形，空行用探针量。
- `motion/measure-plain.ts` 用隐藏镜像测出偏移，读数按「字体代际 + 键位 + 取值 + 宽度 + 样式」缓存在 `WeakMap` 里，光标不动就不重测。
- `motion/layer.ts` 在宿主上挂一层 `div`，`motion/draw.ts` 写 `transform` 与高度；落位的那一帧先关过渡再恢复，光标不会从左上角滑进来。
- `motion/events.ts` 把十一个事件绑在同一个函数里，增删成对。
- `caret-motion.ts` 是状态机：一次 `requestFrame` 里读相测量、写相落位，`dispose` 按相反顺序拆干净。

### 接线

- 契约：`src/contracts/dom.ts` 加 `COMPOSER_TEXTAREA_SELECTOR`；`src/contracts/prefs.ts` 加 `caretMotion`（`typing` 与 `off`，默认 `typing`）；`src/constants.ts` 加五个 `CARET_*` 标记；`src/theme/tokens.ts` 加 `--dsh-claude-duration-instant`（80ms）与 `--dsh-claude-period-blink`（1000ms）。
- 特性注册：`src/core/handles.ts` 的 `FeatureHandles` 加 `caret`，`src/features/index.ts` 收入 `FEATURES`，`src/features/sheets.ts` 把 `caret.css` 并进主表（rank 220，排在折叠之前）。

### 性能

- 空闲两秒里 `requestAnimationFrame` 共 120 次，调用栈全部指向宿主自己的 `tick`，本插件零排帧。
- 连续输入 20 个字符用时 820ms 共 70 帧，约每字符一帧，每批一次 `requestFrame` 完成测量与落位。
- 新增模块零引用导出为 0（删掉自造的 `forgetMeasuredFamilies`，上游没有这个清理函数）。

### 验证

- `tsc --noEmit` 与 `scripts/build.mjs` 通过，`lib/client.js` 253089 字节。
- 真机（127.0.0.1:3080）：rich composer 挂上 `data-dsh-claude-caret`，原生 `caret-color` 为 `rgba(0, 0, 0, 0)`，层 2×21 可见；把选区从文末移到开头，`transform` 的横向位移由 847.7 经 739.8、604.4、537、508.4 落到 502.7，四个中间帧证明是过渡。
- 淡入：向 `[data-streaming]` 容器追加文本，八档计数由 `1,0,0,0,1,1,0,0` 移到 `0,0,0,0,0,1,1,0` 再清零，历时约 19 帧。
## 0.2.9 — 2026-12-01

### 变更：放慢折叠速度，用帧数换细腻度

折叠的每一帧都是浏览器在 vsync 上画的一次插值，插件只能决定这段动画有多长：帧数 = 时长 × 刷新率。所以「帧数太少」只能靠拉长时长解决，不能靠提高帧率——那是显示器与合成器的事。

- 时长基准从 1.2px/ms 放慢到 0.85px/ms（`src/features/chat-fold/glide/geometry.ts:6` 的 `FOLD_ROLL_PX_PER_MS`），同一段行程的时长变成原来的 1.41 倍。
- 下限 160 → 220ms（`FOLD_ROLL_MIN_MS`）、上限 320 → 460ms（`FOLD_ROLL_MAX_MS`）：短行程与超长行程这两头都跟着多出几帧。
- 短行程 240 → 330ms（`src/features/chat-fold/glide/roll.ts:8` 的 `FOLD_ROLL_SHORT_MS`）：一行内容的进程组走的就是这一档。
- 曲线分界 280 → 380ms（`src/features/chat-fold/glide/keys.ts:10` 的 `FOLD_GLIDE_MIN_MS`）：这是跟着时长一起抬的，否则 330ms 的短行程会越过分界改用 glide 曲线，前五分之一就走掉一半，把 0.2.5 修掉的首帧跳变又带回来。

验证（真机 127.0.0.1:3080，rAF 逐帧取 `getBoundingClientRect().height`，60Hz 采样环境）：

- 「上下文注入 · runtime-context」25 → 174px：14 帧 → 17 帧，曲线 `33, 33, 35, 42.6, 59.2, 86, …`。
- 「上下文注入」25 → 114px：14 帧 → 17 帧，曲线 `31, 31, 32.1, 36.6, 46.3, 62.1, …`。
- 进程组（2 行）25 → 87px：18 帧 → 23–26 帧，曲线 `25, 25, 25.4, 26.6, 29.2, 33.5, 40.1, 48.3, …`。
- 思考行 25 → 61px：16 帧 → 17–24 帧；25 → 101px：14 帧 → 17 帧。
- 超长行程 25 → 1382.9px：19 帧 → 26 帧（撞到 460ms 上限）。
- 收起方向 174 → 25px：17 帧，末帧由宿主摘掉正文时落到 25，与 0.2.8 一致。
- 终态高度全部等于宿主自然高度（174 / 114 / 87 / 61 / 101 / 1382.9），没有把宿主的布局撑歪。

已知：最长的一段动画现在要 460ms，比 0.2.8 的 320ms 慢四成。这是这一档取舍的代价；若觉得长行程拖沓，调小 `FOLD_ROLL_MAX_MS` 即可，短行程不受它影响。
## 0.2.8 — 2026-12-01

### 变更：删掉零引用的导出，与一处早已没人读的注册表

这一版不动行为：删掉从入口不可达、或导出后从未被引用的代码，量了包体与真机曲线作为证据。

- **怎么找出这些代码**：`tsconfig` 已开 `noUnusedLocals` / `noUnusedParameters`，局部死变量一直由 tsc 兜住；这回审的是零引用**导出**——用 TypeScript 编译器 API 遍历顶层语句，导出名在 `src` 全文本里出现不超过一次就算零引用。得到 192 条语句、885 行，涉及 18 个文件。
- **删得最多的三处**：`src/contracts/dom.ts` 116 条（-298 行，选择器表里没再被任何选择器或扫描用的常量）、`src/engine/host-seats.ts` 26 条（-172 行）、`src/engine/host-services.ts` 14 条（-109 行）。其余零散：`contracts/services.ts` -105、`engine/dom.ts` -36、`core/feature.ts` -33、`contracts/session-rewind.ts` -28、`engine/frame.ts` 的 `coalesceRead` -27、`engine/stylesheet.ts` 的 `rewriteStylesheet` -17、`core/peer-plugin.ts` -16、`core/i18n.ts` -13、`shared/motion.ts` -8、`core/prefs.ts` 与 `core/host-context.ts`、`contracts/prefs.ts`、`constants.ts` 各 -1 至 -5。
- **级联清理**：删掉的导出曾是某些 import 或局部常量的唯一使用者，随后又清掉 `host-seats.ts` 27 个、`host-services.ts` 10 个、`scroll-owner.ts` 与 `dom.ts` 各 1 个未使用的导入，再手工删掉 7 处：`contracts/services.ts` 的 `HostStep`、`core/feature.ts` 的 `React` / `peerPresent` / `SettingsRowControls` / `SettingsControlsOf`、`core/peer-plugin.ts` 的 `subscribeMutations`、`engine/dom.ts` 的 `skin`、`engine/host-seats.ts` 的 `cachePerBatch`、`engine/host-services.ts` 的 `HostAccountService`。
- **一处死链**：`src/core/feature.ts` 里的 `registry` 只有 `setFeatureRegistry` 在写，三个读它的导出（`settingsRowsOf`、`headerRowsOf`、`prefYielded`）这次一并删掉后，写入端也再没人读。`registry` 与 `setFeatureRegistry` 一起删除，`src/core/install.ts` 少一次调用和一条 import。

验证：

- `node node_modules/typescript/bin/tsc --noEmit` 与 `node scripts/build.mjs` 均通过；`lib/client.js` 229882 → 225315 bytes（-4567，约 -2%）。
- 真机重载（127.0.0.1:3080）：`rows=129`、`motion=full`，合并样式表五段位置仍是 891 → 4272 → 6058 → 9541 → 11190。
- 折叠逐帧与 0.2.7 逐点一致：「上下文注入 · runtime-context」11 帧 33 → 33 → 37 → 53.9 → 89.6 → 124 → 145.8 → 159.1 → 167.1 → 171.6 → 173.7；「思考」931px 21 帧；「列出 turn-nav 文件」11 帧。
- 可达性复核：`src` 下 84 个 `.ts` 从 `src/entry.ts` 与 `src/host/index.ts` 全部可达，没有整文件死代码（唯一孤立的 `src/types/css.d.ts` 是环境声明）。

已知：性能采样里本插件不是热点。滚动 120 帧 median 16.6ms / p95 19ms（长帧落在宿主加载更早历史时，采样全在 native）；折叠 40 次 median 78.9ms，其中 dsh-pain 占 69.8%、native 28.7%，本插件采样为 0。所以这版删除省下的是包体与维护面，不是帧时间。

## 0.2.7 — 2026-12-01

### 变更：三处「第二处来源」交给一处

这一版不动行为，只把三份需要人记两遍的事实收成一份。改完的类型检查与构建都通过，真机逐帧曲线与 0.2.6 一致。

- **样式表顺序**：新增 `src/features/sheets.ts`。挂哪几张、什么顺序，从此只写在各 feature manifest 的 `stylesheets` 与 `rank` 里；`sheets.ts` 只留一份「文件名 → css 文本」的映射，因为 esbuild 只能通过写在源码里的路径导入样式表。`src/core/stylesheet.ts` 不再亲手列五条 css，也不再认任何 feature——`mountMainStylesheet(sheets)` 由装配点 `src/core/install.ts` 把 `MAIN_SHEETS` 递进去，core 里除装配点外没有指向 feature 的引用。manifest 若写了一个没有对应导入的文件，构建到挂载时会抛错，不会静默少挂一张表。生成型表（`generated`）与由 feature 自挂的表（`scope: 'feature' | 'surface'`）不并入主表，各自的挂法不变。
- **handle 契约**：新增 `src/core/handles.ts`，把 `ChatFoldHandle`、`ChatSendHandle`、`FeatureHandles`、`Handles`、`HandleName`、`Ui` 从 `src/core/scheduler.ts` 移出。`scheduler.ts` 现在只剩装配，`core` 里不再有 import 任何 feature 的边。没放进 `contracts`：那一层是叶子，不能依赖 engine 的 `FeatureHandle`，否则会结成 `contracts → engine` 的环。
- **`fold-glide-parts.ts` 拆开**：314 行、六件事的一个文件，拆成 `src/features/chat-fold/glide/` 下九个模块——`busy`（忙标记）、`geometry`（可见距离、时长、上限判据）、`keys`（关键帧与内边距）、`roll`（建动画）、`start`（等稳定帧再起播）、`selectors`（选择器与常量）、`targets`（从点击行找目标）、`wait`（等宿主收完再交还跟随）、`clip`（接管高度前的准备）。原文件删除，四个引用处改指新模块。

验证：

- `node node_modules/typescript/bin/tsc --noEmit` 与 `node scripts/build.mjs` 均通过；`lib/client.js` 229870 bytes。
- 真机重载后读页面上的合并样式表：单张 `style[data-plugin-css]`，以 token 块开头，五段各出现一次，位置升序 891 → 4272 → 6058 → 9541 → 11190，即 row-skip 55 → chat-follow 160 → fold 170 → message-fold 205 → fold-motion 210，与改造前一致。
- 折叠动画逐帧复测：「上下文注入 · runtime-context」25 → 33 → 33 → 37 → 53.9 → 89.4 → 124 → 145.8 → 159.1 → 167.1 → 171.6 → 173.7，11 帧，与 0.2.6 实测一致；「思考」931px 那组 21 帧走完，终态等于宿主自然高度。

### 变更：版本号与开发日志

`package.json` 的 `version` 记为 0.2.7。

## 0.2.6 — 2026-12-01

### 修复：行程一两百像素的行展开时开头一帧就跳上去

现象：点开「上下文注入 · runtime-context」这类正文一两百像素的行，开头一帧就从 25 跳到 55，之后才有逐帧生长；行程 58px 的进程组和 203px 以上的组都正常。

成因两层：

- 主因在 `foldRollKeys()`：它只在收起方向（`to <= 0.5`）才把目标自身的内边距纳入动画。正文盒是 `box-sizing: border-box`，`height: 0` 压不掉上下内边距——第一关键帧写着 `0px`，实际仍有 30px padding，展开的第一帧就已经是表头 25 + 内边距 30 = 55px。展开方向 `from <= 0.5` 同样需要压内边距，之前漏了。
- 次因是起播时机：点击后宿主在同一 task 里插入并布局正文，那一帧掉 16–65ms 不等；时间轴在掉帧期间照走，起播就被画在中途。0.2.5 针对短行程靠加时长把它摊薄，行程变长就摊不开。

改动（`src/features/chat-fold/`）：

- `fold-glide-parts.ts`：`padding` 的启用条件改为 `to <= 0.5 || from <= 0.5`，两个方向都动画内边距，`share` 按进度线性分给首尾；新增 `FOLD_GLIDE_MIN_MS = 280`，`foldRollKeys()` 增第五参数 `duration`，段短于 280ms 就走 roll 曲线（一次掉帧在整段里占比更小，缓起更划算）；新增 `FOLD_STEADY_GAP_MS = 24` 与 `FOLD_STEADY_WAIT_FRAMES = 2`。
- `fold-glide.ts` 的 `rollOpen()`：新增 `startWhenSteady()`，起播前逐帧测间隔，遇到超过 24ms 的掉帧就再等一帧（最多两帧），等到一帧按时到达才 `play()`，首帧画的才是第一关键帧；200ms 兜底 `setTimeout(startRoll)` 不变。

验证（真机 127.0.0.1:3080，CDP 9447，逐帧取 `getBoundingClientRect().height`）：

- 「上下文注入 · runtime-context」（25→174）：33 → 33 → 37 → 53.9 → 89.6 → 124.2 → 145.8 → 159.1 → 167.1 → 171.7 → 173.7，起播 60ms；改前首帧 55（25 → 174 的 20%）；
- 「列出 turn-nav 文件与特性清单」（25→143）：31 → 31 → 34.2 → 47.7 → 76 → 103.4 → 120.7 → 131.2 → 137.5 → 141.1 → 142.8；
- 「上下文注入 · deep-ptc-brie」（25→103）：33 → 33 → 35 → 43.4 → 61.2 → 78.3 → 89.1 → 95.6 → 99.6 → 101.8 → 102.8；
- 短行程无回归（turn 19/20，25→58）：25 → 25 → 25.4 → 26.8 → 29.9 → 35.1 → … → 58，比 0.2.5 多绷住一帧；
- 长行程无回归（turn 18，25→203）：25 → 25 → 29.4 → 48 → 88.4 → 132 → 161.4 → 179.6 → 191.1 → 198 → 201.7 → 203；收起 58 → 57.6 → 56.2 → … → 25，15 帧，与 0.2.5 相同；
- 展开终态仍等于宿主自然高度（174 / 143 / 103），内边距随动画走完恢复完整。

已知残留：这三组的首帧仍是 33px（表头 25 + 8）。内边距已压到 0，余下 8px 是正文块内部首行元素自身的盒高，不随高度动画消失——再往下压要把正文内容也纳入动画，代价大于收益，留在这里记一笔。

### 变更：版本号与开发日志

`package.json` 的 `version` 记为 0.2.6。

## 0.2.5 — 2026-12-01

### 修复：内容只有一行的进程组展开时看不出展开过程

现象：点开只有一行内容的进程组（「已注入上下文」「已完成分析」这类），高度从 25px 直接到 58px，看上去没有展开；内容多的组（145px、170px）一直正常。

成因两层：

- 行程只有 33px，`foldRollDuration()` 按 1.2px/ms 算出 27.5ms，被 `FOLD_ROLL_MIN_MS` 抬到 160ms——十来帧的画幅。而 glide 曲线 `cubic-bezier(0.22, 0.61, 0.36, 1)` 在五分之一处已经走完一半：首帧画在 20.8% 处，就等于一步跳到 42.1px。行程长的时候这 20% 摊在更大的距离上，看不出来。
- 首帧落在 20.8% 是因为点击后宿主展开正文会占住主线程：动画起播于 160ms 里的第 0ms，而第一个能画的帧在 33.3ms 之后（真机逐帧记录 45.9 → 50.7 → 66.7，掉一帧 16.7ms）。时间轴在掉帧期间照样走，`currentTime` 回卷也补不回来。

改动（`src/features/chat-fold/`）：

- `fold-glide-parts.ts` 新增 `FOLD_SHORT_SPAN_PX = 64` 与 `FOLD_ROLL_SHORT_MS = 240`：行程短于 64px 时，时长取 `foldRollDuration()` 与 240ms 的较大者，起手曲线换成 roll 曲线 `cubic-bezier(0.4, 0, 0.2, 1)`（前段缓，把一次掉帧摊薄到不足十分之一行程）；长行程一律照旧，仍按距离算时长、仍走 glide 曲线。
- `fold-glide.ts` 的 `rollOpen()`：起播的回卷函数具名 `startRoll`，`play()` 与 `currentTime = 0` 同在一个写帧里，并带 `playState !== 'paused'` 守卫，200ms 兜底不会二次回卷；注释写明「掉帧期间时间轴不等人，短行程靠时长摊薄」。

验证（真机 127.0.0.1:3080，CDP 9447，逐帧取组根 `getBoundingClientRect().height`）：

- turn 19（终态 58）：25 → 26.8 → 29.9 → 35.1 → 41.3 → 46.3 → 50 → 52.6 → 54.5 → 55.9 → 56.8 → 57.4 → 57.8 → 58，14 帧约 250ms，首帧只走 1.8px（改动前是 25 → 42.1，首帧走了 52%）；
- turn 20 同曲线；收起 58 → 57.6 → 56.2 → 53.1 → 47.8 → 41.7 → 36.7 → 33 → 30.4 → 28.5 → 27.1 → 26.2 → 25.5 → 25.2 → 25，15 帧；
- 长行程无回归：「上下文注入」（149px）9 帧 55 → 106.1 → 130.4 → 147 → 158 → 165.3 → 169.9 → 172.6 → 173.8，「思考」（906px）18 帧，「列出 turn-nav 文件与特性清单」（118px）8 帧，时长与曲线均未变。

### 变更：版本号与开发日志

`package.json` 的 `version` 记为 0.2.5。

## 0.2.4 — 2026-12-01

### 修复：收起着的行点开时内容一帧蹦出来，没有展开过程

现象：点开「上下文注入」「思考」这类收起着的行，正文不是长出来，而是立刻整块出现；收起时反倒一直有逐帧收拢的过程。

成因三层，层层掩盖：

- 展开路径直接放弃动画。`foldHeightCapped()` 拿「内容高度是否超过宿主上限」判断，而这类行的正文是 `overflow: auto` 的上限滚动盒（`max-height: 141px`、`scrollHeight: 798`），判据恒为真，`rollOpen` 第一行就返回空。这条判据早于 0.2.2，当时滚动目标是内容高度、超限确实会打架；如今目标是 `getBoundingClientRect().height`，已经坐在上限上，滚动它是稳定的。收起路径不看这条判据，所以只剩收起有动画。
- 放行之后曲线仍然陡。可见距离沿祖先链累加 `overflow` 裁剪，而展开那一刻祖先还只有标题那么高（25px），正文被裁到二十来像素，前 90% 的时长都花在这二十像素上，剩下的距离挤进最后 10%。
- 再之后曲线还是陡，且首帧就到八成。动画创建于点击后约 13ms，却直到 80ms 才被绘出来——宿主渲染这段 798px 正文阻塞主线程约 67ms，动画的有效帧全落在阻塞里。

改动：

- `src/features/chat-fold/fold-glide-parts.ts`：`foldHeightCapped()` 改用当前布局高度判断（`getBoundingClientRect().height > ceiling + 0.5`），坐在上限上的正文放行；`foldVisibleReach()` 新增第二参数 `clipAncestors`，为假时只按视口算可见距离；`foldRoll()` 增加第四参数 `reach`，并把 `fill: 'forwards'` 改成 `fill: 'both'`，暂停期间也能应用第一关键帧；
- `src/features/chat-fold/fold-glide.ts`：`rollOpen` 传入只按视口计算的 `reach`；动画创建后先 `pause()`，在下一个写帧里再 `play()`，让起播对齐真正绘制的那一帧；另设 200ms 兜底，页面不绘制时强行起播，不卡在暂停态。

验证（真机 127.0.0.1:3080，CDP 9447，逐帧取 `getBoundingClientRect().height`）：

- 「上下文注入」（终态 141px）：22 → 39.5 → 72.9 → 97.2 → 113.8 → 124.9 → 132.3 → 136.9 → 139.6 → 140.8 → 141，约 160ms，逐帧递增无跳变；收起 141 → 101.5 → 68 → 43.8 → 27.2 → 16.1 → 8.8 → 4.1 → 1.4 → 0.2，节点随后移除；
- 「思考」（内容 906px，时长触到 320ms 上限）：8 → 469.3 → 554.1 → 625.2 → 683.4 → 731.5 → 770.8 → 802.7 → 828.9 → 849.8 → 866.4 → 879.5 → 889.6 → 896.9 → 901.9 → 904.8，收起 906 → 652.2 → 437.3 → 280.8 → 174.2 → 103.3 → 56.2 → 26.5 → 9.1 → 1.2 后移除；首帧后仍有一次大跳，来自宿主渲染这 906px 的阻塞，属宿主成本；
- 进程组 turn 15/16 点击无异常，控制台无本插件报错。

### 变更：版本号与开发日志

`package.json` 的 `version` 记为 0.2.4。

## 0.2.3 — 2026-12-01

### 修复：展开进程组时先撑高再回缩，组内还留着大片空白

现象：点开一个收起着的进程组，高度先冲过终态再落回（偶发超限），收起时组内成员行之间留着大段空白，两行还会互相压住。

成因：`row-skip.css` 的三条跳过规则把进程正文里的成员行也算进去了。进程体本身是宿主的上限滚动盒（`[data-step-process-body] { max-height: min(400px, 50vh) }`），成员行都很短（真机 25px），却按 `contain-intrinsic-size: auto 240px` 的估值占位——五行就是一千二百像素的估值。展开与测量的那一刻读到的是估值，宿主的真实高度写进来之后才落回去，看上去就是先冲高再回缩；两条相邻的估值行还会叠在同一段位置。

改动（`src/features/row-skip/row-skip.css`）：

- 三条跳过规则（估值、`content-visibility: auto`、带 `row-height` 的那条）的选择器都补上 `[data-step-process-body] *` 排除项，与已有的 `[data-turn-process-hidden]`、`[data-disclosure-row] [hidden]` 等排除项并列；
- 另外加一条显式规则，把进程体内部的 `[data-chat-flow-kind]` 与 `[data-chat-anchor-key]` 定回 `content-visibility: visible`、`contain-intrinsic-size: none`，宿主自己写上的 `laid-out` / `row-height` 也不再触发跳过；
- 注释写明理由：进程体是读者主动打开的受限滚动盒，成员行短、数量少，跳过排版没有收益。

验证（真机 127.0.0.1:3080，CDP 9447，点开最后一个进程组）：组内五行原本按 240px 占位、`body.scrollHeight` 972，改后全部 25px、`scrollHeight` 100；点开正文逐帧记录 120 帧，根高度 25 → 58.7 → 87.1 → 107.7 → 121.9 → 131.3 → 137.6 → 141.5 → 143.8 → 144.8 → 145，最大值 145 与终态 145 相同，没有任何一帧超过终态。

### 变更：版本号与开发日志

`package.json` 的 `version` 记为 0.2.3。

## 0.2.2 — 2026-12-01

### 移除：会话左侧的回合导轨

那条贴着会话区左缘的竖排刻度连同它带的一整套交互一起下线：指针移上去展开的回合卡片、Alt+↑/↓ 的上一回合与下一回合跳转、设置页里的「消息导航位置」一行。

改动：

- `src/features/turn-nav/` 整个目录删除（导轨、卡片、跳转、宿主读取、状态各一份，八个文件），`src/shared/popover.ts` 与 `src/engine/host-chat.ts` 随之不再有人引用，一并删除；
- 宿主自己也画一条回合导轨，皮肤原先用 `data-dsh-claude-turn-nav-replaced` 把它按下去；本插件的导轨移除后不再写这个戳记，宿主那条照旧显示，不做任何遮挡；
- 「回到底部」按钮不再为导轨让位（`follow-tail.ts`）：原先量的是导轨那一列，导轨不在时这段计算只会把按钮无用地往左推，轨道常量、让位函数与判断一起删除；
- 偏好表由五项变四项，`turnNavPosition` 与 `TURN_NAV_POSITION_*` 取值、写到 body 上的 `data-dsh-chat-motion-turn-nav`、负责镜像它的 `MIRRORS` 结构一并删除；
- 样式表由六张变五张（rank 150 的 `turn-nav.css` 下线），`core/stylesheet.ts` 的顺序表与注释同步；
- 契约层删掉只为导轨存在的读取面：`HostChatTarget`、`HostChatSnapshot`、`HostChatNode`、`HostLoadedTurn`、`HostOutlineTurn`、`HostChatTimeline`、`HostRunningCall`、`HostUiConversationService`、`HostConversationBinding`，以及 `engine/host-services.ts` 里读它们的 `findChatTarget`。

验证：`tsc --noEmit` 与 `scripts/build.mjs` 通过（`lib/client.js` 226490 bytes）；真机重载后页面里 `.dsh-claude-turn-rail` 与 `.dsh-claude-turn-nav` 命中 0，宿主自己的 `nav.eGxaPq_frame`（292,178,28×292）计算样式为 `visibility: visible`、`pointer-events: auto`，body 上只剩本插件的戳记与动效答案，其余五个特性照常安装。

## 0.2.1 — 2026-12-01

### 修复：重新进入进行中的会话时整列抽搐弹跳

现象：从一个会话切到另一个正在流式输出的会话，会话区上下抽动数秒。

成因：滑行的剩余距离按动画自身的时钟计算（`glide.column.startTime` 与 `document.timeline.currentTime`）。页面没有在绘制时（后台窗口、刚切回来）浏览器不推进动画时钟，起始时间保持空值或停在旧值，于是每一帧都判定整段距离尚未走完，每一帧都从最远处重新开始，画面在原地反复抽动。

改动（`src/features/chat-follow/stream-slide.ts`）：剩余距离改用墙钟 `performance.now()` 与曲线反解计算，动画时钟不再被读取。

### 修复：流式输出时滚动过硬、表格输出时一下一下地跳

成因（逐帧采样确定）：滑行时长只与距离挂钩且用匀速，一次四十三像素的增长在固定时长里匀速走完，短帧上只有几像素、长帧上一下子十几像素；表格一次给出一行，看起来就是硬切。

改动（`stream-slide.ts`）：

- 时长改由内容到达的间隔决定（上一次增长到这一次），并加下限九十毫秒、上限三百二十毫秒，再按每毫秒零点五像素的速度上限取更大的那个时长，一段五十像素的突发至少要走一百毫秒；
- 曲线换成起手与收尾都缓的那条（`--dsh-claude-ease-roll`，`cubic-bezier(0.4, 0, 0.2, 1)`），剩余距离按同一条曲线反解；
- 只在宿主把内容往上推的那一笔上补偿，收缩的写入按已有偏移连续收尾。

### 修复：输出结束后整表收缩漏出一帧

成因：上一段滑行动画已经结束，但带着 `fill: forwards` 的收尾值继续压在行内位移之上，下一段的第一帧只能画出宿主自己的写入。

改动：动画结束时清掉行内位移并取消该动画；创建动画之前先把这一帧的偏移写进行内样式，让创建动画的那一帧就带上偏移。

### 修复：折叠收起后的残条与收尾停顿

成因：关键帧只压高度，元素自身的上下内边距（四像素）压不掉，高度最低停在八像素，剩下的那段空白要等宿主卸载；关键帧与动画各自给一次缓出，收尾速度趋近于零；时长固定，与距离无关。

改动（`fold-glide-parts.ts`、`fold-glide.ts`）：关键帧把元素自身的内边距一起压到零；时长按可见距离取值（每毫秒一点二像素，一百六十至三百二十毫秒），离屏部分压进十分之一的时长，关键帧每段自带曲线、动画本身用线性；停顿时只延长占用窗口，回拨动画时钟的做法删除。

### 修复：按宿主上限收起的进程正文被接管

成因：宿主的进程正文自带高度上限（真机三百五十三点五像素）与内部滚动。展开时把高度滚到内容高度，宿主随即收回上限，两者之间那段高度就是空白，收回的瞬间就是跳动。

改动（`fold-glide.ts`）：目标元素的内容高度超出自身 `max-height` 时不再接管，这一次展开交由宿主完成；带 `data-group-expanded-mode` 的组同样不接管，与上游 `process-fold.ts:28` 的做法一致。

### 修复：行缓存把占位高度当成行高

成因：测量行的可见性用 `checkVisibility()`，它不看 `content-visibility`，被跳过排版的行的盒子正是占位高度（二百四十像素的兜底值），这个值被当成真实行高写进缓存，下次挂载就按它站住。

改动（`row-skip.ts`）：`checkVisibility({ contentVisibilityAuto: true })`，被跳过排版的等它真正排版的那一轮再量。

### 验证：桌面实例逐帧采样

方法：重载桌面实例（127.0.0.1:3080），发送「输出一张十六行八列的 markdown 表格」请求，用 `requestAnimationFrame` 逐帧记录用户消息行顶边在屏幕上的位移与列的 `transform`。

- 本次：完整录制五千一百三十三帧、九十秒；每帧位移的中位数与 p90 均为零像素，p99 六点八像素；超过六像素的帧六十一个，其中最大的一次是会话首屏挂载时宿主整列重排一千零七十一像素，与流式无关（流式段内的离群帧集中在动画自身的起手帧）。
- 上一版（按距离定时长、匀速）：p90 一点三、p99 十八、超过六像素五十三帧。
- 最早的固定速度版本：超过六像素九十六帧。

折叠与展开用页面内合成夹具验证：收起方向从四百零四像素一路压到零，行高只余标题三十二像素，没有残条，用时二百三十八毫秒；展开方向从零到六百零八像素，三百毫秒；被宿主上限顶住的正文（上限一百二十像素、内容六百像素）一个动画都不产生。
## 0.2.0 — 2026-12-01

### 修复：会话导航轨一直没有挂上

现象：会话左侧的轮次导轨从来没有出现过，悬停也不弹轮次卡片。

成因：导轨与轨内容器的选择器写在皮肤自己的词表标记上（`nav[data-dsh-claude-part~="rail-frame"]`、`:scope > [data-dsh-claude-part~="rail-scroller"]`）。给宿主节点写这批标记的模块在早期剪枝时被判为不可达而删除，全仓再没有别的写入方，选择器于是永远不命中；回到底部按钮避开导轨的那段量测也一并失效。

改动（`src/contracts/dom.ts`）：

- 导轨改用宿主原生结构：会话滚动区里唯一的 `nav`。
- 轨内容器改用 `:scope > *`，即 `nav` 的唯一元素子节点。
- 刻度选择器不变：刻度是 `nav` 内的 `button`，虚拟化的轨在刻度上带 `data-index`，当前刻度是 `button[aria-current="true"]`。

### 变更：导航特性拆成四个文件

原来的 `src/features/turn-nav/turn-nav.ts` 589 行，安装、导轨、卡片、跳转混在一个模块里。现在按职责分开：

- `turn-nav-state.ts`（89 行）：共享状态记录、轮次间距与两个标记常量。
- `turn-nav-rail.ts`（191 行）：导轨的挂载、刻度绘制、当前轮与偏移跟随。
- `turn-nav-card.ts`（226 行）：轮次卡片的构建、摆放、开合与指针分派。
- `turn-nav.ts`（221 行）：只做编排——建宿主读取与状态、装导轨与卡片、接偏好与调度帧、逆序卸载。

同时把两个不属于 shared 的文件归位：`shared/peer-plugin.ts` 移到 `core/peer-plugin.ts`（它调用 `core/prefs` 与 `core/stylesheet`），`shared/turn-nav-host.ts` 移到 `features/turn-nav/turn-nav-host.ts`（只有导航用它）。`src/shared` 里对 `core` 与 `features` 的引用现在为 0 条。

### 验证：桌面实例

重载桌面实例（127.0.0.1:3080）后：导轨在位（28×144，6 个刻度，轨道高 144px，与 6×10+2 的几何一致），当前刻度命中一个，宿主原生导轨已被替换；悬停导轨弹出 6 行轮次卡片，卡片叠在导轨上、每行短横与刻度同高；控制台零异常。

## 0.1.3 — 2026-12-01

### 修复：markdown 表格流式输出时的上下跳动

现象：带表格的回答在流式输出时列上下跳动，输出停顿后继续输出时尤其明显；纯文本回答没有这个现象。

成因（真机逐帧采样确定的，不是推断）：

- 滑行的时长与距离无关，只与内容到达的节奏有关，恒定不超过 240ms（`--dsh-claude-duration-slide`），距离则由「仍然承载的偏移加上这一批写入」决定。
- 缓动曲线 `cubic-bezier(0.22, 0.61, 0.36, 1)` 的起点斜率是平均速度的 2.77 倍，因此一次 172px 的表格行增长会在最初约 70ms 内走完 60%，单帧位移 33px（约 3000px/s）。
- 纯文本每次只增长几个像素，同样的时间模型看不出来；表格一次增长上百像素，于是表现为「猛地上冲一下」。
- 向下跳来自另一处：column 高度收缩时 `onResize` 直接 `stopSlide()`，补偿偏移在一帧内归零，内容整体向下瞬移（实测一次 57px）。

改动（`src/features/chat-follow/stream-slide.ts`）：

- 滑行改成按距离定速：`GLIDE_NOMINAL_PX = 96` 的增长在 `--dsh-claude-duration-slide`（240ms）内走完，速度即 0.4px/ms，对每个距离都保持这个速度，距离越长时长越长，夹在 `GLIDE_MIN_MS = 96` 与 `GLIDE_MAX_MS = 520` 之间。
- 缓动改为 `linear`：有界速度是唯一能保证「不出现单帧大位移」的性质，曲线本身就会制造起跑冲刺。
- `slideCarried()` 改为按线性份额计算剩余距离，与匀速动画一致。
- 承载上限 `GLIDE_MAX_CARRY_PX = 320`，两个方向对称，超出部分随宿主的写入落地，不让尾部长时间离开原位。
- `onResize` 只由宿主真实的滚动位置写入量驱动，正负都交给滑行：收缩不再取消动画，而是把偏移连续缩短，两个方向都不再出现阶跃。
- 流式标记消失后 `GLIDE_SETTLE_MS = 2500` 内的写入照样接管：回答结束约两秒后宿主的表格还会收缩一次，原来那一跳没有任何接管。
- 流式标记消失但滑行仍在进行时，继续接管这一批写入，避免流结束那一帧的收缩把偏移一次性丢掉。
- 删掉随之失效的 `armed`、`height`、`blockSize`、`grewAt`、`grewEvery`、`GLIDE_TOKEN` 与 `SCROLL_EASE_LEAD_PX` 导入。

### 验证：桌面实例逐帧采样

方法：桌面实例（`http://127.0.0.1:3080`）配 Edge DevTools 协议，在页面里用 `requestAnimationFrame` 每帧记录用户行的视口位置、滚动位置、列高、列的 `transform`、流式标记与字符数，然后发一条 8 列 14 行的数据库对比表请求，采样到输出结束。

结果（1408 帧、25.2s）：

- 整体逐帧位移：p90 5.1px、p99 6.8px；修复前同一取样口径是 p99 18.3px、单帧最大 33px。
- 流式阶段单帧位移上限 6.7px，滑行段实测每帧 −6.68px、帧间隔 16–17ms，即 0.4px/ms，与设计速度一致；修复前一次 172px 的表格行增长在 240ms 内冲完，单帧 32.9px。
- 输出结束后的收缩（t=16.70s、57px）由滑行接管：偏移在同一批里给出 −57 并回落到 0，不再一帧到底。
- 发送瞬间 981px 的位移来自宿主整体重排（`dScroll` 与 `dH` 同帧归零），不属于滑行接管范围。

### 变更：版本号与开发日志

- `package.json` 的 `version` 记为 0.1.3。
- 仓库根新增本文件，此后每个版本一条记录。

## 0.1.0 — 2026-12-01

首次发布：把会话区的六个特性从主题包 `dsh-claude-style` 0.22.6 中独立成单独插件。

- 特性：`chat-reveal`（文字淡入）、`chat-follow`（流式跟随）、`chat-fold`（折叠与推理窗口）、`chat-anchor`（回答锚点）、`row-skip`（长会话行跳过排版）、`turn-nav`（轮次导航）。
- 自带页面戳记 `data-dsh-chat-motion` 与自有包名，样式作用域、设置命名空间、样式表 `data-plugin` 都与主题包分开，两个包同装时互不认领样式。
- 动效令牌改由 `src/theme/tokens.ts` 一处提供，脚本与样式共用一个来源，不再依赖构建期生成的 `virtual:` 模块；淡入的分级高亮规则改为运行时生成。
- 回到底部按钮改放在输入框右上角，沿输入区祖先栈顶让位，有时间线时不被遮挡。
