import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { applyUpdate } from './apply'
import { mountUpdateBanner } from './banner'
import { startUpdateChecks } from './check'
import { dismissedVersion, dismissVersion } from './dismissed'
import { installedVersion } from './installed'
import { installUpdateSection } from './detail/section'

/**
 * Tell the reader when a later build of this package is published, and move the
 * profile's copy to it when the host manages that copy itself.
 *
 * The check reads this package's own manifest from the repository: a page that
 * cannot reach it stays silent, and the next ask comes on the retry interval.
 * One banner stands at a time, and a version the reader closed is not raised
 * again on this browser.
 */
export function install(ctx: HostContext) {
  /** The banner on the page; cleared when the reader closes it or the feature leaves. */
  let standing: (() => void) | null = null

  const stopChecks = startUpdateChecks({
    installed: installedVersion,
    found: (version) => {
      if (standing !== null || dismissedVersion() === version) return
      standing = mountUpdateBanner(version, {
        update: () => applyUpdate(ctx, version),
        dismiss: () => {
          dismissVersion(version)
          standing = null
        },
      })
    },
  })

  const stopSection = installUpdateSection(ctx)

  return () => {
    stopChecks()
    stopSection()
    if (standing !== null) standing()
    standing = null
  }
}
