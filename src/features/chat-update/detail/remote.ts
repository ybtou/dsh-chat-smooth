/**
 * Reading the two places a later build is published: the registry's `latest`
 * tag, and the repository's default branch, which names both the version its
 * manifest carries and the commit standing there.
 *
 * The three reads stand apart: a page that reaches one of them still answers
 * with what it has, and only a page that reaches none reports a failed check.
 */

import { UPDATE_REGISTRY_URL } from '../../../constants'
import { fetchLatestCommit, fetchPublishedVersion } from '../feed'

/** What the remote says about this package, one field per place an answer came from. */
export interface RemoteRelease {
  /** The version the default branch's manifest names; a Git copy is moved by commit, and this is beside it. */
  readonly branchVersion: string | null
  /** The version the registry publishes as `latest`; a registry copy is moved to it. */
  readonly registryVersion: string | null
  /** The commit the default branch stands at, as the spec a Git copy moves to names it. */
  readonly commit: string | null
}

/** The registry's `latest` version, or null where its answer names none. */
async function fetchRegistryVersion(signal: AbortSignal): Promise<string | null> {
  const response = await fetch(UPDATE_REGISTRY_URL, { cache: 'no-store', signal })
  if (!response.ok) throw new Error(`the registry answered ${response.status}`)
  const body: unknown = await response.json()
  const version = body !== null && typeof body === 'object' ? (body as { version?: unknown }).version : undefined
  return typeof version === 'string' && version.trim() !== '' ? version.trim() : null
}

/**
 * Read all three at once, keeping whatever answered.
 * @throws with the first reason when not one of them answered, leaving the caller to report a failed check.
 */
export async function fetchRemoteRelease(signal: AbortSignal): Promise<RemoteRelease> {
  const answers = await Promise.allSettled([
    fetchPublishedVersion(signal),
    fetchLatestCommit(signal),
    fetchRegistryVersion(signal),
  ])
  const value = (index: 0 | 1 | 2): string | null => {
    const answer = answers[index]
    return answer === undefined || answer.status !== 'fulfilled' ? null : answer.value
  }
  const release: RemoteRelease = {
    branchVersion: value(0),
    commit: value(1),
    registryVersion: value(2),
  }
  if (release.branchVersion === null && release.commit === null && release.registryVersion === null) {
    const first = answers.find((answer) => answer.status === 'rejected')
    const reason = first !== undefined && first.status === 'rejected' ? first.reason : undefined
    throw reason instanceof Error ? reason : new Error(String(reason))
  }
  return release
}
