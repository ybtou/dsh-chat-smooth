/**
 * The motion values the plugin's script and its stylesheets share. The port keeps
 * the timings of dsh-claude-style v0.22.6 and carries them here, so the package
 * loads without the theme package's generated module.
 *
 * Only the tokens something still reads are listed: the settings page and the
 * model seat that read the rest were removed, and a token nobody resolves is a
 * value running through the whole sheet for nothing. The values are upstream's
 * (theme/tokens.json, motion + layer): a ported feature that reads one must
 * draw with the timing it was written against.
 */
export const MOTION = {
  // Shorter than any feedback: the caret trails each keystroke, and a glide any
  // longer reads as lag.
  '--dsh-claude-duration-instant': '80ms',
  // A folded body's ink settling into its place.
  '--dsh-claude-duration-reveal': '120ms',
  // The sent message's flight from the composer card to its row.
  '--dsh-claude-duration-surface': '150ms',
  '--dsh-claude-duration-flight': '400ms',
  '--dsh-claude-duration-move': '200ms',
  '--dsh-claude-duration-slide': '240ms',
  // The fade the streamed characters take: characters arrive many per second, so
  // a fade as short as an entrance's ends before the next arrival and reads as a
  // swap.
  '--dsh-claude-duration-stream-fade': '360ms',
  // A process summary's count rolling from one figure to the next.
  '--dsh-claude-duration-roll': '160ms',
  '--dsh-claude-duration-step': '500ms',
  // The curves. `--ease-roll` is the slide's own and the roll's; `--ease-glide`
  // the reasoning stream's travel; `--ease-standard` the caret's blink step.
  '--dsh-claude-ease-standard': 'ease',
  '--dsh-claude-ease-out': 'ease-out',
  '--dsh-claude-ease-roll': 'cubic-bezier(0.4, 0, 0.2, 1)',
  '--dsh-claude-ease-glide': 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  // The caret's blink and the reasoning stream's hold before it lands.
  '--dsh-claude-period-blink': '1000ms',
  '--dsh-claude-period-hold': '840ms',

  // ---- the waiting line (chat-wait) ----
  // A surface leaving is shorter than its entrance.
  '--dsh-claude-duration-exit': '120ms',
  '--dsh-claude-duration-open': '250ms',
  '--dsh-claude-duration-pop': '500ms',
  // The six corner-dots loader loops, one per activity state.
  '--dsh-claude-period-dot-default': '1333.3ms',
  '--dsh-claude-period-dot-search': '666.7ms',
  '--dsh-claude-period-dot-write': '2000ms',
  '--dsh-claude-period-dot-read': '2000ms',
  '--dsh-claude-period-dot-code': '2500ms',
  '--dsh-claude-period-dot-think': '3666.7ms',
  // The hub hand-over out of one loop and in to the next.
  '--dsh-claude-duration-dot-hub-out': '180ms',
  '--dsh-claude-duration-dot-hub-in': '220ms',
  // The preview card the wait line's own sheet animates (chat-wait.css).
  '--dsh-claude-period-preview-swap': '4000ms',

  // ---- the wording swap (shared/swapping-text.ts) ----
  '--dsh-claude-duration-swap': '150ms',
  '--dsh-claude-duration-swap-gap': '50ms',

  // ---- the message growing into its row (chat-send/send-grow.ts) ----
  '--dsh-claude-duration-enter': '320ms',

  // ---- curves the ported features read ----
  '--dsh-claude-ease-in-out': 'ease-in-out',
  '--dsh-claude-ease-enter': 'cubic-bezier(0.34, 1.3, 0.64, 1)',
  '--dsh-claude-ease-spring': 'cubic-bezier(0.34, 1.45, 0.64, 1)',
  '--dsh-claude-ease-settle': 'cubic-bezier(0.22, 1, 0.36, 1)',
  // The cubic that follows (1 − cos πt) / 2.
  '--dsh-claude-ease-harmonic': 'cubic-bezier(0.37, 0, 0.63, 1)',
  // The corner-dots hub's collapse and bloom curves.
  '--dsh-claude-ease-dot-hub-out': 'cubic-bezier(0.645, 0.045, 0.355, 1)',
  '--dsh-claude-ease-dot-hub-in': 'cubic-bezier(0.215, 0.61, 0.355, 1)',

  // ---- distances and blur the waiting line travels ----
  '--dsh-claude-distance-travel': '8px',
  '--dsh-claude-distance-rise': '12px',
  '--dsh-claude-blur-soft': '2px',

  // ---- the host's own TextShimmer cadence the sweep band crosses at ----
  '--dsh-claude-period-host-sweep': '1500ms',
  '--dsh-claude-duration-host-sweep-delay': '300ms',
  '--dsh-claude-ease-host-sweep': 'steps(48, end)',

  // ---- layers ----
  // Just under the largest z-index a browser keeps, so the flying message stands above the page.
  '--dsh-claude-layer-takeover': '2147483000',
} as const

/** Every declaration the plugin writes on the root, mounted once with its stylesheets. */
export const TOKEN_CSS = `:root{${Object.entries(MOTION).map(([name, value]) => `${name}:${value}`).join(';')}}`
