# AGENTS.md

`dsh-claude-motion` 是 DeepSeekRuntime 的动效插件：平滑滚动、文字淡入、光标移动、等待行扫光四项，从 `nwflower/dsh-claude-style` 抽离。浏览器半边在 `packages/client/src/`，宿主半边在 `packages/host/src/`，构建产物落在 `lib/`（不入库）。

## 硬性约束

以下四条优先于本文件其余内容，也优先于一般习惯。

### 1. 实测之后才提交

- 每一次修改都要等用户实测确认之后才 `git commit`。用户没有说"可以了/提交吧"之前，改动只留在工作区。
- 默认提交到 `dev` 分支。不要切到 `main`、不要新建发布分支、不要推送远端，除非用户明确要求。
- 提交前先自己跑通 `npm run build`；构建失败不提交。
- 用户实测不通过时，改完再等实测，不要连续追加提交试图掩盖。

### 2. 不盲猜

- 改行为之前先读相关源码：功能实现、它依赖的 `packages/engine/src/` 机制、`packages/contracts/src/dom.ts` 里的宿主选择器。
- 判断运行时问题先看证据：`$DSH_HOME/logs/desktop-next.log` 里的 `[renderer] console` 行记录渲染层报错，插件抛错会带 `[dsh-claude-motion]` 前缀。
- 拿不准宿主的结构就先去上游 `nwflower/dsh-claude-style` 找同一处实现，读它为什么那样写，再决定这里怎么写。
- 结论里区分"已验证"与"未验证"，不要把推断写成事实。

### 3. 写 devlog，提交信息从简

- 每次要提交的改动，先在 `docs/devlog.md` 顶部加一条记录：日期、改了什么、为什么、怎么验证的（或"待实测"）。
- commit message 一行说清范围即可，例如 `fix: sweep 安装参数顺序`。不要写长正文、不要逐文件罗列。
- 一次提交一件事；重构与行为变化分开。

### 4. 版本号随分支带标识

- 每个分支上的 `package.json` 版本都要带预发布标识，标识由所在分支决定：
  - `dev` → `0.1.1-dev.1`
  - `feature/<名字>`、`fix/<名字>` → `0.1.1-<名字>-dev.1`
  - 发布分支（`main`）→ 不带后缀，`0.1.1`
- 分支名进版本号时只保留字母、数字与连字符：`/` 换成 `-`，semver 不接受斜杠。名字里的点也不进版本号。
- 同一分支内每改一版把 `N` 递增；换到另一分支时按那条分支重新起算。
- 改版本号必须同时 `npm install --package-lock-only` 同步 lockfile，两个文件不一致时安装行为会跟着错。
- 正式发布时去掉后缀：`0.1.1-dev.3` → `0.1.1`。semver 里预发布版低于同号正式版，去掉后缀是一次正常升级，不会变成降级。

## 构建与安装

```bash
npm install
npm run build          # tsc 检查 + esbuild 打包，产出 lib/client.js 与 lib/host/index.js
```

安装走 DSH 的插件管理（`plugin_manager` `install_bundle`，指向本目录）。本仓库是 `link:` 安装进 profile 的，改完源码必须重新 `npm run build`，再让宿主重新组合（禁用再启用该行，或刷新页面）。

## 代码约定

- 模块路径别名：`@dsh-claude-motion/engine/*` → `packages/engine/src/*`，`@dsh-claude-motion/contracts/*` → `packages/contracts/src/*`。
- 插件自己的 DOM 标记一律 `data-dsh-motion-*`、类名前缀 `dsh-motion-`；`--dsh-claude-*` 是动效令牌，脚本与 `theme/motion-tokens.ts` 同源，不另起一套。
- 宿主选择器只从 `packages/contracts/src/dom.ts` 取，不在功能里写裸选择器。
- 一个功能的清单（`*.manifest.ts`）声明它的开关与样式表；新增开关要在 `packages/contracts/src/prefs.ts` 与宿主 `Config` 都出现一次。
- 观察页面变化走 `packages/engine/src/bus.ts` 的总线，不各自建 MutationObserver；每帧的读写在 `packages/engine/src/frame.ts` 的帧管线里分阶段。
- 失败就在发生处抛出，不静默回退；需要吞掉错误的地方，注释写明为什么可以停在这里。
