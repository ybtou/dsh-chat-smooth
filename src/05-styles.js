/**
 * The stylesheet, injected once for the bundle's whole life.
 *
 * Every rule is scoped under the body mark this bundle writes, so a page without
 * the bundle carries none of them. Transform-only rules run on the compositor;
 * the two animated properties that cannot (a corner radius) say so where they
 * are written.
 */
const STYLE_ID = 'dsh-chat-smooth-style'
/** The fade's step rules, mounted with the reveal engine and taken off with it. */
const REVEAL_STYLE_ID = 'dsh-chat-smooth-reveal-steps'
/**
 * How many steps the fade is drawn in. One highlight and one rule per step.
 *
 * The fade is per character, and a step is the finest difference the eye can be
 * shown: two characters in the same step are the same colour, however far apart
 * they started. So the step count is how many characters can be seen fading at
 * once, each a little ahead of the one before it. With eight, a stream of three
 * hundred characters a second — a third of a second of fade, about a hundred
 * characters on screen mid-fade — put a dozen neighbours in one step, and they
 * read as one piece lighting up. Declared here because the step rules are built
 * below, before the fragment that paces them is joined.
 */
const CHAT_REVEAL_STEPS = 16
/**
 * How much of its own colour a character already shows at the faintest step.
 *
 * Upstream starts from nothing, which is right for a renderer that writes the
 * characters itself: there, a character that has not been written yet does not
 * exist. Here the host writes and lays them out first, so a step at zero alpha
 * is a hole in a line whose place is already reserved — the blank region grows
 * under text that arrives faster than it is revealed. A quarter is faint enough
 * to read as "just arrived" and solid enough that a queued character is seen.
 */
const REVEAL_FLOOR = 0.25

/**
 * The step table, generated from the fade's own curve so the two cannot
 * disagree: a step that has reached `t` of the fade holds `1 - (1 - t)²` of the
 * character's colour.
 *
 * The subject is the element this engine marked, and nothing else. It used to
 * also require a streaming ancestor, so that a page with no stream carried no
 * matching rules; but the host takes the streaming mark off the moment an answer
 * ends, while the characters of that answer are still partway through their fade.
 * Every step rule stopped matching at once and the whole answer dropped to its
 * solid colour in one frame — the tail of every answer flashed. The mark this
 * engine writes is only ever on the elements it is painting, which is the scope
 * the rule actually needs.
 */
const REVEAL_STEP_RULES = (() => {
  const scope = 'body[data-dsh-motion-smooth] [data-dsh-motion-reveal-run]'
  const rules = []
  // A character whose turn has not come yet is drawn in no colour at all. The
  // host lays the whole batch out at once, so without this the entire arrival
  // appears in one frame at the faintest step — a paragraph of grey placeholders
  // that then crisps up. Invisible until its turn is what makes the answer arrive
  // character by character, with the space already reserved for it.
  rules.push(scope + '::highlight(' + REVEAL_PENDING_HIGHLIGHT + ') { color: transparent; }')
  for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
    const reached = step / (CHAT_REVEAL_STEPS - 1)
    const color = 'var(--dsh-motion-reveal-color, currentColor)'
    // The last step is the element's own opaque colour; mixing it with
    // transparent at 100% is the same paint through a needless colour-mix.
    const value = step === CHAT_REVEAL_STEPS - 1
      ? color
      : 'color-mix(in srgb, ' + color + ' ' + ((REVEAL_FLOOR + (1 - REVEAL_FLOOR) * (1 - (1 - reached) ** 2)) * 100).toFixed(2) + '%, transparent)'
    rules.push(scope + '::highlight(dsh-motion-reveal-' + step + ') { color: ' + value + '; }')
  }
  return rules.join('\n')
})()

const STYLES = `
:root {
  --dsh-claude-duration-instant: 80ms;
  --dsh-claude-duration-reveal: 120ms;
  --dsh-claude-duration-stream-fade: 360ms;
  --dsh-claude-duration-enter: 320ms;
  --dsh-claude-duration-surface: 150ms;
  --dsh-claude-duration-slide: 240ms;
  --dsh-claude-duration-flight: 400ms;
  --dsh-claude-period-host-sweep: 1500ms;
  --dsh-claude-duration-host-sweep-delay: 300ms;
  --dsh-claude-period-blink: 1000ms;
  --dsh-claude-ease-out: ease-out;
  --dsh-claude-ease-enter: cubic-bezier(0.34, 1.3, 0.64, 1);
  --dsh-claude-ease-glide: cubic-bezier(0.22, 0.61, 0.36, 1);
  --dsh-claude-ease-standard: ease;
  --dsh-claude-ease-host-sweep: steps(48, end);
}

/* ---------- folding row height ---------- */
/* Suspend native scroll anchoring on the conversation scroller while a
   disclosure's height animation runs; Chrome would otherwise move scrollTop
   against the rolling edge on every frame. */
body[data-dsh-motion-smooth] [data-conversation-scroll][data-dsh-motion-fold-rolling] {
  overflow-anchor: none;
}

/* ---------- the message flight ---------- */

/* The destination keeps its box and its layout, so the stand-in measures the
   place it is flying to; only its paint is taken away. */
body[data-dsh-motion-smooth] [data-dsh-motion-send-flight] {
  visibility: hidden;
}

/* The stand-in sits above the page's stacking contexts for the length of one
   flight, and is inert: it is a picture, never a handle. */
body[data-dsh-motion-smooth] [data-dsh-motion-send-ghost] {
  z-index: 60;
  pointer-events: none;
}

/* The imitation ancestor chain carries an ancestor's classes so its descendant
   rules match again; its own pseudo-elements would paint across the stand-in. */
body[data-dsh-motion-smooth] [data-dsh-motion-send-ghost] [data-dsh-motion-send-link]::before,
body[data-dsh-motion-smooth] [data-dsh-motion-send-ghost] [data-dsh-motion-send-link]::after {
  content: none;
}

/* The other answer to the same question: the row grows where it landed. Only a
   fresh replacement row carries the mark, never a row restored from history. */
body[data-dsh-motion-smooth] [data-dsh-motion-message-enter] {
  transform-origin: 100% 100%;
  animation: dsh-motion-enter-grow var(--dsh-claude-duration-enter) var(--dsh-claude-ease-enter) both;
}

@keyframes dsh-motion-enter-grow {
  from { transform: scale(0.92); opacity: 0.35; }
  to { transform: scale(1); opacity: 1; }
}

/* ---------- the character fade's step rules ---------- */
/* ::highlight() accepts no opacity, so the fade rides on colour, one rule per
   step, walked evenly in time; the curve is the square of the remaining share.
   All sixteen steps stay: every step is another rule the page re-matches, and
   the step count is the fade's visible resolution. The subject is the element
   the reveal paints text in, never "anything under the streaming block": a
   broader subject re-matches every element below it on each batch, which
   measures as the whole page's style recalculation while a stream runs.

   These rules mount with the reveal engine and come off with it, so a page that
   shows no fade carries none of them. */

/* ---------- the reader's animation choice ---------- */
/* A page that asks for no motion keeps every position and loses every
   animation: the band has nothing to show once it stops, so it leaves the page
   rather than resting over words it no longer crosses. */

body[data-dsh-motion-smooth][data-dsh-motion="reduced"] [data-dsh-motion-message-enter] {
  animation: none;
}

@media (prefers-reduced-motion: reduce) {
  body[data-dsh-motion-smooth] [data-dsh-motion-message-enter] {
    animation: none;
  }
}

/* ---------- long-conversation render saving (content-visibility) ---------- */
/* Each row and each chunk carries the content-box height this bundle measured
   for it, written inline as a literal (a var() is re-resolved for every
   skipped box on every style pass). The rules below only supply the fallback
   for the one frame before that measurement lands. Off-screen rows skip
   layout and paint; ResizeObserver corrects a pin while the row is rendered.
   Rows and chunks use two separate marks; a reasoning block and a code-block
   pre share the chunk mark, but neither can inherit a row's placeholder. */
body[data-dsh-motion-smooth][${RENDER_PERF_ATTR}] [data-dsh-motion-row] {
  content-visibility: auto;
  contain-intrinsic-block-size: auto 200px;
}
body[data-dsh-motion-smooth][${RENDER_PERF_ATTR}] [data-dsh-motion-chunk] {
  content-visibility: auto;
  contain-intrinsic-block-size: auto 120px;
}
/* A streaming reasoning body is never pinned block by block: every token
   would invalidate every placeholder. It only gets layout containment, so
   the reflow stays inside the body until the turn settles and the first
   post-settle scan pins its blocks. */
body[data-dsh-motion-smooth][${RENDER_PERF_ATTR}] [data-variant="think"][data-state="running"] [data-markdown-variant="compact"],
body[data-dsh-motion-smooth][${RENDER_PERF_ATTR}] [data-streaming] [data-markdown-variant="compact"] {
  contain: layout;
}
/* The trajectory table rebuilds its rows every frame; a static rule is the
   only mark that survives. It is enabled on <body> only while a non-virtualized
   trajectory port is present (rc.3 uses [data-virtual-spacer] when it
   virtualizes), and it skips only the content cell so the event cell's
   intentionally overflowing rails are never clipped. */
body[data-dsh-motion-smooth][data-dsh-motion-traj-static] [data-trajectory-scroll] tbody tr[data-record-index]:not([data-turn-start]):not([data-terminal-request-boundary]):not([data-request-only]):not([data-collapsed-summary]) > td:last-child {
  content-visibility: auto;
  contain-intrinsic-block-size: auto 30px;
}
/* Composer reflows stay local. contain:style only — layout/paint containment
   would turn the card into the containing block for its fixed popovers. */
body[data-dsh-motion-smooth][${RENDER_PERF_ATTR}] [data-composer-card] {
  contain: style;
}
/* ---------- background parking (hidden page) ---------- */
/* While the page is hidden no one can see these animations; parking them keeps
   the browser from advancing motion the reader is not watching. The mark is on
   <html> and is removed the moment the page is visible again. */
html[data-dsh-motion-parked] body[data-dsh-motion-smooth] *,
html[data-dsh-motion-parked] body[data-dsh-motion-smooth] *::before,
html[data-dsh-motion-parked] body[data-dsh-motion-smooth] *::after {
  animation-play-state: paused !important;
  transition-duration: 0s !important;
}
`

/** Mount the stylesheet; the answer unmounts it. */
function mountStylesheet() {
  const existing = document.getElementById(STYLE_ID)
  if (existing !== null) return () => {}
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = STYLES
  document.head.appendChild(style)
  return () => {
    style.remove()
  }
}

/**
 * Mount the fade's step rules; the answer takes them off again.
 *
 * They mount with the reveal engine and come off with it, so a page that shows
 * no fade carries none of them: each rule is one more thing the browser
 * re-matches over the streaming answer's elements.
 */
function mountRevealSteps() {
  const existing = document.getElementById(REVEAL_STYLE_ID)
  if (existing !== null) return () => {}
  const style = document.createElement('style')
  style.id = REVEAL_STYLE_ID
  style.textContent = REVEAL_STEP_RULES
  document.head.appendChild(style)
  return () => {
    style.remove()
  }
}
