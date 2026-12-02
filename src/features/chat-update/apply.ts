/**
 * Moving the profile's own copy of this package to a published version.
 *
 * The host's plugin manager moves a registry dependency to a version, and a Git
 * copy to a commit pinned in a spec written here: the commit is read from the
 * repository, because the manifest names the version without naming the commit
 * that carries it. A copy by path (`link:`) is left to the reader, who is given
 * the command to run in its place.
 */

import { profileBundles, updateProfileBundle } from '@dsh-chat-smooth/engine/host-services'
import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { PACKAGE_NAME, UPDATE_REPO_SPEC } from '../../constants'
import { fetchReleaseCommit, fetchReleaseTag } from './feed'

/** What the reader is told after asking for an update. */
export type UpdateOutcome =
  /** The host replaced the installed copy; this page runs the old build until the host restarts. */
  | 'updated'
  /** This copy is installed by path, so the host does not manage it. */
  | 'manual'

/**
 * Ask the host to move this package to `version`, naming a commit when the copy
 * is a Git one.
 *
 * A Git copy's build scripts arrive unapproved: pnpm refuses to prepare them and
 * the manager records the keys as undecided rather than moving. The reader
 * pressed update on this package's own copy, so the same ask approves them and
 * asks again.
 * @throws with the manager's own reason: a profile that refused the update is shown as it answered.
 */
async function moveCopy(ctx: HostContext, version: string, spec?: string): Promise<UpdateOutcome> {
  const at = spec === undefined ? {} : { spec }
  const moving = updateProfileBundle(ctx, PACKAGE_NAME, version, at)
  if (moving === null) return 'manual'
  const first = await moving
  if (first.pendingBuilds.length === 0) return 'updated'
  const again = updateProfileBundle(ctx, PACKAGE_NAME, version, { ...at, approvedBuilds: first.pendingBuilds })
  if (again === null) return 'manual'
  const second = await again
  if (second.pendingBuilds.length > 0) throw new Error('the profile still asks for a build approval')
  return 'updated'
}

/** The commit the newest release stands on: a Git copy moves by spec, and a version cannot name it. */
async function moveGitCopy(ctx: HostContext, version: string): Promise<UpdateOutcome> {
  const signal = new AbortController().signal
  const tag = await fetchReleaseTag(signal)
  const commit = tag === null ? null : await fetchReleaseCommit(signal, tag)
  if (commit === null) throw new Error('the release feed named no commit')
  return moveCopy(ctx, version, `${UPDATE_REPO_SPEC}#${commit}`)
}

/**
 * Ask the host to move this package to `version`.
 *
 * A caller that already knows the spec a Git copy moves to hands it over; without
 * one the installed copy is read first, because only a pinned Git spec can be moved.
 * @throws with the manager's own reason: a profile that refused the update is shown as it answered.
 */
export async function applyUpdate(ctx: HostContext, version: string, spec?: string): Promise<UpdateOutcome> {
  if (spec !== undefined) return moveCopy(ctx, version, spec)
  const bundles = await profileBundles(ctx)
  if (bundles === null) return 'manual'
  const own = bundles.find((bundle) => bundle.name === PACKAGE_NAME)
  if (own === undefined) return 'manual'
  if (own.update === 'git') return moveGitCopy(ctx, version)
  if (own.update !== 'registry') return 'manual'
  return moveCopy(ctx, version)
}
