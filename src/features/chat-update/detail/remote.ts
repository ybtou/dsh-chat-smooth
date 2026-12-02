/**
 * What the remote publishes about this package: the version the newest release
 * carries, the commit that release stands on, and the registry's `latest` tag.
 *
 * The three reads stand apart: a page that reaches one of them still answers
 * with what it has, and only a page that reaches none reports a failed check.
 */

import { fetchRegistryVersion, fetchReleaseCommit, fetchReleaseTag, newestVersion, twice, versionOfTag } from '../feed'

/** What the remote says about this package, one field per place an answer came from. */
export interface RemoteRelease {
  /** The version the newest tagged release names; a Git copy is moved to the commit beside it. */
  readonly releaseVersion: string | null
  /** The commit that release stands on, as the spec a Git copy moves to names it. */
  readonly releaseCommit: string | null
  /** The version the registry publishes as `latest`; a registry copy is moved to it. */
  readonly registryVersion: string | null
}

/** The newest version either place publishes, which is the one the section reports. */
export function latestVersion(remote: RemoteRelease): string | null {
  return newestVersion(remote.releaseVersion, remote.registryVersion)
}

/**
 * Read all three at once, keeping whatever answered.
 * @throws with the first reason when not one of them answered, leaving the caller to report a failed check.
 */
export async function fetchRemoteRelease(signal: AbortSignal): Promise<RemoteRelease> {
  const answers = await Promise.allSettled([
    twice(() => fetchReleaseTag(signal)),
    twice(() => fetchRegistryVersion(signal)),
  ])
  const kept = (index: 0 | 1): string | null => {
    const answer = answers[index]
    return answer === undefined || answer.status !== 'fulfilled' ? null : answer.value
  }
  const tag = kept(0)
  const releaseVersion = versionOfTag(tag)
  const registryVersion = kept(1)
  const releaseCommit =
    tag === null || releaseVersion === null
      ? null
      : await twice(() => fetchReleaseCommit(signal, tag)).catch(() => null)
  const release: RemoteRelease = { releaseVersion, releaseCommit, registryVersion }
  if (releaseVersion === null && registryVersion === null) {
    const first = answers.find((answer) => answer.status === 'rejected')
    const reason = first !== undefined && first.status === 'rejected' ? first.reason : undefined
    throw reason instanceof Error ? reason : new Error(String(reason))
  }
  return release
}
