import { findComposerCard, hostLocale } from './host'
import type { HostContext } from './host'
import { observeSize, subscribeMutations } from './bus'
import { requestFrame } from './frame'
import { createGlobalRoutes } from './scheduler/routes'
import { contentOnlyOf, createPasses } from './scheduler/pass'
import { createViewportFrames } from './scheduler/viewport'
import type { FeatureHandle, FeatureHook, SchedulerSources, SchedulerUi } from './scheduler/types'

export type {
  ChangeSource,
  CloseReason,
  Dispatch,
  FeatureHandle,
  FeatureHook,
  RepositionReason,
  SchedulerCalls,
  SchedulerSources,
  SchedulerUi,
  ViewportReason,
} from './scheduler/types'
export { reportFeatureFailure } from './scheduler/types'

/**
 * The feature scheduler (D40, D73): one pass a frame over every installed
 * feature's handle, and the page-wide events (presses, keys, focus, resize,
 * scroll) routed to the handles that listen. The engine knows the hooks a
 * handle may carry; which features exist, and what makes their copy change, are
 * the skin's to hand over.
 *
 * What a pass is made of — the two phases and the failures that retire a
 * feature — is in `scheduler/pass.ts`; the listeners are in
 * `scheduler/routes.ts`; the coalesced resize and scroll frame is in
 * `scheduler/viewport.ts`. What stays here is the assembly: the pass queue, the
 * subscriptions that ask for a pass, and the teardown that takes them all back.
 */

/**
 * @param features - every feature's `ui` handle name, in install order: a
 *     switched feature comes and goes during the generation, so each use
 *     checks whether the handle exists.
 */
export function installScheduler<Name extends string>(ctx: HostContext, ui: SchedulerUi<Name>, features: Name[], sources: SchedulerSources) {
  // The pass state comes first: subscribing to the preferences below can call
  // schedule() before this function returns (a settings form that is already
  // served answers synchronously — a hot reload does exactly that).
  let scheduled = false
  /** Cancels the frame the pending pass waits on, so the teardown can cancel it. */
  let cancelPass: (() => void) | null = null
  /** Set by the teardown: no pass may be scheduled, or run, after it. */
  let stopped = false
  /** Whether everything that asked for the pending pass was a batch inside the conversation column. */
  let passContentOnly = false

  /** The handle a feature registered under `name`, while that feature is installed. */
  function handleOf(name: Name): FeatureHandle | undefined {
    return ui[name]
  }

  /**
   * Call one hook on every installed feature that implements it, in FEATURES
   * order. The handles are read at the call, so a feature switched on or off
   * during the generation is heard or skipped without any index to keep. Each
   * call is isolated (D12): one route that throws must not keep the rest of the
   * page's features from hearing the same event.
   */
  function dispatch<K extends FeatureHook>(hook: K, ...args: Parameters<NonNullable<FeatureHandle[K]>>) {
    for (const name of features) {
      const handle = handleOf(name)
      const call = handle?.[hook] as ((...args: unknown[]) => void) | undefined
      if (!handle || typeof call !== 'function') continue
      try {
        call.apply(handle, args)
      } catch (error) {
        reportError(error)
      }
    }
  }

  const passes = createPasses({ features, handleOf, retire: ui.retire })
  const routes = createGlobalRoutes({
    dispatch,
    each(listener) {
      for (const name of features) {
        const handle = handleOf(name)
        if (handle) listener(handle)
      }
    },
  })
  const viewport = createViewportFrames(dispatch)
  routes.add()
  viewport.add()

  // A locale switch has to rebuild rows a popover already painted, so the copy
  // sources subscribe here rather than being read at render time only.
  function onCopyChange() {
    dispatch('onCopyChange')
    schedule()
  }
  // Without a locale service the picker keeps the fallback language.
  const localeService = hostLocale(ctx)
  const localeUnsubscribe = typeof localeService?.subscribe === 'function' ? localeService.subscribe(onCopyChange) : null

  // The skin's copy sources gate the stylesheet and this scheduler both. The
  // first preference read also arrives through here, which is what replaces the
  // defaults with the stored values.
  const copyUnsubscribes = sources.copyChange.map((source) => source(onCopyChange))
  sources.start()

  // Under "follow the system", the system's own reduced-motion flip is a
  // preference change like any other.
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  function onSystemMotionChange() {
    sources.systemMotionChanged()
    schedule()
  }
  motionQuery.addEventListener('change', onSystemMotionChange)

  // The account's name and the launcher's contract land after the first pass
  // too: they ask for a pass and nothing more.
  const refreshUnsubscribes = sources.refresh.map((source) => source(() => { schedule() }))

  let observedCard: HTMLElement | null = null
  /** Stops watching the observed card's size. */
  let stopCardSize: (() => void) | null = null
  // The card resizing moves the anchors pinned to it with no window resize:
  // re-pin in the same frame, or a JS-pinned control trails the reflow.
  const onCardResize = () => { dispatch('reposition', 'composer', []) }

  /** Chat streaming mutates the tree constantly; coalesce to one pass a frame. */
  function schedule(options?: { contentOnly?: boolean }) {
    if (stopped) return
    if (scheduled) {
      // A reason that reads the whole page joins the pass already queued.
      if (options?.contentOnly !== true) passContentOnly = false
      return
    }
    scheduled = true
    passContentOnly = options?.contentOnly === true
    // The pass measures in the read phase and writes in the write phase, so a
    // feature that reads a box reads the layout the frame started with, and
    // every measurement happens before any feature's write can invalidate it
    // (D40). The flag says whether this frame's read phase ran, so a task
    // cancelled between the phases writes from the previous measurements.
    let measured = false
    cancelPass = requestFrame({
      read() {
        measured = true
        if (stopped) return
        const content = passContentOnly
        for (const name of features) {
          if (content && handleOf(name)?.skipOnContentOnly === true) continue
          passes.runMeasure(name)
        }
      },
      write() {
        scheduled = false
        cancelPass = null
        if (stopped) return
        // A stand-in page counts scheduler passes, not frames: a feature that
        // paints its own frames (the effort field's canvas) asks the page for a
        // frame every tick, and the probe's settle rule must still see the skin
        // as quiet once the passes stop (D92).
        if ((window as unknown as { __dshStandIn?: unknown }).__dshStandIn === true) {
          const counts = window as unknown as { __dshClaudePasses?: number }
          counts.__dshClaudePasses = (counts.__dshClaudePasses ?? 0) + 1
        }
        const content = passContentOnly
        passContentOnly = false
        if (!measured) {
          // The write phase is running without this frame's read phase (the
          // task was queued after the frame's reads): measure now, before any
          // feature writes.
          for (const name of features) {
            if (content && handleOf(name)?.skipOnContentOnly === true) continue
            passes.runMeasure(name)
          }
        }
        for (const name of features) {
          if (content && handleOf(name)?.skipOnContentOnly === true) continue
          passes.runSync(name)
        }
        const currentCard = findComposerCard()
        if (currentCard !== observedCard) {
          if (stopCardSize !== null) stopCardSize()
          stopCardSize = null
          observedCard = currentCard
          if (observedCard) stopCardSize = observeSize(observedCard, onCardResize)
        }
      },
    })
  }
  ui.schedule = schedule

  // Every change under <body> asks for a pass, the skin's own quiet writes
  // (QUIET_ATTR) aside: the caret motion measures through probes and redraws
  // per frame, and without this every keystroke would schedule a pass for work
  // no feature reads. A batch the conversation column holds alone (streaming)
  // asks for the pass its readers need and skips the page-wide ones.
  const stopMutations = subscribeMutations(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
    // Only the two attributes a paint depends on: the shipped trigger carries
    // the current preset in its aria-label, the conversation tabs the view in
    // aria-selected.
    attributeFilter: ['aria-label', 'aria-selected'],
    skipQuiet: true,
  }, records => schedule({ contentOnly: contentOnlyOf(records) }))
  schedule()

  // Copy that follows the clock (the hero greeting rolls over on the hour) has
  // no DOM change to wake a pass; skip background tabs and active conversations.
  const clockTimer = setInterval(() => {
    if (document.hidden) return
    schedule()
  }, 60000)

  return () => {
    // A pass already requested would run against torn-down features and build
    // their DOM again, so it is cancelled and every later schedule() refused —
    // a feature's pending promise may still call it.
    stopped = true
    if (cancelPass !== null) cancelPass()
    cancelPass = null
    scheduled = false
    clearInterval(clockTimer)
    routes.remove()
    viewport.remove()
    if (localeUnsubscribe !== null) localeUnsubscribe()
    for (const stop of copyUnsubscribes) stop()
    motionQuery.removeEventListener('change', onSystemMotionChange)
    for (const stop of refreshUnsubscribes) stop()
    stopMutations()
    if (stopCardSize !== null) stopCardSize()
    stopCardSize = null
    observedCard = null
  }
}