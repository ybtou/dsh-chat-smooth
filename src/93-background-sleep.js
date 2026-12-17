/**
 * Background parking and deep sleep.
 *
 * Ported from two MIT DSH performance plugins and merged into one switch:
 *   - dsh-qingzhou (TsubasaKotori) deep sleep — after the page has been hidden
 *     for 45 seconds every poller is allowed to stop and resource timings are
 *     dropped; visible wakes it again.
 *   - dsh-perf-doctor (xiaobu573040026) pauseHidden — CSS that stops animations
 *     and transitions while nobody can see the page.
 *
 * This module owns the marks and the timer only. The expensive helper it can
 * park is the long-chat observer; the install path subscribes through
 * onSleep/onWake and decides what "asleep" means for each helper.
 */

/** Set on <html> while the page is hidden: the stylesheet pauses our animations. */
const PARKED_ATTR = 'data-dsh-motion-parked'
/** Set on <html> once the page has stayed hidden long enough to park our helpers. */
const DEEP_SLEEP_ATTR = 'data-dsh-motion-sleep'
/** How long a hidden page waits before parking our helpers (matches qingzhou). */
const BACKGROUND_SLEEP_AFTER_MS = 45000

/**
 * @param onSleep - called once when the hidden page has stayed hidden long enough.
 * @param onWake - called when a parked page becomes visible again, or when this
 *     module is switched off while parked.
 * @param delayMs - parking delay; the default is the product value, tests shorten it.
 * @returns the teardown, which removes both marks and the visibility listener.
 */
function createBackgroundSleep(onSleep, onWake, delayMs) {
  const wait = typeof delayMs === 'number' && delayMs >= 0 ? delayMs : BACKGROUND_SLEEP_AFTER_MS
  let disposed = false
  let deep = false
  let timer = 0
  const root = document.documentElement

  const clearTimer = () => {
    if (timer !== 0) { window.clearTimeout(timer); timer = 0 }
  }

  const wake = () => {
    clearTimer()
    root.removeAttribute(PARKED_ATTR)
    root.removeAttribute(DEEP_SLEEP_ATTR)
    if (!deep) return
    deep = false
    if (typeof onWake === 'function') onWake()
  }

  const park = () => {
    root.setAttribute(PARKED_ATTR, '')
    clearTimer()
    timer = window.setTimeout(() => {
      timer = 0
      if (disposed || !document.hidden) return
      deep = true
      root.setAttribute(DEEP_SLEEP_ATTR, '')
      // Resource timing entries are only diagnostics; dropping them here gives
      // memory back to a page the reader cannot see.
      try {
        if (typeof performance !== 'undefined' && typeof performance.clearResourceTimings === 'function') {
          performance.clearResourceTimings()
        }
      } catch { /* ignore */ }
      if (typeof onSleep === 'function') onSleep()
    }, wait)
  }

  const onVisibility = () => {
    if (disposed) return
    if (document.hidden) park()
    else wake()
  }

  document.addEventListener('visibilitychange', onVisibility)
  if (document.hidden) park()

  return () => {
    if (disposed) return
    disposed = true
    document.removeEventListener('visibilitychange', onVisibility)
    clearTimer()
    const wasDeep = deep
    deep = false
    root.removeAttribute(PARKED_ATTR)
    root.removeAttribute(DEEP_SLEEP_ATTR)
    // Switching the experiment off while parked must restart what it parked.
    if (wasDeep && typeof onWake === 'function') onWake()
  }
}
