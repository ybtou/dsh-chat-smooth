/**
 * Page visibility for the vendored features (adapted from upstream `core/page-visibility.ts`).
 *
 * Upstream has a whole-page visibility owner that also writes a body mark; this
 * plugin only needs the question and the change signal for the waiting line's
 * one-second clock, so the listener is attached lazily while something listens.
 */
const listeners = new Set<(hidden: boolean) => void>()

/** Whether the page is off screen right now. */
export function pageHidden() {
  return document.visibilityState === 'hidden'
}

function onVisibilityChange() {
  const hidden = pageHidden()
  for (const listener of [...listeners]) {
    if (!listeners.has(listener)) continue
    try {
      listener(hidden)
    } catch (error) {
      reportError(error)
    }
  }
}

/** Observe the page leaving the screen and coming back; returns the unsubscriber. */
export function subscribePageHidden(listener: (hidden: boolean) => void) {
  listeners.add(listener)
  if (listeners.size === 1) document.addEventListener('visibilitychange', onVisibilityChange)
  return () => {
    if (!listeners.delete(listener)) return
    if (listeners.size === 0) document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}
