/**
 * Idle scheduling for maintenance scans (adapted from dsh-perf-boost's idleRun).
 *
 * A scan must never compete with a frame the reader is waiting on: it runs in
 * idle time, steps aside while a turn is streaming, while the reader scrolls,
 * and right after a long task, and comes back later. Timers are tracked so
 * teardown leaves nothing queued.
 */
const IDLE_BUSY_GUARD_MS = 250
const IDLE_RETRY_MS = 400
const IDLE_BUSY_RETRIES = 8
const IDLE_STREAM_RETRY_MS = 1500
const IDLE_STREAM_RETRIES = 6

/** Whether a turn is writing right now (0.3.0-rc.3 / rc.4 marks: data-streaming, data-chat-running). */
function idleStreaming() {
  return document.querySelector(DOM.STREAMING + ', [data-chat-running]') !== null
}

/**
 * Build one idle scheduler. The returned run(fn, delay) may be called any number
 * of times; dispose cancels every pending idle callback and timer.
 *
 * `waitForStreaming: false` lets the long-chat renderer keep marking rows while
 * a turn runs: a row's content-visibility state is safe to set mid-stream and
 * its ResizeObserver entry corrects the pinned height as the row grows.
 */
function createIdleScheduler(options) {
  const waitForStreaming = !(options && options.waitForStreaming === false)
  let disposed = false
  let lastBusyAt = 0
  const timers = new Set()
  const idleHandles = new Set()

  const markBusy = () => { lastBusyAt = Date.now() }
  window.addEventListener('scroll', markBusy, { passive: true, capture: true })
  let longTasks = null
  if (typeof PerformanceObserver === 'function') {
    try {
      longTasks = new PerformanceObserver((list) => {
        if (list.getEntries().length > 0) markBusy()
      })
      longTasks.observe({ entryTypes: ['longtask'] })
    } catch {
      longTasks = null
    }
  }

  const later = (fn, ms) => {
    if (disposed) return
    const id = window.setTimeout(() => {
      timers.delete(id)
      if (!disposed) fn()
    }, ms)
    timers.add(id)
  }

  const run = (fn, delay, attempt) => {
    if (disposed) return
    const tries = attempt === undefined ? 0 : attempt
    const execute = () => {
      if (disposed) return
      if (document.hidden) return
      if (Date.now() - lastBusyAt < IDLE_BUSY_GUARD_MS) {
        if (tries < IDLE_BUSY_RETRIES) later(() => run(fn, delay, tries + 1), IDLE_RETRY_MS)
        return
      }
      if (waitForStreaming && idleStreaming() && tries < IDLE_STREAM_RETRIES) {
        later(() => run(fn, delay, tries + 1), IDLE_STREAM_RETRY_MS)
        return
      }
      try {
        fn()
      } catch (error) {
        reportError(error)
      }
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => {
        idleHandles.delete(id)
        execute()
      }, { timeout: (delay === undefined ? 800 : delay) + 1200 })
      idleHandles.add(id)
    } else {
      later(execute, delay === undefined ? 800 : delay)
    }
  }

  const dispose = () => {
    if (disposed) return
    disposed = true
    window.removeEventListener('scroll', markBusy, true)
    if (longTasks !== null) {
      try { longTasks.disconnect() } catch { /* already gone */ }
      longTasks = null
    }
    for (const id of timers) window.clearTimeout(id)
    timers.clear()
    if (typeof window.cancelIdleCallback === 'function') {
      for (const handle of idleHandles) {
        try { window.cancelIdleCallback(handle) } catch { /* already ran */ }
      }
    }
    idleHandles.clear()
  }

  return { run, dispose }
}
