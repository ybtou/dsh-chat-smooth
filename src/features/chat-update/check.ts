/**
 * Asking the feed on this page's own clock: once after the first frames, then
 * on a long interval, with a short retry after a failed ask. A hidden tab waits
 * for the next visible moment rather than waking the network.
 */

import { UPDATE_CHECK_INTERVAL_MS, UPDATE_FIRST_CHECK_MS, UPDATE_RETRY_MS } from '../../constants'
import { fetchPublishedVersion, isNewerVersion } from './feed'

export interface UpdateCheckHooks {
  /** The version this page runs; null where the build stamped none. */
  installed(): string | null
  /** A later version exists: show it once per reader. */
  found(version: string): void
}

export function startUpdateChecks(hooks: UpdateCheckHooks): () => void {
  let timer = 0
  let pending: AbortController | null = null
  let stopped = false

  const schedule = (delay: number) => {
    window.clearTimeout(timer)
    timer = window.setTimeout(run, delay)
  }

  const settle = (delay: number) => {
    if (stopped) return
    schedule(delay)
  }

  const run = () => {
    if (stopped) return
    if (document.visibilityState === 'hidden') return settle(UPDATE_CHECK_INTERVAL_MS)
    const installed = hooks.installed()
    if (installed === null) return
    const asking = new AbortController()
    pending = asking
    fetchPublishedVersion(asking.signal).then((version) => {
      pending = null
      if (stopped) return
      if (version !== null && isNewerVersion(version, installed)) hooks.found(version)
      settle(UPDATE_CHECK_INTERVAL_MS)
    }, () => {
      pending = null
      settle(UPDATE_RETRY_MS)
    })
  }

  const online = () => schedule(0)
  window.addEventListener('online', online)
  schedule(UPDATE_FIRST_CHECK_MS)
  return () => {
    stopped = true
    window.clearTimeout(timer)
    window.removeEventListener('online', online)
    if (pending !== null) pending.abort()
    pending = null
  }
}
