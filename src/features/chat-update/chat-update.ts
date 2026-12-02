/**
 * Tell the reader, on this package's own detail page, whether a later build is
 * published, and move the profile's copy to it when the host can move it.
 *
 * Nothing stands on the page's own surface: the check that runs off the page
 * leaves its answer in `known.ts`, and the section asks on its own when a reader
 * opens it. A page that cannot reach the feed says so in that section.
 */

import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { startUpdateChecks } from './check'
import { installUpdateSection } from './detail/section'
import { installedVersion } from './installed'
import { forgetKnownVersion, noteKnownVersion } from './known'

export function install(ctx: HostContext) {
  const stopChecks = startUpdateChecks({ installed: installedVersion, found: noteKnownVersion })
  const stopSection = installUpdateSection(ctx)

  return () => {
    stopChecks()
    stopSection()
    forgetKnownVersion()
  }
}
