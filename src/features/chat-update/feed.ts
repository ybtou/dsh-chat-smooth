/**
 * What this project publishes, read where a page can reach it: the registry's
 * `latest` tag and the newest GitHub release. A version reaches readers by one
 * of these or by both, and a page keeps whichever names the newer one.
 *
 * The default branch is not read: a commit that no release carries is not a
 * version a reader can install, so nothing here compares against it.
 */

import { UPDATE_COMMIT_BASE, UPDATE_REGISTRY_URL, UPDATE_RELEASE_URL } from '../../constants'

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

/** The newer of two published versions, keeping whichever of them answered. */
export function newestVersion(first: string | null, second: string | null): string | null {
  if (first === null) return second
  if (second === null) return first
  return isNewerVersion(second, first) ? second : first
}

/** A release's tag as a version: releases are tagged `v0.4.0`, manifests are not. */
export function versionOfTag(tag: string | null): string | null {
  if (tag === null) return null
  const version = tag.trim().replace(/^v/i, '')
  return /^\d+\.\d+/.test(version) ? version : null
}

/**
 * Read one published address, naming the answer in the error it throws so a
 * failed check can say which of them went unanswered.
 */
async function readJson(url: string, signal: AbortSignal, what: string): Promise<unknown> {
  const response = await fetch(url, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(`the ${what} answered ${response.status}`)
  return response.json()
}

/**
 * Read once more after a failure: a page that reaches these hosts at all reaches
 * them on the second try too, and a check the reader asked for is worth the
 * extra request. An aborted read fails again at once, which is what a page that
 * left the detail view wants.
 */
export async function twice<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read()
  } catch {
    return await read()
  }
}

/**
 * The newest GitHub release's tag, or null where the repository publishes none.
 * @throws when the request itself fails: an unauthenticated page is answered 403
 * once the hour's allowance is spent, and the caller keeps the registry's answer.
 */
export async function fetchReleaseTag(signal: AbortSignal): Promise<string | null> {
  const body = await readJson(UPDATE_RELEASE_URL, signal, 'release feed')
  const tag = body !== null && typeof body === 'object' ? (body as { tag_name?: unknown }).tag_name : undefined
  return typeof tag === 'string' && tag.trim() !== '' ? tag.trim() : null
}

/**
 * The commit a release tag stands on, or null where the answer names none.
 * A Git copy of this package is moved by a spec pinned to a full commit, so the
 * address has to be read beside the version, not derived from it.
 * @throws when the request itself fails or the API refuses the page.
 */
export async function fetchReleaseCommit(signal: AbortSignal, tag: string): Promise<string | null> {
  const body = await readJson(`${UPDATE_COMMIT_BASE}/${encodeURIComponent(tag)}`, signal, 'commit feed')
  const sha = body !== null && typeof body === 'object' ? (body as { sha?: unknown }).sha : undefined
  return typeof sha === 'string' && /^[0-9a-f]{40}$/i.test(sha) ? sha.toLowerCase() : null
}

/** The registry's `latest` version, or null where its answer names none. */
export async function fetchRegistryVersion(signal: AbortSignal): Promise<string | null> {
  const body = await readJson(UPDATE_REGISTRY_URL, signal, 'registry')
  const version = body !== null && typeof body === 'object' ? (body as { version?: unknown }).version : undefined
  return typeof version === 'string' && version.trim() !== '' ? version.trim() : null
}

/**
 * The newest published version, whichever of the two places names it.
 * @throws with the first reason when neither answered, leaving the caller to tell
 * an offline page from a project that published nothing.
 */
export async function fetchNewestRelease(signal: AbortSignal): Promise<string | null> {
  const answers = await Promise.allSettled([
    twice(() => fetchReleaseTag(signal).then(versionOfTag)),
    twice(() => fetchRegistryVersion(signal)),
  ])
  const kept = (index: 0 | 1): string | null => {
    const answer = answers[index]
    return answer === undefined || answer.status !== 'fulfilled' ? null : answer.value
  }
  const newer = newestVersion(kept(0), kept(1))
  if (newer === null) {
    const first = answers.find((answer) => answer.status === 'rejected')
    if (first !== undefined && first.status === 'rejected') throw first.reason as unknown
    return null
  }
  return newer
}
