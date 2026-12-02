/**
 * The release feed: this package's own manifest on the repository's default
 * branch, read as a plain file. The releases API answers 403 to a page that
 * brings no token of its own, so the manifest is what a browser can read.
 */

import { UPDATE_COMMIT_URL, UPDATE_FEED_URL } from '../../constants'

/** A version's numeric parts, or null where the text carries none. */
function numericParts(version: string): number[] | null {
  const core = version.trim().replace(/^v/i, '').split('-')[0] ?? ''
  if (!/^\d/.test(core)) return null
  return core.split('.').map((part) => {
    const digits = /^\d+/.exec(part)
    return digits === null ? 0 : Number(digits[0])
  })
}

/**
 * Whether `candidate` names a later release than `installed`.
 *
 * The parts are compared as numbers, and a pre-release tail is dropped: a page
 * running 0.3.4 is not told about 0.3.4-rc.1, and one running 0.3.4-rc.1 is told
 * about 0.3.4. A version neither side can read is never later.
 */
export function isNewerVersion(candidate: string, installed: string): boolean {
  const next = numericParts(candidate)
  const current = numericParts(installed)
  if (next === null || current === null) return false
  const length = Math.max(next.length, current.length)
  for (let index = 0; index < length; index++) {
    const ahead = next[index] ?? 0
    const behind = current[index] ?? 0
    if (ahead !== behind) return ahead > behind
  }
  return false
}

/**
 * The newest published version, or null where the feed answers without one.
 * @throws when the request itself fails, leaving an offline page and a moved file for the caller to tell apart.
 */
export async function fetchPublishedVersion(signal: AbortSignal): Promise<string | null> {
  const response = await fetch(UPDATE_FEED_URL, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(`the update feed answered ${response.status}`)
  const body: unknown = await response.json()
  const version = body !== null && typeof body === 'object' ? (body as { version?: unknown }).version : undefined
  return typeof version === 'string' && version.trim() !== '' ? version.trim() : null
}

/**
 * The commit the default branch stands at, or null where the answer names none.
 * A git copy of this package is moved by a spec pinned to a full commit, so the
 * address has to be read beside the version, not derived from it.
 * @throws when the request itself fails or the API refuses the page.
 */
export async function fetchLatestCommit(signal: AbortSignal): Promise<string | null> {
  const response = await fetch(UPDATE_COMMIT_URL, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(`the commit feed answered ${response.status}`)
  const body: unknown = await response.json()
  const sha = body !== null && typeof body === 'object' ? (body as { sha?: unknown }).sha : undefined
  return typeof sha === 'string' && /^[0-9a-f]{40}$/i.test(sha) ? sha.toLowerCase() : null
}
