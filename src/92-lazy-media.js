/**
 * Chat media on demand.
 *
 * Ported from two MIT DSH performance plugins and merged into one switch:
 *   - dsh-qingzhou (TsubasaKotori) M6 — img loading=lazy / decoding=async and
 *     pausing video while the page is hidden.
 *   - dsh-perf-doctor (xiaobu573040026) lazyMedia — img loading=lazy /
 *     decoding=async and video preload=metadata.
 *
 * The browser decides when to load and decode; no IntersectionObserver is
 * installed. Every attribute written here is recorded first and restored to
 * the exact original state (present with value, or absent) on teardown, so
 * switching the experiment off leaves the host's own attributes untouched.
 */

/** Attribute marking media this module has already configured. */
const LAZY_MEDIA_ATTR = 'data-dsh-motion-lazy-media'
/** Chat-flow media only: the composer, sidebar and other UI keep their own loading choices. */
const LAZY_MEDIA_SCOPE = DOM.CHAT_FLOW + ' img, ' + DOM.CHAT_FLOW + ' video'
/** Debounce for mutations: a stream writes text nodes, not media; a mount batch is handled once. */
const LAZY_MEDIA_SCAN_DELAY_MS = 600
/** The attributes this module may write, checked and restored by name. */
const LAZY_MEDIA_ATTRS = ['loading', 'decoding', 'preload']

/**
 * Whether an element is a chat image or video this module can configure.
 * @param el - element from the scoped query.
 * @returns 'img' | 'video' | ''.
 */
function lazyMediaKind(el) {
  const tag = String(el.tagName || '').toUpperCase()
  if (tag === 'IMG') return 'img'
  if (tag === 'VIDEO') return 'video'
  return ''
}

function createLazyMedia() {
  /** Original attribute state for every element this module wrote. */
  const originals = new Map()
  let timer = 0
  let stopBus = null
  let disposed = false

  const remember = (el) => {
    const record = {}
    for (const name of LAZY_MEDIA_ATTRS) record[name] = el.hasAttribute(name) ? el.getAttribute(name) : undefined
    originals.set(el, record)
    return record
  }

  /**
   * Configure one media element. Host-set attributes win: only an absent
   * attribute is filled in, so an eager image the host or a reader asked for
   * stays eager.
   */
  const applyOne = (el) => {
    if (el.hasAttribute(LAZY_MEDIA_ATTR)) return
    const kind = lazyMediaKind(el)
    if (kind === '') return
    const wants = kind === 'img'
      ? { loading: !el.hasAttribute('loading'), decoding: !el.hasAttribute('decoding') }
      : { preload: !el.hasAttribute('preload') }
    if (!wants.loading && !wants.decoding && !wants.preload) return
    remember(el)
    try {
      if (wants.loading) el.setAttribute('loading', 'lazy')
      if (wants.decoding) el.setAttribute('decoding', 'async')
      if (wants.preload) el.setAttribute('preload', 'metadata')
      el.setAttribute(LAZY_MEDIA_ATTR, '')
    } catch { /* a detached or exotic element must not stop the scan */ }
  }

  const scan = () => {
    if (disposed) return
    if (document.hidden) return
    let nodes = []
    try { nodes = Array.from(document.querySelectorAll(LAZY_MEDIA_SCOPE)) } catch { return }
    for (const el of nodes) applyOne(el)
  }

  const schedule = () => {
    if (disposed || timer !== 0 || document.hidden) return
    timer = window.setTimeout(() => { timer = 0; scan() }, LAZY_MEDIA_SCAN_DELAY_MS)
  }

  /** A hidden page has nobody watching a video; stop the decoder work. */
  const pauseVideos = () => {
    let videos = []
    try { videos = Array.from(document.querySelectorAll(LAZY_MEDIA_SCOPE)) } catch { return }
    for (const el of videos) {
      if (lazyMediaKind(el) !== 'video') continue
      try {
        if (el.paused === false && typeof el.pause === 'function') el.pause()
      } catch { /* ignore */ }
    }
  }

  const onVisibility = () => {
    if (document.hidden) pauseVideos()
    else schedule()
  }

  document.addEventListener('visibilitychange', onVisibility)
  if (typeof subscribeMutations === 'function') {
    stopBus = subscribeMutations(document.body, { childList: true, subtree: true }, schedule)
  }
  if (!document.hidden) scan()

  return () => {
    if (disposed) return
    disposed = true
    if (timer !== 0) { window.clearTimeout(timer); timer = 0 }
    if (stopBus !== null) { stopBus(); stopBus = null }
    document.removeEventListener('visibilitychange', onVisibility)
    for (const [el, record] of originals) {
      try {
        for (const name of LAZY_MEDIA_ATTRS) {
          if (record[name] === undefined) el.removeAttribute(name)
          else el.setAttribute(name, record[name])
        }
        el.removeAttribute(LAZY_MEDIA_ATTR)
      } catch { /* the node may already be gone */ }
    }
    originals.clear()
  }
}
