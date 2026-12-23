/**
 * Install every motion this bundle carries, and take them all down again.
 *
 * Each motion is switched on its own preference, and the reader's animation
 * choice is the floor: a page that asks for no motion keeps no motion, whatever
 * the stored choice says. The two entrances — a flight and a growth in place —
 * are one preference with two answers, because a message cannot both fly and
 * grow.
 */
/**
 * Answer the copied features' own preference names from this plugin's switches.
 *
 * The copied sources ask one vocabulary — `caretMotion`, `statusDetail`, and the
 * gates their installer reads — and this plugin asks another: five named motions
 * of its own. Two stores would let a reader turn an effect off in one place and
 * watch it keep running, so the bridge is the only answer they get.
 *
 * @returns the copied features' preference fields, as they stand now.
 */
function readVendorPrefs() {
  const current = readPrefs()
  const animate = !motionReduced()
  return {
    // The drawn caret is upstream's `typing` answer: motion while the reader types.
    caretMotion: current.caretFollow && animate ? 'typing' : 'off',
    // The fade, the flight and the fold stay this plugin's own: no copied feature
    // is installed for them, so these only have to be values upstream compares against.
    chatReveal: 'off',
    chatSend: false,
    // The copied follow is installed from this plugin's own switch, so the value
    // here only has to agree with it for the guard's own reads.
    chatFollow: current.smoothFollow && animate,
    chatAnimations: false,
    messageFold: false,
    reasoningDisplay: 'collapsed',
    messageEnter: 'flight',
    // Exact wording is what lets the line name the call in flight.
    statusDetail: true,
    statusMotion: 'sweep',
    chatWait: current.statusSweep && animate,
    brand: 'deepseek',
  }
}

/**
 * Publish the bridge the copied sources read.
 * @returns the release, which leaves the next install to publish its own.
 */
function installVendorPrefsBridge() {
  const host = globalThis
  host[VENDOR_PREFS_KEY] = {
    prefs: readVendorPrefs,
    subscribe: (listener) => subscribePrefs(() => { listener(readVendorPrefs()) }),
    reduced: motionReduced,
  }
  return () => {
    delete host[VENDOR_PREFS_KEY]
  }
}

/**
 * @param ctx - the Client module's context; `slots` is injected, though nothing
 *     here renders through it: every motion is a DOM effect over host content.
 * @returns the teardown, which restores every row, caret and mark it touched.
 */
function installMotion(ctx) {
  loadPrefs()

  const body = document.body
  body.setAttribute(BODY_ATTR, '')
  const syncMotionMark = () => {
    if (motionReduced()) body.setAttribute(MOTION_ATTR, 'reduced')
    else body.removeAttribute(MOTION_ATTR)
  }
  const syncRenderPerfMark = () => {
    if (prefs.testRenderPerf) body.setAttribute(RENDER_PERF_ATTR, "")
    else body.removeAttribute(RENDER_PERF_ATTR)
  }
  syncMotionMark()
  syncRenderPerfMark()

  const stopStyles = mountStylesheet()
  const stopSettingsStyles = mountSettingsStyles()
  // The three copied features carry their own sheets, tokens and swapping-text
  // parts; they mount once for the bundle's life and come off with it.
  const stopVendorStyles = __DSH_CHAT_SMOOTH_VENDOR__.mountSheet()
  const stopVendorPrefs = installVendorPrefsBridge()

  /** The motions in force right now, each with its own teardown. */
  const running = new Map()
  /** The non-motion helpers (long-chat render saving, session-list throttle), also switchable. */
  const extras = new Map()
  /** The object the flight publishes its entrance answer on, and the copied features publish their handles on. */
  const ui = {}

  // The fold's roll is what tells the follow to stand down while a row opens or closes.
  // Without it a height change reads to the follow as content growth and the slide moves the
  // column the roll is already moving.
  const stopFold = motionReduced() ? () => {} : createFoldGlide(ui)

  // The host swaps the scroll container when an answer finishes; the new one starts at the top
  // and its own restore lands well short of the end. This puts it back where the reader was.
  const stopTailRestore = createTailRestore()

  // A process member row arrives with a short fade and a small rise, so it reads as written
  // rather than as a flash beside the characters still fading in.
  const stopMemberEnter = motionReduced() ? () => {} : createMemberEnter(ui)

  // The fence and table theme, ported from upstream's typography sheet: a frame, a
  // monospaced weight, and the chip. It is not a motion, so reduced motion leaves it
  // on — a reader who asked for less animation still reads code in a rounded box.
  const stopMarkdownTheme = mountMarkdownTheme()

  // Rows outside the viewport stop being painted, which is the one real saving a long
  // conversation has: a stream still moves every row below its insertion point through

  const wants = {
    smoothFollow: () => readPrefs().smoothFollow && !motionReduced(),
    charFade: () => readPrefs().charFade && !motionReduced(),
    statusSweep: () => readPrefs().statusSweep && !motionReduced(),
    caretFollow: () => readPrefs().caretFollow && !motionReduced(),
    rowFade: () => readPrefs().rowFade && !motionReduced(),
    messageEnter: () => !motionReduced(),
  }

  const start = {
    smoothFollow() {
      // The copied follow: a spring on the scroller and a compositor glide on the
      // column. Its own guards stand it down for the reader's takeover, for the
      // reader's own message taking its place, and for a door rolling; this
      // bundle carries no fold, and the flight publishes `isEntering` for the
      // message half.
      return __DSH_CHAT_SMOOTH_VENDOR__.installFollow(ctx, ui) ?? (() => {})
    },
    charFade() {
      const stop = createRevealEngine()
      return stop === null ? () => {} : stop
    },
    statusSweep() {
      // The live turn's row is the copied waiting line: its loader, wording, live
      // clock, sweep band and the pin that keeps it still under a stream.
      return __DSH_CHAT_SMOOTH_VENDOR__.installWait(ctx, ui) ?? (() => {})
    },
    caretFollow() {
      return __DSH_CHAT_SMOOTH_VENDOR__.installCaret(ctx, ui) ?? (() => {})
    },
    rowFade() {
      // Rows arriving into a process group or a call fade in, and a row the host
      // unmounts is put back for the length of its fade so the rows under it do
      // not jump.
      return __DSH_CHAT_SMOOTH_VENDOR__.installRise(ctx, ui) ?? (() => {})
    },
    messageEnter() {
      return installMessageSend(ui)
    },
  }

  /** True while the background-sleep experiment has parked the long-chat helper. */
  let deepAsleep = false
  /** Set at teardown so a parked helper waking up never reinstalls anything. */
  let disposing = false
  /** Park and wake the helper a hidden page no longer needs. */
  const backgroundSleepStart = () => createBackgroundSleep(
    () => { deepAsleep = true; if (!disposing) reconcileExtras() },
    () => { deepAsleep = false; if (!disposing) reconcileExtras() },
  )

  // Non-motion helpers, each switched by its own preference and never gated by
  // the reader's animation choice: skipping off-screen layout, coalescing a
  // sidebar store publish, loading media on demand and parking a hidden page
  // are not animations.
  const extraStart = {
    longChatRender: () => createLongChatRender(),
    sessionListGate: () => createSessionListGate(ctx),
    lazyMedia: () => createLazyMedia(),
    backgroundSleep: () => backgroundSleepStart(),
    cssDefuse: () => createCssDefuse(),
    lightGuardCss: () => createLightGuardCss(),
    streamTrim: () => createStreamTrim(),
    claudeFont: () => createClaudeFonts(),
    antigravityComposer: () => createAntigravityComposer(),
    rippleBackground: () => __DSH_CHAT_SMOOTH_VENDOR__.installRipple(),
    hoverPreviewGuard: () => createHoverPreviewGuard(),
  }
  const extraWants = {
    longChatRender: () => readPrefs().testRenderPerf && readPrefs().longChatRender && !deepAsleep,
    sessionListGate: () => readPrefs().testPerfBoost && readPrefs().sessionListGate,
    lazyMedia: () => readPrefs().testLazyMedia,
    backgroundSleep: () => readPrefs().testBackgroundSleep,
    cssDefuse: () => readPrefs().cssDefuse,
    lightGuardCss: () => readPrefs().lightGuardCss,
    streamTrim: () => readPrefs().streamTrim,
    claudeFont: () => readPrefs().claudeFont,
    antigravityComposer: () => readPrefs().antigravityComposer,
    rippleBackground: () => readPrefs().rippleBackground,
    hoverPreviewGuard: () => readPrefs().hoverPreviewGuard,
  }
  const reconcileExtras = () => {
    for (const [name, stop] of Array.from(extras)) {
      if (extraWants[name] === undefined || extraWants[name]()) continue
      stop()
      extras.delete(name)
    }
    for (const name of Object.keys(extraStart)) {
      if (extras.has(name)) continue
      if (!extraWants[name]()) continue
      extras.set(name, extraStart[name]())
    }
  }

  const reconcile = () => {
    for (const [name, stop] of Array.from(running)) {
      if (wants[name] === undefined || wants[name]()) continue
      stop()
      running.delete(name)
    }
    for (const name of Object.keys(start)) {
      if (running.has(name)) continue
      if (!wants[name]()) continue
      running.set(name, start[name]())
    }
  }

  reconcile()
  reconcileExtras()

  const stopPrefs = subscribePrefs(() => {
    syncMotionMark()
    syncRenderPerfMark()
    reconcile()
    reconcileExtras()
  })

  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
  const onMedia = () => {
    refreshSystemReduced()
    syncMotionMark()
    syncRenderPerfMark()
    reconcile()
    reconcileExtras()
  }
  if (media !== null) media.addEventListener('change', onMedia)

  /**
   * A small handle for a reader or a verification script: read or change the
   * motions without a reload, which is also how a still page is checked.
   */
  const stopSettings = installSettings(ctx)

  /** The small handle ... */
  const api = {
    prefs: () => ({ ...readPrefs() }),
    set: (patch) => writePrefs(patch),
    reset: () => writePrefs({ ...DEFAULT_PREFS }),
    motions: () => Array.from(running.keys()),
    extras: () => Array.from(extras.keys()),
    stream: () => streamTrimStats(),
    version: API_VERSION,
  }
  globalThis.__DSH_CHAT_SMOOTH__ = api

  return () => {
    disposing = true
    if (media !== null) media.removeEventListener('change', onMedia)
    stopPrefs()
    for (const [name, stop] of Array.from(running)) {
      stop()
      running.delete(name)
    }
    for (const [name, stop] of Array.from(extras)) {
      stop()
      extras.delete(name)
    }
    delete globalThis.__DSH_CHAT_SMOOTH__
    body.removeAttribute(BODY_ATTR)
    body.removeAttribute(MOTION_ATTR)
    body.removeAttribute(RENDER_PERF_ATTR)
    stopSettings()
    stopSettingsStyles()
    stopStyles()
    stopFold()
    stopTailRestore()
    stopMemberEnter()
    stopMarkdownTheme()
    stopVendorStyles()
    stopVendorPrefs()
    // Anything a rejected flight or a copied feature's torn-down layer left
    // behind is taken off here, so a disabled bundle leaves the page as it found it.
    for (const row of document.querySelectorAll('[' + FLYING_ATTR + ']')) row.removeAttribute(FLYING_ATTR)
    for (const ghost of document.querySelectorAll('[' + GHOST_ATTR + ']')) ghost.remove()
    for (const row of document.querySelectorAll('[' + ENTER_ATTR + ']')) row.removeAttribute(ENTER_ATTR)
    for (const layer of document.querySelectorAll('[' + VENDOR_CARET_LAYER_ATTR + ']')) layer.remove()
    for (const scroller of document.querySelectorAll('[' + READER_HOLD_ATTR + ']')) scroller.removeAttribute(READER_HOLD_ATTR)
    for (const column of document.querySelectorAll('[' + FOLLOW_HOLD_ATTR + ']')) column.removeAttribute(FOLLOW_HOLD_ATTR)
    for (const node of document.querySelectorAll('[' + REVEAL_RUN_ATTR + '], [' + REVEAL_COLOR_KEY_ATTR + ']')) {
      node.removeAttribute(REVEAL_RUN_ATTR)
      node.removeAttribute(REVEAL_COLOR_KEY_ATTR)
    }
    for (const sheet of document.querySelectorAll('style[data-dsh-motion-reveal-colors]')) sheet.remove()
  }
}
