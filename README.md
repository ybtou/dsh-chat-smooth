<div align="center">

# DSH Chat Smooth

**A motion plugin for the DeepSeekRuntime conversation area: eased scrolling, fading text, folding animations and long-conversation layout.**

> **Same interface, half a beat slower, and it finally flows.**

[![English](https://img.shields.io/badge/lang-English-blue.svg)](README.md)
[![简体中文](https://img.shields.io/badge/lang-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-red.svg)](README.zh.md)
[![npm version](https://img.shields.io/npm/v/dsh-chat-smooth?label=npm&color=D97757)](https://www.npmjs.com/package/dsh-chat-smooth)
[![license](https://img.shields.io/badge/license-MIT-8A94A6.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/ybtou/dsh-chat-smooth?style=flat&label=%E2%98%85&color=08C)](https://github.com/ybtou/dsh-chat-smooth)

</div>

## Features

| Feature | When it shows | Host markers it relies on |
| --- | --- | --- |
| Folding | Thinking blocks, tool calls, process groups and disclosure rows grow or shrink frame by frame | `data-step-process` / `data-step-process-body`, `data-disclosure-row`, `data-turn-process` |
| Text fading in | Newly arrived characters in a reply turn solid; characters already solid do not fade again | `data-markdown-variant`, `data-streaming`, the CSS Custom Highlight API |
| Streaming follow | While still following the bottom, appended content slides in from the lower edge and the scroll position converges with critical damping | `data-conversation-scroll`, `data-chat-following-tail` |
| Answer anchoring | Once on, a new reply starts with its first line parked at a fixed height in the viewport | `data-chat-flow-kind` |
| Long-conversation layout | In a very long conversation, off-screen rows skip layout at their last real height | `data-chat-flow`, `data-row-key` |
| Online update | When the published version is newer than the installed one, a note appears at the lower right; a copy the host can update is handed to the host, a copy installed by path is given the command to run | None in the conversation area; it reads the published `package.json` and the host plugin inventory |

Three details of folding are worth stating on their own: on the way out the height finishes its run before the host unmounts the body, on the way in the host inserts the body first and the height rolls open from zero; duration follows the distance, about 287ms for short spans, 0.63px/ms with a 487ms ceiling for long ones, roughly 18 to 29 frames at 60Hz; the opening curve is eased, so a dropped frame never eats half the run.

The package has no runtime dependencies. React and the host packages come from the host at runtime; the plugin takes over DOM and styles the host has already rendered and leaves the host layout algorithm alone.

## Installation

DSH loads the plugin through a profile. Listing the package under `dependencies` is not enough: it also has to appear in `dsh.profile.bundles`.

Add the published package to the profile `package.json`:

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

Run `npm install` in the profile directory and restart DeepSeekRuntime; the plugin appears on the plugins page in the sidebar. It needs DSH >= 0.2.2-rc.3.

### Working from your checkout

To change the source, clone the repository and point the profile at that directory instead:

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

A fresh clone has no build output yet: run `npm install && npm run build` once to produce `lib/`. `lib/` is build output and is not shipped in the repository, and `main` points at it. After each source change run `npm run build` and reload the window; no reinstall is needed and the `link:` entry stays as it is.

## Settings

**Settings → Motion**

| Option | Default | Effect |
| --- | --- | --- |
| Chat motion | On | The roll of a fold and the slide of the follow. Turning it off puts both in place at once. |
| Fading text | Fade | With "appear at once", new characters get no opacity transition. |
| Reasoning display | Two-line steps | "Character by character", "two-line steps" or "stay folded". |

**Settings → Conversation**

| Option | Default | Effect |
| --- | --- | --- |
| Answer anchoring | Off | It competes with theme plugins for the same scroll position, so it starts off. |

**Settings → General**

| Option | Default | Effect |
| --- | --- | --- |
| Online update | Check | After startup it asks the published page for a newer version and notes it at the lower right; off means it never asks. |

When the system reports `prefers-reduced-motion: reduce`, folds and scrolling land at once, the fade does not run, and the plugin keeps working.

## Host contract

Selectors live in [src/contracts/dom.ts](src/contracts/dom.ts), and each feature declares the ones it uses in its own manifest. When a host release drops a marker, the feature it belongs to degrades to taking nothing over: the page reports no error and leaves no half-applied style behind. The plugin stamps `data-chat-motion` on the page to keep its style scope, settings namespace and stylesheet `data-plugin` separate from a theme plugin.

## Development

```bash
npm install
npm run typecheck   # tsc --noEmit
npm run build       # writes lib/client.js and lib/host/index.js
```

Visual changes are checked on the live page: reload the window and read element heights frame by frame to confirm the curve and the final height. Seeing in a browser that something moved does not tell you whether it was legible, and a short span is exactly where the motion runs but can be missed.

| Directory | Responsibility |
| --- | --- |
| `src/contracts` | Host selectors, host service types, preference definitions; the leaf layer, depending on no other layer |
| `src/engine` | Mechanisms that talk to the host page without knowing any feature: scheduling, frames, scrolling, the bus, host seats |
| `src/core` | Plugin assembly: installation, stylesheet mounting, preferences, i18n, assembly points |
| `src/features` | The six features, each with a manifest, a runtime and a stylesheet |
| `src/shared` | Small helpers with no host knowledge |
| `src/theme` | The token table and theme variables |
| `src/host` | The host half (Node side) entry |

`src/features/sheets.ts` is the single source of stylesheet order and `src/core/handles.ts` the single source of handle contracts; `scripts/build.mjs` writes `lib/client.js` and `lib/host/index.js`.

## Documentation

| Document | Covers |
| --- | --- |
| [Plugin detail](docs/DETAIL.md) | How each feature looks on screen, durations and frame counts, settings and degradation |
| [Changelog](CHANGELOG.md) | Version history, recorded version by version from 0.1.3 |
| [Third-party notices](NOTICE.md) | Licences of the upstream project, runtime dependencies and artwork |
| [Licence](LICENSE) | The MIT text |

## Known limits

- When a row has a very tall body, the frame in which the host renders that body blocks the main thread, and the first frame can still land at four tenths of the height. That cost belongs to the host render.
- Folding acts on rendered nodes. The list is virtualised, so rows scrolled out of the viewport take part in no animation.
- The plugin follows the same scope conventions as the `dsh-claude-style` theme, and the two packages installed together claim neither styles nor settings from each other. Do not run motion from both: one scroll position takes one owner.

## Licence

Unless stated otherwise, this repository is MIT licensed (see [LICENSE](LICENSE)). Third-party code and resources are covered by [NOTICE.md](NOTICE.md).

## Acknowledgements

- The conversation-area features started as a spin-off from [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 0.22.6: text fading, streaming follow, folding and the reasoning window, answer anchoring, long-conversation layout and turn navigation. Nwflower’s design and implementation are where all of this began; upstream is MIT too.
- Added after the split: folding as a real frame-by-frame animation (its own curve and duration for short spans, padding handled on the way in as well), layout skipping for long conversations, host selectors gathered into one contract layer, removal of unreferenced exports plus a module split, and the plugin icon and metadata. Turn navigation was removed in 0.2.2; the follow keeps the trip back to the bottom.
- The DeepSeekRuntime host provides React, ReactDOM and the page skeleton; this package ships only its own drawn icon.

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=ybtou/dsh-chat-smooth&type=Date)](https://star-history.com/#ybtou/dsh-chat-smooth&Date)
