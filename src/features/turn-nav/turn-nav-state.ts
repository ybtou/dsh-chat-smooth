import type { TurnCurrentReading, TurnItem } from './turn-nav-host'

/** On the host's rail while the skin's rail stands in for it: the stylesheet hides it, keeping its layout. */
export const TURN_NAV_REPLACED_ATTR = 'data-dsh-claude-turn-nav-replaced'
/** On the skin's rail while the card is open over it: its marks step back. */
export const TURN_NAV_OPEN_ATTR = 'data-dsh-claude-turn-nav-open'
/** The card's name in the popover registry. */
export const TURN_NAV_POPOVER = 'turnNav'
/** One turn's height on the rail and in the card: the two have to match for a row to sit on its mark. */
export const TURN_NAV_PITCH = 24
/** How far the strip's ends rest before the pointer steers the list: a brush on an edge holds the turn it reached. */
export const TURN_NAV_STEER_INSET_PX = 8

/** What one read of the host's rail found, taken before any of the frame's writes. */
export interface NavigationReading {
  session: Element
  sessionId: string
  found: HTMLElement
  slot: Element | null
  items: TurnItem[]
  current: TurnCurrentReading
  ownRail: HTMLElement | null
  maxHeight: number
}

/**
 * What the rail, the card and the install share. One record, so each part reads
 * the others' latest state without passing it around: the rail's marks decide
 * where the card's rows stand, the card's being open decides whether the rail
 * follows the reading position, and the install owns both their lifetimes.
 */
export interface TurnNavState {
  /** The skin's rail with the track its marks ride on, built as one pair. */
  mounted: { rail: HTMLElement, track: HTMLElement } | null
  /** The host rail the skin's rail stands over. */
  hostRail: HTMLElement | null
  /** The turns the rail's marks show, mark for mark, and how far the track is scrolled. */
  drawnItems: TurnItem[] | null
  offset: number
  /** The last applied logical position; native identities decide when its index needs reading again. */
  currentReading: TurnCurrentReading | null
  current: number
  /** The card, its scrolling list, and the turns its rows show (null when the rows must be rebuilt). */
  card: HTMLElement | null
  list: HTMLElement | null
  rowItems: TurnItem[] | null
  open: boolean
  /** Cancels the frame a pointer move waits on, and the pointer's last place. */
  cancelPointerFrame: (() => void) | null
  /** The pointer's last viewport place; the frame it starts reads it. */
  pointer: { x: number, y: number }
  /** Cancels the frame a coalesced refresh waits on. */
  cancelRefreshFrame: (() => void) | null
  /** The rail's height limit as the stylesheet resolves it, read in the pass's read phase; -1 until then. */
  railMaxHeight: number
  /** Consumed by the matching write only; it never supplies a later frame's geometry. */
  passReading: NavigationReading | null
  /** Set by the teardown: frames in flight give way. */
  stopped: boolean
}

export function createTurnNavState(): TurnNavState {
  return {
    mounted: null,
    hostRail: null,
    drawnItems: null,
    offset: 0,
    currentReading: null,
    current: -1,
    card: null,
    list: null,
    rowItems: null,
    open: false,
    cancelPointerFrame: null,
    pointer: { x: 0, y: 0 },
    cancelRefreshFrame: null,
    railMaxHeight: -1,
    passReading: null,
    stopped: false,
  }
}

/** Mark the row at `to` current in a rail's track or the card's list, clearing the one at `from`. */
export function setCurrentRow(parent: Element, from: number, to: number) {
  const previous = from < 0 ? undefined : parent.children[from]
  if (previous !== undefined) previous.removeAttribute('data-current')
  const next = to < 0 ? undefined : parent.children[to]
  if (next !== undefined) next.setAttribute('data-current', '')
}