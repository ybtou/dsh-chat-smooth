# dsh-chat-smooth

Motion for the chat area of the DeepSeekRuntime web GUI: scrolling, arriving text, folding and following all complete on one easing curve instead of snapping into place.

No runtime dependencies. React and the host packages come from the host at runtime; the plugin drives DOM and styles the host already rendered and leaves the host's layout algorithm alone.

## Features

| Feature | When you see it | Host markers it reads |
| --- | --- | --- |
| Folding and unfolding | Thinking blocks, tool calls, process groups and disclosure rows grow and collapse frame by frame | `data-step-process` / `data-step-process-body`, `data-disclosure-row`, `data-turn-process` |
| New-text fade | Characters arriving in an assistant answer fade from soft to solid; characters already solid stay solid | `data-markdown-variant`, `data-streaming`, CSS Custom Highlight API |
| Streaming follow | While the tail is followed, appended content slides up from the lower edge and the scroll position converges on a critically damped spring | `data-conversation-scroll`, `data-chat-following-tail` |
| Answer anchor | When on, the first line of a new answer is brought to a fixed height as the answer starts | `data-chat-flow-kind` |
| Long-conversation layout | In a long conversation, rows outside the viewport skip layout at the height they last laid out at | `data-chat-flow`, `data-row-key` |

Three details of the fold are worth stating: collapsing runs the height down before the host unmounts the body, unfolding waits for the host to insert the body and then rolls open from zero; duration follows the distance, about 330ms for short spans and 0.85px/ms for longer ones capped at 460ms, which is roughly 20–28 frames at 60Hz; the curve starts gently so a dropped frame cannot eat half the distance.

## Install

The plugin is loaded by a DSH profile. Being in `dependencies` is not enough: the package also has to be listed in `dsh.profile.bundles`.

### From npm

In the profile's `package.json`:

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

### From a local checkout

Replace the version with a directory link; after each edit, build once and reload the window:

```json
"dsh-chat-smooth": "link:E:/Word/HyperLink/dsh-chat-smooth"
```

`lib/` is build output and is not distributed, so a directory link needs `npm install && npm run build` first, or the file `main` points at will not exist.

## Settings

**Settings → Motion**

| Switch | Default | Effect |
| --- | --- | --- |
| Chat animations | On | The fold's roll and the follow's slide. Turned off, both land instantly. |
| New-text fade | Fade in | "Appears at once" drops the opacity transition. |
| Reasoning display | Two-line steps | "As it arrives", "Two-line steps" and "Keep collapsed". |

**Settings → Conversation**

| Switch | Default | Effect |
| --- | --- | --- |
| Answer anchor | Off | It competes with a theme package for the same scroll position, hence off by default. |

When the host reports `prefers-reduced-motion: reduce`, folds and scrolling land instantly and the fade does not run; the plugin keeps working.

## Host contract

Selectors live in [src/contracts/dom.ts](src/contracts/dom.ts) and every feature declares in its manifest which of them it reads. When a host release drops a marker, that feature degrades to "not taken over" without an error and without leaving half a style behind. The plugin stamps `data-chat-motion` on the page, keeping its style scope, settings namespace and stylesheet `data-plugin` separate from the theme package.

## Layout

| Directory | Responsibility |
| --- | --- |
| `src/contracts` | Host selectors, host service types, preference definitions; the leaf layer |
| `src/engine` | Mechanisms that talk to the host page without knowing its features: scheduler, frames, scroll, bus, host seats |
| `src/core` | Assembly: install, stylesheet mounting, preferences, i18n, the wiring point |
| `src/features` | The five features, each with a manifest, runtime and stylesheets |
| `src/shared` | Host-agnostic helpers |
| `src/theme` | Token table and theme variables |
| `src/host` | Host half (Node side) entry |

`src/features/sheets.ts` is the only source of stylesheet order and `src/core/handles.ts` the only source of the handle contract; `scripts/build.mjs` emits `lib/client.js` and `lib/host/index.js`.

## Development

```bash
npm install
npm run typecheck   # tsc --noEmit
npm run build       # writes lib/client.js and lib/host/index.js
```

Visual changes are verified on a live page: reload the window and read element heights frame by frame to confirm the curve and the final height. Seeing that something moved is not enough, because the short-span defect was motion that arrived too fast to see.

## Known limits

- On a row whose body is very tall, the host's own rendering of that body blocks the main thread and the first frame can still show four tenths of the distance. That is the host's rendering cost.
- Folding acts on rendered nodes only; the list is virtualised, so rows scrolled out of view take no part in it.
- It follows the same scoping conventions as the `dsh-claude-style` theme package: the two never claim each other's styles or settings, but do not run motion from both, because one scroll position can only have one owner.

## Upstream

The six chat-area features started as part of [nwflower/dsh-claude-style](https://github.com/nwflower/dsh-claude-style) 0.22.6 and were separated into this plugin: new-text fade, streaming follow, folding and the reasoning window, answer anchor, long-conversation layout and turn navigation. Nwflower's design and implementation are where all of it began.

Work added since the split: folding became a real frame-by-frame animation (a separate curve and duration for short spans, and the leading padding handled on the way open), long-conversation row skipping, host selectors gathered into one contract layer, the removal of unreferenced exports and a module split, and the plugin icon and metadata. Turn navigation was removed in 0.2.2; following owns the back-to-bottom behaviour now.

Upstream and this plugin are both MIT. Third-party notices are in [NOTICE.md](NOTICE.md).

## License

[MIT](LICENSE).

## Changelog

[CHANGELOG.md](CHANGELOG.md).
