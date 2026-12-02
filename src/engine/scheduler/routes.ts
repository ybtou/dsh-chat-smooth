import { COMPOSER_INPUT_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { closestComposerCard } from '../host'
import { closestFrom } from '../dom'
import type { Dispatch, FeatureHandle } from './types'

/**
 * The page-wide events the scheduler routes to the handles that listen:
 * presses, keys, focus and composer input. The scheduler owns the hooks; this
 * module owns the listeners, and adds and removes them in one place so the two
 * halves cannot drift apart.
 */

export interface RouteDeps {
  dispatch: Dispatch
  /** Every installed feature's handle, in FEATURES order. */
  each(listener: (handle: FeatureHandle) => void): void
}

export function createGlobalRoutes(deps: RouteDeps) {
  const { dispatch } = deps

  /** The reader is at the page: every feature with an `onActivity` hears it. */
  function onGlobalActivity() {
    dispatch('onActivity')
  }

  function onGlobalPointerDown(e: PointerEvent) {
    onGlobalActivity()
    const target = e.target
    // A press a feature does not own closes it; features without an `owns`
    // keep their own dismiss route. One feature's close throwing must not keep
    // the others from closing (D12).
    deps.each((handle) => {
      if (typeof handle.owns !== 'function' || typeof handle.close !== 'function') return
      try {
        if (target instanceof Node && !handle.owns(target)) handle.close('outside')
      } catch (error) {
        reportError(error)
      }
    })
    dispatch('onPointerDown', target)
  }

  function onGlobalKeyDown(e: KeyboardEvent) {
    // The host dismisses one of its own menus with a synthetic Escape addressed
    // to that menu alone. Taking it for the reader's Esc would run every
    // feature's Esc route behind it.
    if ((e as KeyboardEvent & { __dshHostMenuEscape?: boolean }).__dshHostMenuEscape === true) return
    onGlobalActivity()
    if (e.key === 'Escape') dispatch('close', 'escape')
    dispatch('onKey', e)
    // Enter is deliberately not handled here: the host's composer keymap
    // already sends, picks a highlighted `/` or `@` item, holds back for IME
    // and ignores key repeat, and this listener runs before the editor.
  }

  // Focus moving into the composer means the reader is about to type, and every
  // popover the skin keeps open around the card is in the way there. `focusin`
  // bubbles, so one listener covers the card and everything inside it.
  function onGlobalFocusIn(e: FocusEvent) {
    // Every handler below reads `tagName` and `closest` off the target, so a
    // non-element focus target (a text node) is turned away here.
    const target = closestFrom(e.target, '*')
    if (target === null) return
    if (closestComposerCard(target) !== null) dispatch('close', 'composer')
    dispatch('onFocusIn', target)
  }

  function onComposerInput(e: Event) {
    // The composer-input filter stays in this event pipe; a feature is
    // only told that a composer-input event happened.
    const input = closestFrom(e.target, COMPOSER_INPUT_SELECTOR)
    if (input !== null) dispatch('onInput', e.target)
  }

  return {
    add() {
      document.addEventListener('pointerdown', onGlobalPointerDown)
      document.addEventListener('pointermove', onGlobalActivity, { passive: true })
      document.addEventListener('keydown', onGlobalKeyDown, true)
      document.addEventListener('input', onComposerInput, true)
      document.addEventListener('compositionend', onComposerInput, true)
      document.addEventListener('focusin', onGlobalFocusIn, true)
    },
    remove() {
      document.removeEventListener('pointerdown', onGlobalPointerDown)
      document.removeEventListener('pointermove', onGlobalActivity)
      document.removeEventListener('keydown', onGlobalKeyDown, true)
      document.removeEventListener('input', onComposerInput, true)
      document.removeEventListener('compositionend', onComposerInput, true)
      document.removeEventListener('focusin', onGlobalFocusIn, true)
    },
  }
}