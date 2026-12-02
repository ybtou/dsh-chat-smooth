/**
 * The version this reader turned down, kept in the page's own storage. Storage
 * throws where a browser denies it (a partitioned frame, a private window whose
 * writes are refused); a check that cannot remember a dismissal still tells the
 * reader about the next release, so the refusal stops at this call.
 */

import { UPDATE_DISMISS_STORAGE_KEY } from '../../constants'

/** The version the banner was closed on, or null where this reader closed none. */
export function dismissedVersion(): string | null {
  try {
    return window.localStorage.getItem(UPDATE_DISMISS_STORAGE_KEY)
  } catch {
    // a storage that refuses to read answers the same way on the next launch
    return null
  }
}

/** Remember that this reader closed the banner for `version`. */
export function dismissVersion(version: string): void {
  try {
    window.localStorage.setItem(UPDATE_DISMISS_STORAGE_KEY, version)
  } catch {
    // the banner stays closed for this page; the next launch asks again
  }
}
