import { buildElement } from '@dsh-chat-smooth/engine/dom'
import { POINTER_CLAIM_ATTR, QUIET_ATTR } from '../../constants'
import type { TurnCurrentReading, TurnItem } from './turn-nav-host'
import type { NavigationReading, TurnNavState } from './turn-nav-state'
import { setCurrentRow, TURN_NAV_PITCH, TURN_NAV_REPLACED_ATTR } from './turn-nav-state'

export interface TurnRailDeps {
  /** Taking the rail down takes the card standing over it with it. */
  closeCard(): void
  /** The pointer reaching the rail opens the card over it. */
  openCard(): void
  /** A rail whose height limit or turns this pass could not settle asks for another pass. */
  scheduleRefresh(): void
}

/**
 * The skin's rail: one mark per turn at the card's row pitch, riding the
 * track its marks are drawn on, standing in the host rail's seat while the
 * host's own rail stays laid out but unseen. It follows the reading position
 * the host's rail reports, and stands still while the card is open.
 */
export function createTurnRail(state: TurnNavState, deps: TurnRailDeps) {
  const { closeCard, openCard, scheduleRefresh } = deps

  /** @returns the skin's rail and track, built the first time. */
  function ensureRail() {
    if (state.mounted !== null) return state.mounted
    const rail = buildElement('div', 'dsh-claude-turn-rail')
    rail.setAttribute('aria-hidden', 'true')
    // The marks change with the reading position; none of that is news to a pass.
    rail.setAttribute(QUIET_ATTR, '')
    // The rail stands inside the sidebar peek's left-edge strip: the pointer reaching it is the rail's.
    rail.setAttribute(POINTER_CLAIM_ATTR, '')
    const track = buildElement('div', 'dsh-claude-turn-rail-track')
    rail.appendChild(track)
    rail.addEventListener('pointerenter', openCard)
    state.mounted = { rail, track }
    return state.mounted
  }

  /** The rail and the track its marks ride on, while the rail is built (the card opens from it). */
  function mountedRail() {
    if (state.mounted === null) throw new Error('dsh-chat-smooth: the turn rail is not built')
    return state.mounted
  }

  /**
   * Stand the skin's rail beside the host's, in the host's slot, and hide the
   * host's.
   * @returns whether the skin's rail has a seat; a host rail without a parent
   *   is not on the page, so the skin's rail comes down and the next pass
   *   looks again.
   */
  function mountRail(found: HTMLElement) {
    const slot = found.parentElement
    if (slot === null) {
      unmountRail()
      return false
    }
    const built = ensureRail()
    if (state.hostRail !== found) {
      if (state.hostRail !== null) state.hostRail.removeAttribute(TURN_NAV_REPLACED_ATTR)
      state.hostRail = found
      found.setAttribute(TURN_NAV_REPLACED_ATTR, '')
      state.currentReading = null
      state.railMaxHeight = -1
      state.current = -1
    }
    if (built.rail.parentElement !== slot) slot.appendChild(built.rail)
    return true
  }

  /** Take the skin's rail away and give the host's back. */
  function unmountRail() {
    closeCard()
    if (state.hostRail !== null) state.hostRail.removeAttribute(TURN_NAV_REPLACED_ATTR)
    state.hostRail = null
    state.mounted?.rail.remove()
    state.drawnItems = null
    state.currentReading = null
    state.railMaxHeight = -1
    state.passReading = null
    state.current = -1
  }

  /**
   * One mark per turn, a turn outside the loaded window drawn fainter, as the
   * host draws it. Runs only while the rail is built.
   */
  function drawMarks(items: TurnItem[]) {
    if (state.drawnItems === items) return
    state.drawnItems = items
    const { rail, track } = mountedRail()
    const marks = document.createDocumentFragment()
    for (let i = 0; i < items.length; i++) {
      const mark = buildElement('span', 'dsh-claude-turn-rail-mark')
      mark.style.top = `${i * TURN_NAV_PITCH}px`
      if (!items[i].loaded) mark.setAttribute('data-unloaded', '')
      marks.appendChild(mark)
    }
    track.replaceChildren(marks)
    track.style.height = `${items.length * TURN_NAV_PITCH}px`
    rail.style.setProperty('--dsh-claude-turn-rail-height', `${items.length * TURN_NAV_PITCH}px`)
    state.current = -1
    state.currentReading = null
  }

  /**
   * The rail's height: its marks' own height up to the limit the stylesheet
   * gives it (turn-nav.css's `--dsh-claude-turn-rail-height` and `max-height`).
   * The limit is read in the pass's read phase; a height read here would land
   * after this frame's writes and lay the page out a second time (D40).
   */
  function railHeight() {
    if (state.railMaxHeight < 0) return null
    const marks = (state.drawnItems?.length ?? 0) * TURN_NAV_PITCH
    return Math.min(marks, state.railMaxHeight)
  }

  /** How far the list can stand from its first turn: the turns' room less the rail's window. */
  function railMost() {
    const height = railHeight()
    if (height === null) return null
    return Math.max(0, (state.drawnItems?.length ?? 0) * TURN_NAV_PITCH - height)
  }

  /**
   * Scroll the track, kept within its turns, and say which ends have more.
   * Runs only while the rail is mounted with its marks drawn.
   */
  function setOffset(value: number) {
    const most = railMost()
    if (most === null) return
    state.offset = Math.round(Math.min(Math.max(value, 0), most))
    const { rail, track } = mountedRail()
    track.style.transform = `translateY(${-state.offset}px)`
    rail.toggleAttribute('data-fade-top', state.offset > 0)
    rail.toggleAttribute('data-fade-bottom', state.offset < most)
  }

  /** Bring the current mark into view, centred, when it is not well inside it. */
  function follow() {
    if (state.current < 0 || state.open || state.mounted === null) return
    const height = railHeight()
    if (height === null) return
    const top = state.current * TURN_NAV_PITCH
    if (top >= state.offset + TURN_NAV_PITCH && top + 2 * TURN_NAV_PITCH <= state.offset + height) return
    setOffset(top - (height - TURN_NAV_PITCH) / 2)
  }

  /**
   * Apply a native position read before this frame's DOM writes. Rebuilding
   * the skin's marks clears their state without requiring another native read.
   */
  function markCurrent(reading: TurnCurrentReading) {
    state.currentReading = reading
    const next = reading.index
    if (next === state.current) return false
    setCurrentRow(mountedRail().track, state.current, next)
    if (state.open && state.list !== null) setCurrentRow(state.list, state.current, next)
    state.current = next
    return true
  }

  function applyReading(reading: NavigationReading, redrawn = false) {
    const own = state.mounted === null ? null : state.mounted.rail
    const maxHeight = own !== null && reading.ownRail === own && own.parentElement === reading.slot ? reading.maxHeight : -1
    const resized = state.railMaxHeight !== maxHeight
    state.railMaxHeight = maxHeight
    if (redrawn || resized) setOffset(state.offset)
    const moved = markCurrent(reading.current)
    if (moved || redrawn || resized) follow()
    if (maxHeight < 0) scheduleRefresh()
  }

  return {
    ensureRail,
    mountRail,
    unmountRail,
    drawMarks,
    railHeight,
    railMost,
    setOffset,
    follow,
    markCurrent,
    applyReading,
    mountedRail,
  }
}

export type TurnRail = ReturnType<typeof createTurnRail>