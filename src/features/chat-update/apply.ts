/**
 * Moving the profile's own copy of this package to a published version.
 *
 * The host's plugin manager moves a registry dependency to a version, and a git
 * copy to a commit pinned in a spec this page has no way to name. Only the
 * registry copy is asked here; a copy by path (`link:`) or by commit is left to
 * the reader, who is given the command to run in its place.
 */

import { profileBundles, updateProfileBundle } from '@dsh-chat-smooth/engine/host-services'
import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { PACKAGE_NAME } from '../../constants'

/** What the reader is told after asking for an update. */
export type UpdateOutcome =
  /** The host replaced the installed copy; this page runs the old build until the host restarts. */
  | 'updated'
  /** This copy is installed by path, so the host does not manage it. */
  | 'manual'

/**
 * Ask the host to move this package to `version`.
 * @throws with the manager's own reason: a profile that refused the update is shown as it answered.
 */
export async function applyUpdate(ctx: HostContext, version: string): Promise<UpdateOutcome> {
  const bundles = await profileBundles(ctx)
  if (bundles === null) return 'manual'
  const own = bundles.find((bundle) => bundle.name === PACKAGE_NAME)
  if (own === undefined || own.update !== 'registry') return 'manual'
  const moving = updateProfileBundle(ctx, PACKAGE_NAME, version)
  if (moving === null) return 'manual'
  await moving
  return 'updated'
}
