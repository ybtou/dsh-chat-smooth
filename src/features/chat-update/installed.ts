/**
 * The version this page runs. The build writes it onto the global scope before
 * the module loads, and the install repeats it on the body; the attribute
 * answers for a bundle built without the banner.
 */

import { VERSION_ATTR } from '../../constants'

export function installedVersion(): string | null {
  const built = (globalThis as { __dshChatSmoothVersion?: unknown }).__dshChatSmoothVersion
  if (typeof built === 'string' && built !== '') return built
  const stamped = document.body.getAttribute(VERSION_ATTR)
  return stamped === null || stamped === '' ? null : stamped
}
