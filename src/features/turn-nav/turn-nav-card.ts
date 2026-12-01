import { requestFrame } from '@dsh-chat-smooth/engine/frame'
import { buildElement, closestFrom } from '@dsh-chat-smooth/engine/dom'
import { POINTER_CLAIM_ATTR, QUIET_ATTR } from '../../constants'
import { POPOVER_CLOSE_DELAY, closeOtherPopovers, createHoverIntent } from '../../shared/popover'
import { inPageBox } from '../../shared/page-zoom'
import type { TurnItem } from './turn-nav-host'
import type { TurnNavState } from './turn-nav-state'
import { TURN_NAV_OPEN_ATTR, TURN_NAV_POPOVER, TURN_NAV_STEER_INSET_PX } from './turn-nav-state'
import type { TurnRail } from './turn-nav-rail'

export interface TurnCardDeps {
  rail: TurnRail
  state: TurnNavState
  /** The host's own words, for a row of a turn that no message opened. */
  chatText(): ((key: string, params: { turn: number }) => string) | null
  /** Which edge the rail stands on: the card hangs from the same one. */
  onRight(): boolean
  /** A press on a row lands the reader on that turn. */
  jumpTo(turn: number): void
}

/**
 * The card the rail opens: one row per turn, each row on the mark it stands
 * for, the card's list scrolling rail and rows together, and a pointer over
 * the rail's own lines steering that scroll. A press on a row jumps.
 */
export function createTurnCard(deps: TurnCardDeps) {
  const { rail, state, chatText, onRight, jumpTo } = deps

  /** The card, once ensureCard built it. */
  function builtCard() {
    if (state.card === null) throw new Error('dsh-chat-smooth: the turn card is not built')
    return state.card
  }

  function ensureCard() {
    if (state.card !== null) return
    const built = buildElement('div', 'dsh-claude-popover-card dsh-claude-turn-nav')
    built.setAttribute('data-open', 'false')
    // Rows are rebuilt while the card is open; none of that is news to a pass.
    built.setAttribute(QUIET_ATTR, '')
    // The card opens over the rail, inside the same edge strip.
    built.setAttribute(POINTER_CLAIM_ATTR, '')
    const rows = buildElement('div', 'dsh-claude-turn-nav-list')
    built.appendChild(rows)
    built.addEventListener('mouseenter', () => { hoverIntent.cancel() })
    built.addEventListener('mouseleave', () => { hoverIntent.scheduleClose() })
    built.addEventListener('pointermove', onPointerMove)
    rows.addEventListener('click', onRowClick)
    rows.addEventListener('scroll', () => { if (state.open) rail.setOffset(rows.scrollTop) }, { passive: true })
    state.card = built
    state.list = rows
  }

  /**
   * Build the rows when the turns changed. A turn without a prompt (one
   * opened by something other than a message) reads as the host's own
   * 「第 N 轮」, the words its rail preview gives it.
   */
  function renderRows(items: TurnItem[], chat: (key: string, params: { turn: number }) => string) {
    if (state.rowItems === items) return
    if (state.list === null) throw new Error('dsh-chat-smooth: the turn list is not built')
    state.rowItems = items
    const rows = document.createDocumentFragment()
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const row = buildElement('button', 'dsh-claude-turn-nav-row')
      row.type = 'button'
      row.dataset.index = String(i)
      row.setAttribute('aria-label', chat('chat.turnNavigation.jump', { turn: item.turn }))
      if (!item.loaded) row.setAttribute('data-unloaded', '')
      if (i === state.current) row.setAttribute('data-current', '')
      row.appendChild(buildElement('span', 'dsh-claude-turn-nav-dash'))
      row.appendChild(buildElement('span', 'dsh-claude-turn-nav-text', item.prompt !== '' ? item.prompt : chat('chat.turnNavigation.turn', { turn: item.turn })))
      rows.appendChild(row)
    }
    state.list.replaceChildren(rows)
  }

  /**
   * Lay the card over the rail row for mark: the list's box on the rail's
   * box and scrolled as far as the rail's track, each row's dash on its
   * mark — a mark is drawn against the rail's outer edge (left on the left
   * side, right on the right side), and a row's dash against the matching row
   * padding inside the card's padding and border.
   *
   * The card hangs in the rail's own slot, inside the conversation pane:
   * a pointer on it is a pointer on the pane, so everything the pane
   * reveals on hover (the Chat / Trajectory tabs among them) stays up while
   * the card is read. The slot is the card's containing block, so the seat
   * is measured from the slot's box.
   */
  function placeCard() {
    // Only while the card is open: the rail is mounted in its slot and the card is built.
    const railBox = rail.mountedRail().rail
    const card = builtCard()
    const list = card.querySelector<HTMLElement>(':scope > .dsh-claude-turn-nav-list')!
    const slot = railBox.parentElement!
    if (card.parentElement !== slot) slot.appendChild(card)
    const frame = inPageBox(slot.getBoundingClientRect())
    const box = inPageBox(railBox.getBoundingClientRect())
    const cardStyle = getComputedStyle(card)
    const row = list.firstElementChild
    if (onRight()) {
      const rowInset = row === null ? 0 : parseFloat(getComputedStyle(row).paddingRight)
      // Unrounded: the rail sits on a half pixel whenever the band's height is odd.
      const right = `${frame.right - box.right - parseFloat(cardStyle.borderRightWidth) - parseFloat(cardStyle.paddingRight) - rowInset}px`
      if (card.style.left !== '') card.style.left = ''
      if (card.style.right !== right) card.style.right = right
    } else {
      const rowInset = row === null ? 0 : parseFloat(getComputedStyle(row).paddingLeft)
      const left = `${box.left - frame.left - parseFloat(cardStyle.borderLeftWidth) - parseFloat(cardStyle.paddingLeft) - rowInset}px`
      if (card.style.right !== '') card.style.right = ''
      if (card.style.left !== left) card.style.left = left
    }
    const top = `${box.top - frame.top - parseFloat(cardStyle.borderTopWidth) - parseFloat(cardStyle.paddingTop)}px`
    const height = `${box.height}px`
    if (card.style.top !== top) card.style.top = top
    if (list.style.height !== height) list.style.height = height
    if (list.scrollTop !== state.offset) list.scrollTop = state.offset
  }

  function openCard() {
    hoverIntent.cancel()
    if (state.open || state.hostRail === null || state.drawnItems === null) return
    const chat = chatText()
    if (chat === null) return
    closeOtherPopovers(TURN_NAV_POPOVER)
    ensureCard()
    renderRows(state.drawnItems, chat)
    state.open = true
    rail.mountedRail().rail.setAttribute(TURN_NAV_OPEN_ATTR, '')
    builtCard().setAttribute('data-open', 'true')
    placeCard()
  }

  function closeCard() {
    hoverIntent.cancel()
    if (!state.open) return
    state.open = false
    if (state.cancelPointerFrame !== null) {
      state.cancelPointerFrame()
      state.cancelPointerFrame = null
    }
    builtCard().setAttribute('data-open', 'false')
    if (state.mounted !== null) {
      state.mounted.rail.removeAttribute(TURN_NAV_OPEN_ATTR)
      rail.follow()
    }
  }

  /**
   * The pointer's height over the rail's own lines is where the list stands,
   * proportional between the ends' rests; past the lines — over the rows' text —
   * the list stands still, so a row stays under the pointer to be read.
   */
  function onPointerMove(event: PointerEvent) {
    if (!state.open) return
    // Every move records its place before the shared frame is asked for: a
    // pointer that leaves the lines while the frame waits must be read where it
    // now stands, or the list scrolls away from the row about to be pressed.
    state.pointer = { x: event.clientX, y: event.clientY }
    if (state.cancelPointerFrame !== null) return
    /** The pointer's share of the rail's height; negative once the pointer is off the lines. */
    let share = -1
    state.cancelPointerFrame = requestFrame({
      read() {
        // Raw viewport pixels on both sides: the ratio is the share whatever the page zoom is.
        const box = rail.mountedRail().rail.getBoundingClientRect()
        const offLines = onRight() ? state.pointer.x < box.left : state.pointer.x > box.right
        if (box.height <= 0 || offLines) return
        const span = box.height - 2 * TURN_NAV_STEER_INSET_PX
        if (span <= 0) return
        share = Math.min(Math.max((state.pointer.y - box.top - TURN_NAV_STEER_INSET_PX) / span, 0), 1)
      },
      scroll() {
        state.cancelPointerFrame = null
        if (state.stopped || !state.open || share < 0 || state.list === null) return
        const most = rail.railMost()
        if (most === null) return
        const value = Math.round(share * most)
        if (state.list.scrollTop !== value) {
          state.list.scrollTop = value
          // The scroll event this write fires carries the place to the track
          // before the frame paints; recording it here keeps placeCard's own
          // sync in this same frame from reading the stale offset.
          state.offset = value
        }
      },
    })
  }

  function onRowClick(event: MouseEvent) {
    const row = closestFrom(event.target, '.dsh-claude-turn-nav-row')
    if (row === null || state.rowItems === null) return
    const item = state.rowItems[Number(row.dataset.index)]
    if (item !== undefined) jumpTo(item.turn)
  }

  /** Only the close is delayed: the grace that lets the pointer come back to the card. */
  const hoverIntent = createHoverIntent(openCard, closeCard, 0, POPOVER_CLOSE_DELAY)

  /** Whether this node belongs to the card standing over the rail. */
  function owns(target: Node) {
    return state.card !== null && state.card.contains(target)
  }

  /** A rebuild of the rows is wanted: the words of the rows' turns come from the shell's language. */
  function forgetRows() {
    state.rowItems = null
  }

  function release() {
    hoverIntent.cancel()
    if (state.cancelPointerFrame !== null) state.cancelPointerFrame()
    state.cancelPointerFrame = null
    if (state.card !== null) state.card.remove()
    state.card = null
    state.list = null
    state.rowItems = null
  }

  return { renderRows, placeCard, openCard, closeCard, owns, forgetRows, release }
}

export type TurnCard = ReturnType<typeof createTurnCard>