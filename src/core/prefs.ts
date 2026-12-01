/**
 * The preferences this plugin holds: the host's settings form is the store
 * (D75), the five switches are the shape, and the two body attributes are the
 * only projection onto the page. Everything a feature needs is read from
 * `readPrefs()`; a change reaches it through `subscribePrefs`.
 */

import { createSettingsBinding } from '@dsh-chat-smooth/engine/settings-binding'
import { notifyAll } from '@dsh-chat-smooth/engine/notify'
import type { HostContext } from '@dsh-chat-smooth/engine/host'
import { clampPrefs } from '@dsh-chat-smooth/contracts/prefs'
import { MOTION_ATTR, MOTION_FULL, MOTION_REDUCED, PACKAGE_NAME, SETTINGS_ENTRY_FALLBACK, TURN_NAV_POSITION_ATTR } from '../constants'
import type { Prefs } from '../constants'

/** The values in force: the table's defaults until the host form answers. */
export let prefs: Prefs = clampPrefs({})

const prefsListeners: (() => void)[] = []
/** Whether the values in force came from the host form rather than the defaults. */
let readFromForm = false

const binding = createSettingsBinding({
  namespaces: [PACKAGE_NAME, SETTINGS_ENTRY_FALLBACK],
  adoptForm(value) {
    readFromForm = true
    adoptPrefs(clampPrefs(value))
  },
})

/** A field whose value is written onto the body for the stylesheet to read. */
interface PrefMirror {
  attr: string
  read(prefs: Prefs): string
}

/** The body attributes the stylesheets key on, in write order. */
const MIRRORS: readonly PrefMirror[] = [
  { attr: TURN_NAV_POSITION_ATTR, read: prefs => prefs.turnNavPosition },
]

/** Whether the system asks for reduced motion. */
export function systemPrefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Write the animation answer the stylesheets and the features read. */
function writeMotionAttribute() {
  document.body.setAttribute(MOTION_ATTR, systemPrefersReducedMotion() ? MOTION_REDUCED : MOTION_FULL)
}

/** The values in force, for a reader that wants them now. */
export function readPrefs() {
  return prefs
}

/** Whether the values in force came from the host form. */
export function prefsFromForm() {
  return readFromForm
}

/** Take a change the host made: mirror it onto the body and tell every feature. */
export function adoptPrefs(next: Prefs) {
  prefs = next
  for (const mirror of MIRRORS) document.body.setAttribute(mirror.attr, mirror.read(next))
  writeMotionAttribute()
  notifyAll(prefsListeners)
}

/** Hear every adopted change; @returns the function that stops hearing it. */
export function subscribePrefs(listener: () => void) {
  prefsListeners.push(listener)
  return () => {
    const at = prefsListeners.indexOf(listener)
    if (at >= 0) prefsListeners.splice(at, 1)
  }
}

/** Read the stored values now; a form already served answers synchronously. */
export function loadPrefs() {
  binding.read()
}

/** Bind the host's settings form; safe to call again when the page remounts it. */
export function adoptSettingsForm(ctx: HostContext) {
  return binding.adopt(ctx)
}

/** Whether the reader asked for reduced motion, by the system flag or the body answer. */
export function motionReduced() {
  const answer = document.body.getAttribute(MOTION_ATTR)
  if (answer === MOTION_REDUCED) return true
  if (answer === MOTION_FULL) return false
  return systemPrefersReducedMotion()
}

/** Follow the system's reduced-motion flag: the answer changes, the features hear it. */
export function refreshMotionAttribute() {
  const before = document.body.getAttribute(MOTION_ATTR)
  writeMotionAttribute()
  if (document.body.getAttribute(MOTION_ATTR) !== before) notifyAll(prefsListeners)
}

/** Tell every feature the environment moved: the locale, the system's motion flag. */
export function notifyEnvironmentChange() {
  notifyAll(prefsListeners)
}

/** Remove the projections this module wrote; the install's teardown calls it. */
export function clearPrefsAttributes() {
  for (const mirror of MIRRORS) document.body.removeAttribute(mirror.attr)
  document.body.removeAttribute(MOTION_ATTR)
}

/** Write a partial change through the host's form; null means it carries no values yet. */
export function savePrefs(patch: Record<string, unknown>) {
  return binding.save(patch)
}

/** Release the form subscriptions. */
export function disposePrefsBinding() {
  binding.dispose()
}
