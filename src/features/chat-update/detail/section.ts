/**
 * Registering the version section on this package's own detail page.
 *
 * The host's plugin page declares the slot and hands every entry a subject;
 * this plugin fills it for the one subject it owns and answers null for the
 * rest. The registration is made in the scope that injected the slot registry,
 * so it goes away with that scope.
 */

import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { withSlots } from '@dsh-chat-smooth/engine/host-services'
import { PACKAGE_NAME } from '../../../constants'
import { createDetailSection } from './card'

/** The slot the plugin page declares below its own content. */
const DETAIL_SLOT = 'plugins.detail.section'
/** Where this entry stands among the entries other plugins contribute. */
const DETAIL_ORDER = 30

/**
 * Fill the detail page's section slot for this package while the feature runs.
 * @returns the function that withdraws the entry.
 */
export function installUpdateSection(ctx: HostContext): () => void {
  const section = createDetailSection(ctx)
  const scope = withSlots(ctx, (slots) => {
    slots.inject(DETAIL_SLOT, () => slots.register({ name: DETAIL_SLOT, id: `${PACKAGE_NAME}-update`, order: DETAIL_ORDER }, section))
  })
  return () => {
    if (scope !== null) scope.dispose()
  }
}
