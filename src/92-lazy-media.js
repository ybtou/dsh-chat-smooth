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
 * installed. Original values and written values are both remembered per
 * element in a WeakMap: teardown restores only attributes whose value is still
 * the one this module wrote (a host or reader edit made later is left alone),
 * and disconnected media is never retained.
 */

/** Attribute marking media this module has already configured. */
const LAZY_MEDIA_ATTR = 'data-dsh-motion-lazy-media'
/** Chat-flow media only: the composer, sidebar and other UI keep their own loading choices. */
const LAZY_MEDIA_SCOPE = DOM.CHAT_FLOW + ' img, ' + DOM.CHAT_FLOW + ' video'
/** Debounce for media arrivals: a burst of mounted images is handled once. */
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

/** Whether a mutation record added an image/video element or a subtree containing one. */
function lazyMediaRecordsAddMedia(records) {
  if (records === undefined || records === null) return true
  for (const record of records) {
    if (record.type !== 'childList') continue
    for (const node of record.addedNodes || []) {
      if (node === null || node.nodeType !== 1) continue
      if (lazyMediaKind(node) !== '') return true
      try { if (typeof node.querySelector === 'function' && node.querySelector('img, video') !== null) return true } catch { /* ignore */ }
    }
  }
  return false
}

function createLazyMedia() {
  /** Original and written attributes per element; never retains detached nodes. */
  let originals = new WeakMap()
  let timer = 0
  let stopBus = null
  let disposed = false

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
    const original = {}
    const applied = {}
    for (const name of LAZY_MEDIA_ATTRS) original[name] = el.hasAttribute(name) ? el.getAttribute(name) : undefined
    if (wants.loading) applied.loading = 'lazy'
    if (wants.decoding) applied.decoding = 'async'
    if (wants.preload) applied.preload = 'metadata'
    try {
      for (const name of Object.keys(applied)) el.setAttribute(name, applied[name])
      el.setAttribute(LAZY_MEDIA_ATTR, '')
      originals.set(el, { original, applied })
    } catch { /* a detached or exotic element must not stop the scan */ }
  }

  const scan = () => {
    if (disposed || document.hidden) return
    let nodes = []
    try { nodes = Array.from(document.querySelectorAll(LAZY_MEDIA_SCOPE)) } catch { return }
    for (const el of nodes) applyOne(el)
  }

  const schedule = () => {
    if (disposed || timer !== 0 || document.hidden) return
    timer = window.setTimeout(() => { timer = 0; scan() }, LAZY_MEDIA_SCAN_DELAY_MS)
  }

  const onRecords = (records) => {
    if (!lazyMediaRecordsAddMedia(records)) return
    schedule()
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
    stopBus = subscribeMutations(document.body, { childList: true, subtree: true }, onRecords)
  }
  if (!document.hidden) scan()

  return () => {
    if (disposed) return
    disposed = true
    if (timer !== 0) { window.clearTimeout(timer); timer = 0 }
    if (stopBus !== null) { stopBus(); stopBus = null }
    document.removeEventListener('visibilitychange', onVisibility)
    for (const el of document.querySelectorAll('[' + LAZY_MEDIA_ATTR + ']')) {
      try {
        const record = originals.get(el)
        if (record !== undefined) {
          for (const name of Object.keys(record.applied)) {
            // Restore only if the host or reader has not changed it since we wrote it.
            if (el.getAttribute(name) !== record.applied[name]) continue
            if (record.original[name] === undefined) el.removeAttribute(name)
            else el.setAttribute(name, record.original[name])
          }
        }
        el.removeAttribute(LAZY_MEDIA_ATTR)
      } catch { /* the node may already be gone */ }
    }
    originals = new WeakMap()
  }
}
