# Changelog

Visible changes in every release. A minor version adds features, a patch changes behaviour, and the major version moves only when the shape of the plugin's settings or host contract changes.

This file records every release from 0.1.3 onward; 0.1.1 and 0.1.2 are not listed separately.

## [0.5.2] — 2026-12-03

### Changed

* The fade resolves an element's colour once per batch instead of once per element: the publisher now collects the batch, reads every colour it does not hold, and only then writes the marks and the colour variable — a batch that lands in a rebuilt block no longer pays a style resolution per run.
* The two arrival subscriptions of the row-height cache share one scan of the batch: the list of rows a batch brought is found once and reused, instead of running `querySelectorAll` over every added subtree twice.

## [0.5.1] — 2026-12-03

### Fixed

* The column no longer jumps up at the moment the answer finishes and the process group above it collapses. The fold used to write the old scroll offset back after the press; it now puts the reader back by the height the column actually lost, and pins to the floor when the reader was resting at the bottom.

## [0.5.0] — 2026-12-03

### Fixed

* Long answers and summaries no longer stall mid-stream ("stops, then dumps the rest"). Two forced style resolutions sat on the per-chunk path — the layout signature reading the root font size on every batch, and the fade reading an element's colour whenever the host rebuilt the block it landed in. Both are cached now, so a chunk no longer drags the page's whole style recalc into its own task. Verified: both reads are gone from the per-chunk path; the shortening of a real stall is not measured yet.

### Changed

* The streaming marker no longer walks the whole message again: the text snapshot extends in place when the batch only appends, instead of rebuilding the tree. The synchronous repaint a scan does and the frame it schedules right after are merged into one pass.
* Source layout: zero-reference contract types and dead links are gone, layers that only forwarded to one caller are back inside it, and the `engine` layer no longer knows chat semantics — the process-group reader, the bubble lookup and the colour parsing moved to the features that use them.

### Added

* Two test channels: `npm test` runs `node --test` over the spring formula, the stagger formula and the row-height key; `npm run test:dom` runs the twelve streaming-snapshot shapes in a real headless Chromium.
* `npm run typecheck` checks `src` and `test` together.

## [0.4.9] — 2026-12-02

### Changed

* The block a tool call brings in, and the member rows of a process group, now fade in with the same eight-step ramp as streamed text: 240ms, no lift, linear through the steps.
* The first answer's follow scroll rides a slide instead of landing at once. A write wider than the glide's carry, while the answer is being written and heading down, is spread over 560ms with a 1200px carry; a shrinking write is slid as well, instead of waiting for the streaming marker to disappear.
## [0.4.8] — 2026-12-02

### Fixed

* The column no longer jumps up when a streamed answer finishes. The host collapses the live section by a few hundred pixels as the stream settles, and scroll anchoring had been off for the conversation container; it is on again, and a wide write inside the settling window is now slid over 600ms instead of landing in a single frame.

## [0.4.7] — 2026-12-02

### Added

* A row newly added to a process group fades in from below. As a running turn grows a context note, a thought or a tool call, that row rises 6px into place over 200ms; a body mounted whole does not lift its rows. It follows the chat-animation switch.

## [0.4.6] — 2026-12-02

### Changed

* Update handling follows the upstream project again: the plugin draws no version block and no banner of its own, and installation goes through `dsh plugin add` for the npm package or for the `dist` branch this repository now publishes. The `dist` branch carries the built package and no sources, so an install from GitHub runs no build script and asks for no build approval.

## [0.4.5] — 2026-12-02

### Changed

* The update banner in the page's corner is gone. A later version is offered on this package's own plugin page, where the section can also name the version the timed check has already found, and the online update switch keeps governing that check.

## [0.4.4] — 2026-12-02

### Fixed

* The plugin's own copy follows the shell's language again. The version block on the detail page read `Version`, `Check again`, `Installed` and `Latest` on a Chinese shell, even though both languages ship in the copy table: the reader that resolves the active locale went through a module-level context that had been left `null` since a dead-code sweep removed its only writer, so every line fell back to English. The entry now hands its context to that reader again, and the banner and the detail block both read in the shell's language.

## [0.4.3] — 2026-12-02

### Fixed

* Update checks now look only at published releases. The version used to be read from the default branch's `package.json`, so a branch running ahead of npm advertised a release that did not exist and offered to install an unpublished commit. The newest remote version is now the higher of the latest GitHub Release tag and the registry's `latest`; the commit a Git install moves to is looked up from that tag through `commits/<tag>`. A copy whose version is ahead of both is reported as ahead, with no update button to press.

## [0.4.2] — 2026-12-02

### Added

* The plugin draws its own version block on its detail page (`plugins.detail.section`): the installed version, the newest published version, and a Check again button. The host renders that block only for registry installs and for Git installs pinned to a full commit, so path-linked copies had nothing; the plugin's block reads the install source itself and offers the next step for each kind — update in place for a registry copy, a `github:…#<sha>` spec for a pinned Git copy, a command to copy for a branch or a path.
## [0.4.1] — 2026-12-02

### Added

* Git installs can now be updated from inside the plugin. The banner reads the version from the default branch's `package.json` and the commit from `commits/main`, then hands both to `updateBundle` as a `github:ybtou/dsh-chat-smooth#<sha>` spec. pnpm 12 refuses to run `prepare` for a Git-hosted package until its build key is approved; the plugin approves `pendingBuilds` and retries in the same action, so one click finishes the update.

## [0.4.0] — 2026-12-02

### Changed

* The plugin is split by responsibility. `bus.ts`, `scroll-owner.ts`, `scheduler.ts`, `stream-slide.ts`, `process-summary.ts`, `caret-motion.ts`, `reveal-diff.ts`, `contracts/services.ts`, `contracts/dom.ts` and `core/feature.ts` each became a directory of focused modules with the original file kept as the assembly point, and the running order of the stylesheets, the handle contracts and the fold geometry each moved into one table instead of two. No visible behaviour changes: every exported name, listener and callback is the same, and folding, follow, scroll holds, text fade and the caret were re-measured against the previous build.
## [0.3.6] — 2026-12-02

### Fixed

* Long spans no longer unfold several times faster than short ones. Folding duration was capped at 487ms whatever the travel distance: a 174px row eased at 0.61px/ms while a 1100px one raced at 2.26px/ms, moving over 20px per frame on a 100fps-capped window and visibly stepping on 300Hz displays. The ceiling is now 700ms, so spans up to 441px keep the 0.63px/ms pace and longer ones settle near 15px per frame. The 287ms floor and short-fold feel are unchanged (measured: 1137px span 570ms → 700ms, 54px span still 287ms over 16 frames).

## [0.3.5] — 2026-12-02

### Added

* Update notice in the bottom-right corner. The page reads the release page's `package.json` every 6 hours (first check 8 seconds after startup); when a newer build is out, a banner offers Update and Close. Registry copies hand the update to the host plugin manager, while path-linked and commit-pinned copies get a `git pull && npm run build` command to copy; dismissed versions are remembered in `localStorage`.
* Settings → General → Online update, on by default, turns the check off when disabled.

## [0.3.4] — 2026-12-02

### Fixed

* Member rows in always-expanded turns animate open too. Only genuine group headers are skipped now, so rows such as "思考" ease frame by frame instead of snapping.

### Changed

* `prepare` script added: `npm install` builds the plugin automatically, so git installs no longer need a manual `npm run build`.

## [0.3.3] — 2026-12-02

### Changed

- Folding runs another gear faster: 0.55 → 0.63px/ms, floor 330 → 287ms and ceiling 560 → 487ms, so a 174px span takes 287ms over 19 frames instead of 330ms.

## [0.3.2] — 2026-12-02

### Added

- The build version is written onto the page: `body[data-dsh-chat-smooth-version]` carries the `package.json` version the window was built from, so telling which build is running no longer needs a token to be probed for.

## [0.3.1] — 2026-12-02

### Fixed

- Folding on a busy page showed no animation: the duration is a gear slower and gives the page's real frame rate enough frames (0.85 → 0.55px/ms, floor 220 → 330ms, ceiling 460 → 560ms) and the pre-roll wait no longer eats itself; opening uses the eased curve everywhere, and the short-span special case is gone.
- The first frame of an unfold was already halfway: `play()` and `currentTime = 0` are split across two frames, so the rewind lands before playback and the first frame starts from zero.

## [0.3.0] — 2026-12-01

### Added

- Token reveal: characters arriving in a streaming answer start faint and come to their own colour in eight steps over 240ms, in both themes.
- Composer caret motion: the caret is drawn by the plugin and glides to the insertion point over 80ms; a new setting offers Follow or Off.

## [0.2.9] — 2026-12-01

### Changed

- Folding runs a gear slower, three tenths more frames for the same animation at 60Hz: 0.85px/ms, 330ms for short spans, floor raised to 220ms and ceiling to 460ms, with the curve boundary raised to 380ms to match.
- Plugin metadata added: an icon, bilingual titles and descriptions, the detail page text, and the bilingual READMEs, changelog, licence and third-party notices.

## [0.2.8] — 2026-12-01

### Changed

- Removed 192 unreferenced exports and a feature registry nothing read: 21 files, 944 lines, and the bundle from 229882 to 225315 bytes.

## [0.2.7] — 2026-12-01

### Changed

- Stylesheet order, the handle contract and fold geometry each live in one place: `src/features/sheets.ts` and `src/core/handles.ts` were added, `core` no longer imports a feature, and the fold geometry became nine modules under `glide/`.

## [0.2.6] — 2026-12-01

### Fixed

- Rows of one or two hundred pixels now grow from the first frame: the leading padding is compressed on the way open, so the first frame starts at 33 pixels instead of 55, the curve is chosen by how much of the span one dropped frame covers, and the start waits for a frame that arrives on time.

## [0.2.5] — 2026-12-01

### Fixed

- A process group holding a single line now shows its animation: a span shorter than 64 pixels gets a longer duration and a gentler opening curve, so the first frame no longer covers half the distance.

## [0.2.4] — 2026-12-01

### Fixed

- Unfolding is no longer rejected by the height-ceiling test, which now looks at the element's current laid-out height.
- Visible distance is measured against the viewport alone, so an ancestor that has not grown yet can no longer clip it and the curve no longer rushes and then flattens.

## [0.2.3] — 2026-12-01

### Fixed

- Rows inside a process group no longer skip layout at an estimated height, which had shifted row heights within the group.

## [0.2.2] — 2026-12-01

### Removed

- The turn rail on the left edge of a conversation is gone, along with its turn cards, `Alt+↑/↓` jumps and the "message navigation position" setting; the host's own rail is no longer covered.
- The back-to-bottom button no longer makes room for the rail.

### Changed

- Four preferences instead of five, five stylesheets instead of six.

## [0.2.1] — 2026-12-01

### Fixed

- The column twitched for seconds when switching into a conversation that was streaming: the remaining distance now uses wall-clock time instead of the animation clock.
- Streaming felt harsh and tables jumped: slide duration follows the interval between arrivals and the curve eases at both ends.
- One frame leaked at the end-of-output shrink.
- A strip and a pause were left behind when a fold closed: the keyframes compress the element's own padding too.
- A process body clamped by the host's ceiling was taken over, leaving a gap and a jump.
- The row cache treated a skipped row's placeholder height as its real height.

## [0.2.0] — 2026-12-01

### Fixed

- The conversation turn rail never appeared: it now locates the host's native `nav` structure.

### Changed

- The navigation feature was split into four files by responsibility, and `src/shared` stopped referring to `core` and `features`.

## [0.1.3] — 2026-12-01

### Fixed

- Columns of a markdown table jumped while streaming: the slide now runs at a fixed speed over distance with a linear curve, carry capped in both directions.

### Changed

- A development log was added at the repository root.

## [0.1.0] — 2026-12-01

First release: six chat-area features separated from the theme package `dsh-claude-style` 0.22.6 into a plugin of their own — new-text fade, streaming follow, folding and the reasoning window, answer anchor, long-conversation row skipping and turn navigation. The plugin stamps the page and carries its own package name, so its style scope, settings namespace and stylesheet marker stay separate from the theme package; motion tokens come from `src/theme/tokens.ts` alone.
