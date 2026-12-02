<div align="center">

# Chat Smooth 动效

**为 DeepSeekRuntime 会话区补上缓动滚动、文字淡入、折叠动画与长会话排版的动效插件。**

> **同样的界面，动作慢半拍就顺了。**

[![简体中文](https://img.shields.io/badge/lang-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-red.svg)](README.zh.md)
[![English](https://img.shields.io/badge/lang-English-blue.svg)](README.md)
[![npm version](https://img.shields.io/npm/v/dsh-chat-smooth?label=npm&color=D97757)](https://www.npmjs.com/package/dsh-chat-smooth)
[![license](https://img.shields.io/badge/license-MIT-8A94A6.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/ybtou/dsh-chat-smooth?style=flat&label=%E2%98%85&color=08C)](https://github.com/ybtou/dsh-chat-smooth)

</div>

## 特性

| 特性 | 什么时候看得见 | 依赖的宿主标记 |
| --- | --- | --- |
| 折叠与展开 | 点思考块、工具调用、进程组、展开行时，高度逐帧长出来或收回去 | `data-step-process` / `data-step-process-body`、`data-disclosure-row`、`data-turn-process` |
| 新文字淡入 | 助手回答里新到达的字符由淡转实，已实化的字符不再淡入 | `data-markdown-variant`、`data-streaming`、CSS Custom Highlight API |
| 流式跟随 | 仍在跟随底部时，追加的内容从下缘滑上来，滚动位置按临界阻尼收敛 | `data-conversation-scroll`、`data-chat-following-tail` |
| 回答锚定 | 打开后，新一轮回答开始时把首行送到视口固定高度 | `data-chat-flow-kind` |
| 长会话排版 | 会话很长时，离屏的对话行按上次真实高度跳过排版 | `data-chat-flow`、`data-row-key` |
| 在线更新 | 发布页的版本比当前安装的新时，在页面右下角提示；宿主能更新的副本交给宿主，按路径安装的给出手动命令 | 不依赖会话区标记，读远端 `package.json` 与宿主的插件清单 |

折叠的三条细节值得单独说：收起时先让高度走完再交给宿主卸载正文，展开时先让宿主插入正文再从 0 滚开；时长跟着行程走，短行程约 287ms，长行程按 0.63px/ms 计算、487ms 封顶，60Hz 上大致 18–29 帧；起手用缓曲线，掉帧时不会一帧吃掉半程。

零运行时依赖。React 与宿主包由宿主在运行时提供，插件只接管宿主已渲染的 DOM 与样式，不改宿主的排版算法。

## 安装

插件由 DSH 的 profile 加载。包出现在 `dependencies` 里还不够，必须同时在 `dsh.profile.bundles` 里登记。

把已发布的包写进 profile 的 `package.json`：

```json
{
  "dependencies": {
    "dsh-chat-smooth": "^0.4.0"
  },
  "dsh": {
    "profile": {
      "bundles": ["dsh-chat-smooth"]
    }
  }
}
```

在 profile 目录里 `npm install`，然后重启 DeepSeekRuntime，插件在侧栏的插件页里出现。需要 DSH ≥ 0.2.2-rc.3。

### 改完源码之后

要改源码时，把仓库克隆到本机，让 profile 改指向该目录：

```bash
git clone https://github.com/ybtou/dsh-chat-smooth.git
```

```json
{
  "dependencies": {
    "dsh-chat-smooth": "link:/path/to/dsh-chat-smooth"
  },
  "dsh": {
    "profile": {
      "bundles": ["dsh-chat-smooth"]
    }
  }
}
```

克隆下来的目录还没有构建产物，先 `npm install && npm run build` 生成 `lib/`。`lib/` 是构建产物、不随仓库分发，`main` 指向它。之后改一次源码跑一次 `npm run build`，再重载窗口即可，`link:` 那条不用动，也不用重装。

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

**设置 → 通用**

| 开关 | 默认 | 作用 |
| --- | --- | --- |
| 在线更新 | 检查 | 启动后向发布页查询有没有新版本，有就在右下角提示；关掉后不查询。 |

系统报告 `prefers-reduced-motion: reduce` 时，折叠与滚动直接到位、淡入不跑，插件照常工作。

## 宿主契约

选择器集中在 [src/contracts/dom.ts](src/contracts/dom.ts)，各特性在自己的 manifest 里声明用到哪些。宿主换版去掉某个标记时，对应特性自动降级为「不接管」：页面不报错，也不留下半截样式。插件在页面上留 `data-chat-motion` 戳记，把样式作用域、设置命名空间和样式表 `data-plugin` 与主题包分开。

## 开发

```bash
npm install
npm run typecheck   # tsc --noEmit
npm run build       # 生成 lib/client.js 与 lib/host/index.js
```

验证视觉改动走真机：重载窗口后逐帧读元素高度，确认曲线与终态。只在浏览器里看「有没有动」判断不出问题，短行程的毛病恰恰是动了却没看清。

| 目录 | 职责 |
| --- | --- |
| `src/contracts` | 宿主选择器、宿主服务类型、偏好定义，叶子层，不依赖其它层 |
| `src/engine` | 与宿主页面打交道但不认字的机制：调度、帧、滚动、总线、宿主座位 |
| `src/core` | 插件装配：安装、样式表挂载、偏好、i18n、装配点 |
| `src/features` | 六个特性，各自 manifest + 运行时 + 样式表 |
| `src/shared` | 与宿主无关的小工具 |
| `src/theme` | token 表与主题变量 |
| `src/host` | 宿主半（Node 侧）入口 |

`src/features/sheets.ts` 是样式表顺序的唯一来源，`src/core/handles.ts` 是 handle 契约的唯一来源；`scripts/build.mjs` 生成 `lib/client.js` 与 `lib/host/index.js`。

## 文档

| 文档 | 说明 |
| --- | --- |
| [插件详情](docs/DETAIL.zh.md) | 每个特性在界面上怎么表现、时长与帧数、设置项与降级 |
| [变更记录](CHANGELOG.zh.md) | 版本历史，从 0.1.3 起逐版记录 |
| [第三方声明](NOTICE.md) | 上游项目、运行时依赖与美术资源各自的许可 |
| [许可](LICENSE) | MIT 全文 |

## 已知边界

- 正文特别高的行，宿主渲染正文的那一帧会阻塞主线程，首帧仍可能一次画到四成高。这是宿主的渲染成本。
- 折叠只作用在已渲染的节点上。列表是虚拟化的，滚出视口的行不参与动画。
- 与 `dsh-claude-style` 主题包同一套作用域约定，两个包同装互不认领样式与设置，不要同时开启两边的动效：一条滚动位置只能有一个接管者。

## 许可

除特别说明，本仓库以 MIT 授权（见 [LICENSE](LICENSE)）。第三方代码与资源的许可见 [NOTICE.md](NOTICE.md)。

## 鸣谢

- 本插件的会话区特性最初从 [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 0.22.6 独立出来：新文字淡入、流式跟随、折叠与推理窗口、回答锚点、长会话排版、轮次导航。上游作者 Nwflower 的设计与实现是这一切的起点，上游同为 MIT。
- 独立之后补齐的部分：折叠改成逐帧动画（短行程单独定曲线与时长、展开方向一并处理内边距）、长会话的行跳过排版、宿主选择器收进单一契约层、零引用导出清理与模块拆分、插件图标与元信息。轮次导航在 0.2.2 移除，回到底部由跟随自己负责。
- 宿主 DeepSeekRuntime 提供 React、ReactDOM 与页面骨架，本插件随包只带自绘图标。

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=ybtou/dsh-chat-smooth&type=Date)](https://star-history.com/#ybtou/dsh-chat-smooth&Date)
