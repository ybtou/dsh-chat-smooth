/**
 * Preferences for the three vendored features, answered by the plugin that owns
 * the page.
 *
 * Upstream's prefs.ts projects its own switch table (`core/switches.ts`, a
 * localStorage key and a URL-hash bisect) onto the choice values the features
 * compare against. That switch table is not vendored: this bundle already has a
 * preference store, one settings surface and one `__DSH_CHAT_SMOOTH__` handle,
 * and two stores would let a reader turn an effect off in one place and watch it
 * keep running. The plugin hands its answers over before any vendored feature is
 * installed (`vendor/entry.ts`), and this module is the only place they are read.
 *
 * The constant names below are upstream's own: the features import them, so
 * keeping them here is what lets those files stay untouched.
 */

/** The values the upstream features compare against. */
export const CARET_MOTION_OFF = 'off'
export const CARET_MOTION_TYPING = 'typing'
export const CHAT_REVEAL_ON = 'on'
export const CHAT_REVEAL_OFF = 'off'
export const REASONING_DISPLAY_STEPPED = 'stepped'
export const REASONING_DISPLAY_COLLAPSED = 'collapsed'
export const MESSAGE_ENTER_FLIGHT = 'flight'
export const MESSAGE_ENTER_GROW = 'grow'
export const STATUS_MOTION_SWEEP = 'sweep'
export const STATUS_MOTION_WASH = 'wash'

/** The preference fields the vendored features read. */
export interface Prefs {
  caretMotion: string
  chatReveal: string
  reasoningDisplay: string
  messageEnter: string
  statusDetail: boolean
  statusMotion: string
  chatAnimations: boolean
  chatWait: boolean
  chatSend: boolean
  chatFollow: boolean
  messageFold: boolean
  brand: string
}

/** Upstream's `PrefKey` is any declared preference name. */
export type PrefKey = keyof Prefs

/**
 * What the owning plugin hands over. One object, read on every ask, so a switch
 * that moves takes effect on the next pass rather than on the next reload.
 */
export interface VendorPrefsBridge {
  /** The answers in force now. */
  prefs(): Prefs
  /** Told of every change; @returns unsubscribe. */
  subscribe(listener: (prefs: Prefs) => void): () => void
  /** Whether the page must hold its animations still right now. */
  reduced(): boolean
}

/** The global the owning plugin writes its bridge on before installing anything. */
export const PREFS_BRIDGE_KEY = '__DSH_CHAT_SMOOTH_PREFS__'

/** The bridge, or a refusal: a vendored feature installed without one would read no switches at all. */
function bridge(): VendorPrefsBridge {
  const held = (globalThis as unknown as Record<string, VendorPrefsBridge | undefined>)[PREFS_BRIDGE_KEY]
  if (held === undefined) {
    throw new Error('dsh-chat-smooth: the vendored features were installed without their preference bridge')
  }
  return held
}

/** The answers in force now. */
export function readPrefs(): Prefs {
  return bridge().prefs()
}

/** Reduced motion is the owning plugin's answer, not a constant of this copy. */
export function motionReduced(): boolean {
  return bridge().reduced()
}

/** The same answer, under the name upstream's fold asks it by. */
export function systemPrefersReducedMotion(): boolean {
  return bridge().reduced()
}

/** The owning plugin has no settings form to wait for, so its switches are always ready. */
export function prefsFromForm(): boolean {
  return true
}

/** Hear every switch that moves; @returns unsubscribe. */
export function subscribePrefs(listener: (prefs: Prefs) => void): () => void {
  return bridge().subscribe(listener)
}
