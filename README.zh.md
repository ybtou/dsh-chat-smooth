# dsh-chat-smooth

DeepSeekRuntime Web GUI 的会话区动效插件：滚动、文字出现、折叠与跟随都按同一条缓动曲线走完，不再一帧到位。

零运行时依赖。React 与宿主包由宿主在运行时提供，插件只接管宿主已渲染的 DOM 与样式，不改宿主的排版算法。

## 特性

| 特性 | 什么时候看得见 | 依赖的宿主标记 |
| --- | --- | --- |
| 折叠与展开 | 点思考块、工具调用、进程组、展开行时，高度逐帧长出来或收回去 | `data-step-process` / `data-step-process-body`、`data-disclosure-row`、`data-turn-process` |
| 新文字淡入 | 助手回答里新到达的字符由淡转实，已实化的字符不再淡入 | `data-markdown-variant`、`data-streaming`、CSS Custom Highlight API |
| 流式跟随 | 仍在跟随底部时，追加的内容从下缘滑上来，滚动位置按临界阻尼收敛 | `data-conversation-scroll`、`data-chat-following-tail` |
| 回答锚定 | 打开后，新一轮回答开始时把首行送到视口固定高度 | `data-chat-flow-kind` |
| 长会话排版 | 会话很长时，离屏的对话行按上次真实高度跳过排版 | `data-chat-flow`、`data-row-key` |

折叠的三条细节值得单独说：收起时先让高度走完再交给宿主卸载正文，展开时先让宿主插入正文再从 0 滚开；时长跟着行程走，短行程约 330ms，长行程按 0.85px/ms 计算、460ms 封顶，60Hz 上大致 20–28 帧；起手用缓曲线，掉帧时不会一帧吃掉半程。

## 安装

插件由 DSH 的 profile 加载。包出现在 `dependencies` 里还不够，必须同时在 `dsh.profile.bundles` 里登记。

### 从 npm 安装

在 profile 的 `package.json` 里：

```json
{
  "dependencies": {
    "dsh-chat-smooth": "^0.2.9"
  },
  "dsh": {
    "profile": {
      "bundles": ["dsh-chat-smooth"]
    }
  }
}
```

### 用本地目录开发

把版本号换成目录联接，改完代码跑一次构建、重载窗口即可：

```json
"dsh-chat-smooth": "link:E:/Word/HyperLink/dsh-chat-smooth"
```

`lib/` 是构建产物、不随仓库分发，从源码目录链接时必须先 `npm install && npm run build`，否则 `main` 指向的文件不存在。

## 设置

**设置 → 动效**

| 开关 | 默认 | 作用 |
| --- | --- | --- |
| 聊天区动画 | 开 | 折叠的滚开与跟随的滑入。关掉后两者立即到位。 |
| 新文字淡入 | 淡入 | 选「直接出现」时新字符不做透明度过渡。 |
| 思考内容显示 | 两行步进 | 「逐字跟随」「两行步进」「保持折叠」三档。 |

**设置 → 会话**

| 开关 | 默认 | 作用 |
| --- | --- | --- |
| 回答锚定 | 关 | 与主题类插件争夺同一滚动位置，默认关闭。 |

系统报告 `prefers-reduced-motion: reduce` 时，折叠与滚动直接到位、淡入不跑，插件照常工作。

## 宿主契约

选择器集中在 [src/contracts/dom.ts](src/contracts/dom.ts)，各特性在自己的 manifest 里声明用到哪些。宿主换版去掉某个标记时，对应特性自动降级为「不接管」：页面不报错，也不留下半截样式。插件在页面上留 `data-chat-motion` 戳记，把样式作用域、设置命名空间和样式表 `data-plugin` 与主题包分开。

## 目录结构

| 目录 | 职责 |
| --- | --- |
| `src/contracts` | 宿主选择器、宿主服务类型、偏好定义，叶子层，不依赖其它层 |
| `src/engine` | 与宿主页面打交道但不认字的机制：调度、帧、滚动、总线、宿主座位 |
| `src/core` | 插件装配：安装、样式表挂载、偏好、i18n、装配点 |
| `src/features` | 五个特性，各自 manifest + 运行时 + 样式表 |
| `src/shared` | 与宿主无关的小工具 |
| `src/theme` | token 表与主题变量 |
| `src/host` | 宿主半（Node 侧）入口 |

`src/features/sheets.ts` 是样式表顺序的唯一来源，`src/core/handles.ts` 是 handle 契约的唯一来源；`scripts/build.mjs` 生成 `lib/client.js` 与 `lib/host/index.js`。

## 开发

```bash
npm install
npm run typecheck   # tsc --noEmit
npm run build       # 生成 lib/client.js 与 lib/host/index.js
```

验证视觉改动走真机：重载窗口后逐帧读元素高度，确认曲线与终态；只在浏览器里看「有没有动」不足以判断，短行程的问题恰恰是动了但没看清。

## 已知边界

- 正文特别高的行，宿主渲染正文的那一帧会阻塞主线程，首帧仍可能一次画到四成高。这是宿主的渲染成本。
- 折叠只作用在已渲染的节点上。列表是虚拟化的，滚出视口的行不参与动画。
- 与 `dsh-claude-style` 主题包同一套作用域约定，两个包同装互不认领样式与设置，但不要同时开启两边的动效：一条滚动位置只能有一个接管者。

## 上游与鸣谢

本插件的会话区六个特性最初从 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 0.22.6 独立出来，成为单独的插件：新文字淡入、流式跟随、折叠与推理窗口、回答锚点、长会话排版、轮次导航。上游作者 Nwflower 的设计与实现是这一切的起点。

独立之后补齐的部分：折叠改成真正的逐帧动画（短行程单独定曲线与时长、展开方向一并处理内边距）、长会话的行跳过排版、宿主选择器收进单一契约层、零引用导出清理与模块拆分、插件图标与元信息。轮次导航在 0.2.2 移除，回到底部由跟随自己负责。

上游与本插件均为 MIT 许可。第三方声明见 [NOTICE.md](NOTICE.md)。

## 许可

[MIT](LICENSE)。

## 变更记录

[CHANGELOG.zh.md](CHANGELOG.zh.md)。
