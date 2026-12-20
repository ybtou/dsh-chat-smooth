/**
 * Bundle scope: the guard, the preference store, and the marks the stylesheet
 * hangs its rules on.
 *
 * Every mark this bundle writes starts with `data-dsh-motion-`, and every class
 * with `dsh-motion-`; the motion tokens keep their `--dsh-claude-*` names so the
 * stylesheet and this script read one table.
 */

/** Set on <body> while the bundle is installed; every rule is scoped under it. */
const BODY_ATTR = 'data-dsh-motion-smooth'
/** The reader's animation choice, as this bundle's rules read it: '' or 'reduced'. */
const MOTION_ATTR = 'data-dsh-motion'
/** A real message row hidden behind its stand-in while the message flies. */
const FLYING_ATTR = 'data-dsh-motion-send-flight'
/** The stand-in that flies; removed when the flight settles. */
const GHOST_ATTR = 'data-dsh-motion-send-ghost'
/** One link of the stand-in's imitation ancestor chain. */
const SEND_LINK_ATTR = 'data-dsh-motion-send-link'
/** A fresh row growing where it landed (the other entrance the preference offers). */
const ENTER_ATTR = 'data-dsh-motion-message-enter'
/** A message the fold holds, flown as the folded message it will stand as. */
const FOLD_ATTR = 'data-dsh-claude-fold'
/** The conversation scroller while the reader holds a position away from the tail. */
const READER_HOLD_ATTR = 'data-dsh-motion-reader-hold'
/** The streaming column while a door rolls, so the waiting line's pin stands through it. */
const FOLLOW_HOLD_ATTR = 'data-dsh-motion-follow-hold'
/** The vendored caret's own drawn layer: a stand-in for the native caret, never part of a cloned card. */
const VENDOR_CARET_LAYER_ATTR = 'data-dsh-claude-caret-layer'
/** Where the copied sources read this plugin's switches; written before any of them is installed. */
const VENDOR_PREFS_KEY = '__DSH_CHAT_SMOOTH_PREFS__'
/** Slides each streaming container's step rules (the fade's subject). */
const REVEAL_RUN_ATTR = 'data-dsh-motion-reveal-run'
/** Reads the fade's own colour off an element. */
const REVEAL_COLOR_VAR = '--dsh-motion-reveal-color'
/** Names which generated rule carries an element's colour. */
const REVEAL_COLOR_KEY_ATTR = 'data-dsh-motion-reveal-c'
/** One highlight per step, registered once and re-filled every frame. */
const REVEAL_HIGHLIGHT_PREFIX = 'dsh-motion-reveal-'
/** The characters whose turn has not come yet: drawn in no colour, so they appear one by one. */
const REVEAL_PENDING_HIGHLIGHT = 'dsh-motion-reveal-pending'
/** A probe host or a stand-in fragment: the shared bus must not treat it as page change. */
const QUIET_ATTR = 'data-dsh-motion-quiet'

/**
 * The motions this bundle carries, each switched independently. The flight and
 * the growing entrance are the two answers to one question, so the preference
 * names which answer is in force.
 */
const DEFAULT_PREFS = {
  /** Messages fly from the composer to their row. Off means the row grows in place. */
  messageEnter: 'fly',
  /** The chat area follows the tail on a spring instead of jumping. */
  smoothFollow: true,
  /** New characters arrive faint and settle to their own colour. */
  charFade: true,
  /** The live turn's row: its loader, wording, clock, sweep band, and its pin to the scroller's bottom. */
  statusSweep: true,
  /** The composer's caret is drawn here so it can travel between places. */
  caretFollow: true,
  /** A transcript row fades in as it arrives, and fades out before it leaves. */
  rowFade: true,
  /** Long conversations: off-screen rows, reasoning blocks and code blocks skip layout and paint. */
  longChatRender: true,
  /** Session list: projection-only store updates are coalesced to at most one a second. */
  sessionListGate: true,
  /** Test: the 9416233 perf-boost migration set, currently just the session-list gate. */
  testPerfBoost: true,
  /** Test: the aa84736 render-cache/CV migration set, covering long-chat and :has() removal. */
  testRenderPerf: true,
  /** Test: qingzhou M6 + perf-doctor lazyMedia — chat images/videos load on demand and hidden videos pause. */
  testLazyMedia: true,
  /** Test: qingzhou deep sleep + perf-doctor pauseHidden — park our animations and helper after the page hides. */
  testBackgroundSleep: true,
  /** Test: dsh-perf-freeze — defuse host CSS rules that amplify one class change into a tree-wide restyle. */
  cssDefuse: true,
  /** Test: dsh-light-guard — skip layout and paint for off-screen chat turns and tool step groups. */
  lightGuardCss: true,
  /** Test: dsh-light-guard — clamp the loaded history window and trim oversized display payloads. */
  streamTrim: true,
  /** Global Claude typeface preset: UI sans, prose serif, code mono; OFL look-alikes ship with the bundle. */
  claudeFont: true,
  /** Antigravity-style composer skin (embedded from DawnFz/dsh-antigravity-theme): double-bezel card, tray, toolbar order, send/stop controls. */
  antigravityComposer: true,
  /** Ripple glyph background (ported from nwflower/dsh-claude-style home-ripple): live on the hero and active conversation pages. */
  rippleBackground: true,
  /** Sidebar hover preview guard (ported from liyolin/dsh-we-scroll-guard): skip HoverCard previews on sidebar rows to avoid repeated geometry reads. */
  hoverPreviewGuard: true,
  /** The reader's own reduced-motion choice; the system setting is a separate floor. */
  reducedMotion: false,
}

const ENTER_MODES = { FLY: 'fly', GROW: 'grow' }

/** Where a reader's own preference is kept; a page without storage keeps the defaults. */
const PREFS_KEY = 'dsh-chat-smooth:prefs'
const RENDER_PERF_ATTR = 'data-dsh-motion-render-perf'

const prefs = { ...DEFAULT_PREFS }
const prefListeners = []

/** Cached system preference: hot paths ask this on every frame, so it is refreshed on load and on change. */
let systemReduced = false

function refreshSystemReduced() {
  systemReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  return systemReduced
}

function mediaReduced() {
  return systemReduced
}

function readStoredPrefs() {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (raw === null) return {}
    const parsed = JSON.parse(raw)
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    // Storage can be denied or hold a value another version wrote; the defaults
    // are a complete answer, so the read stops here.
    return {}
  }
}

function loadPrefs() {
  refreshSystemReduced()
  const stored = readStoredPrefs()
  for (const key of Object.keys(DEFAULT_PREFS)) {
    if (typeof stored[key] === typeof DEFAULT_PREFS[key]) prefs[key] = stored[key]
  }
  // The stored flag is the reader's own switch. The system choice is applied
  // by motionReduced() as a floor, so it never overwrites what they chose.
  prefs.reducedMotion = stored.reducedMotion === true
  return prefs
}

function readPrefs() {
  return prefs
}

/** Whether the reader asked for no animation: every motion reads this one answer. */
function motionReduced() {
  return systemReduced || prefs.reducedMotion === true
}

function writePrefs(patch) {
  Object.assign(prefs, patch)
  // The whole answer is stored, not the patch: a page that changed one motion
  // and was reloaded must keep the motions it changed before it, including the
  // reader's own reduced-motion switch.
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // A denied write leaves the change in force for this page; the next page
    // reads the stored answer, which is the one worth persisting.
  }
  for (const listener of prefListeners.slice()) listener()
}

function subscribePrefs(listener) {
  prefListeners.push(listener)
  return () => {
    const at = prefListeners.indexOf(listener)
    if (at >= 0) prefListeners.splice(at, 1)
  }
}

/** Report a failure where it happened; the bus and the frame isolate their callers. */
function reportError(error) {
  if (typeof globalThis.reportError === 'function') {
    globalThis.reportError(error)
    return
  }
  queueMicrotask(() => {
    throw error
  })
}

function markQuiet(element) {
  element.setAttribute(QUIET_ATTR, '')
  return element
}

function isQuiet(node) {
  if (!(node instanceof Element)) return false
  return node.closest('[' + QUIET_ATTR + ']') !== null
}
