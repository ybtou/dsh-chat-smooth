import { requestFrame } from '@dsh-chat-smooth/engine/frame'
import { conversationScroller } from '@dsh-chat-smooth/engine/chat-dom'
import { conversationSessionId, findConversationSession } from '@dsh-chat-smooth/engine/host'
import { readPrefs, subscribePrefs } from '../../core/prefs'
import { TURN_NAV_POSITION_RIGHT_CENTER } from '../../constants'
import { registerPopover, unregisterPopover } from '../../shared/popover'
import { createTurnCard } from './turn-nav-card'
import type { TurnCard } from './turn-nav-card'
import { createTurnNavHost } from './turn-nav-host'
import { createTurnNavJump } from './turn-nav-jump'
import { createTurnRail } from './turn-nav-rail'
import { createTurnNavState, TURN_NAV_POPOVER } from './turn-nav-state'
import type { NavigationReading } from './turn-nav-state'
import type { HostContext } from '@dsh-chat-smooth/engine/host'
import type { FeatureUi } from '../../core/feature'
import type manifest from './turn-nav.manifest'

/**
 * The conversation navigator: the turn rail along the conversation edge chosen
 * by `turnNavPosition`, drawn by the skin at the pitch of the list it opens into.
 *
 * The host draws its own rail (ui-chat's TurnNavigator, read through
 * turn-nav-host.ts): one short mark per turn, ten pixels apart, following
 * the reading position, a mark's click jumping to its turn. The skin draws
 * its rail in the same seat, one mark per turn at the card's row pitch (24px),
 * and keeps the host's rail laid out but unseen: the host's marks are what a
 * jump presses, and its current mark is the reading position the skin's
 * rail follows. On top of that rail:
 *
 *   list     the pointer reaching the rail opens a card over it, one row per
 *            turn with the prompt that opened it. Each row sits exactly
 *            where its mark was — the turn being read stays where its mark
 *            stood, under the hand stays the turn that was under it — and
 *            the card's wheel scrolls rail and rows together. A press jumps.
 *   keys     Alt+↑ / Alt+↓ jump to the previous or the next turn.
 *   landing  the turn a jump lands on shows a short line over its first row.
 *
 * The skin's rail takes its seat from the rules the host's stylesheet places
 * its own rail with (turn-nav.css), so placing it reads no layout. The rows
 * follow the host's `mergeTurnRailItems`, so both rails agree on every turn.
 *
 * The host's rail is the contract: a jump presses its mark, which also pages in
 * a turn outside the loaded window. Its marks render only near its own scroll
 * position, so an unrendered mark is scrolled to first. The host lands a loaded
 * turn in one frame; the skin restores the position before that frame paints
 * and glides through the scroll owner (D40). The keys stand down while a draft,
 * a dialog or dsh-plugin-msg-nav holds them, and a quick repeat steps on from
 * the last target, since the reading position is still on its way there.
 *
 * A host interface for jumping to a turn replaces the pressed marks.
 */

/**
 * Whether a scroll can move the reading position or the host rail's marks: the
 * conversation's scroller or a box holding it, or a scroller inside the rail.
 * While no conversation scroller is found, every scroll counts.
 */
function movesReading(rail: HTMLElement, target: EventTarget) {
  if (!(target instanceof Node)) return true
  const scroller = conversationScroller()
  return scroller === null || target.contains(scroller) || rail.contains(target)
}

export function install(ctx: HostContext, ui: FeatureUi<typeof manifest>) {
  const host = createTurnNavHost(ctx)
  const state = createTurnNavState()
  const onRight = () => readPrefs().turnNavPosition === TURN_NAV_POSITION_RIGHT_CENTER

  let card: TurnCard | null = null
  const rail = createTurnRail(state, {
    closeCard: () => { card?.closeCard() },
    openCard: () => { card?.openCard() },
    scheduleRefresh: () => { scheduleRefresh() },
  })

  const jump = createTurnNavJump({ host, scheduleRefresh })

  const turnCard = createTurnCard({
    rail,
    state,
    chatText: () => host.chatText(),
    onRight,
    jumpTo: (turn: number) => { jump.jumpTo(turn) },
  })
  card = turnCard

  registerPopover(TURN_NAV_POPOVER, () => { card?.closeCard() })

  /** Re-read the reading position once per frame while the conversation scrolls. */
  function scheduleRefresh() {
    if (state.cancelRefreshFrame !== null) return
    let reading: NavigationReading | null = null
    state.cancelRefreshFrame = requestFrame({
      read() {
        reading = readNavigation()
      },
      write() {
        state.cancelRefreshFrame = null
        const measured = reading
        reading = null
        if (state.stopped || measured === null) return
        if (state.hostRail !== measured.found || state.drawnItems !== measured.items || !matchesNavigation(measured)) {
          ui.schedule?.()
          return
        }
        rail.applyReading(measured)
        if (state.open) turnCard.placeCard()
      },
    })
  }

  let lastPosition = readPrefs().turnNavPosition
  const offPrefs = subscribePrefs(() => {
    const next = readPrefs().turnNavPosition
    if (next === lastPosition) return
    lastPosition = next
    if (state.hostRail !== null) scheduleRefresh()
  })

  /**
   * Both pass and scroll-refresh read the native position before skin writes.
   * A newly mounted rail gets its own resolved height on the next refresh.
   */
  function readNavigation(): NavigationReading | null {
    const session = findConversationSession()
    const sessionId = conversationSessionId(session)
    const found = host.findRail()
    if (session === null || sessionId === null || found === null) return null
    const items = host.turnItems(sessionId)
    const current = host.readCurrent(found, items, state.currentReading)
    const own = state.mounted === null ? null : state.mounted.rail
    let maxHeight = -1
    if (own !== null && own.isConnected && state.hostRail === found && own.parentElement === found.parentElement) {
      const limit = Number.parseFloat(getComputedStyle(own).maxHeight)
      maxHeight = Number.isFinite(limit) ? limit : Infinity
    }
    return { session, sessionId, found, slot: found.parentElement, items, current, ownRail: own, maxHeight }
  }

  function matchesNavigation(reading: NavigationReading) {
    return reading.found.isConnected && findConversationSession() === reading.session
      && conversationSessionId(reading.session) === reading.sessionId && host.findRail() === reading.found
      && reading.found.parentElement === reading.slot && host.turnItems(reading.sessionId) === reading.items
      && host.matchesCurrent(reading.current)
  }

  function measure() {
    state.passReading = readNavigation()
  }

  ui.turnNav = {
    measure,
    sync() {
      const measured = state.passReading
      state.passReading = null
      const found = host.findRail()
      const sessionId = conversationSessionId(findConversationSession())
      const chat = host.chatText()
      if (found === null || sessionId === null || chat === null) {
        rail.unmountRail()
      } else if (!rail.mountRail(found)) {
        // The host rail has no seat this pass, so nothing is drawn on it and
        // the next pass (scheduled below) looks again.
        state.railMaxHeight = -1
        scheduleRefresh()
      } else {
        const items = host.turnItems(sessionId)
        const ready = measured !== null && measured.found === found && measured.items === items && matchesNavigation(measured)
        const redrawn = state.drawnItems !== items
        rail.drawMarks(items)
        if (ready && measured !== null) rail.applyReading(measured, redrawn)
        else {
          state.railMaxHeight = -1
          scheduleRefresh()
        }
        if (state.open && redrawn) {
          turnCard.renderRows(items, chat)
          scheduleRefresh()
        }
      }
      jump.stampLanding()
    },
    owns(target: Node) {
      return turnCard.owns(target) || (state.mounted !== null && state.mounted.rail.contains(target))
    },
    close() {
      turnCard.closeCard()
    },
    onKey: jump.onKey,
    /** The shell language changed: the rows' words are rebuilt the next time they show. */
    onCopyChange() {
      turnCard.forgetRows()
    },
    /**
     * The reading position and the card's seat move with the conversation's
     * scroll and the rail's own; a scroll elsewhere (the sidebar's list, a
     * marquee title) moves neither.
     */
    reposition(reason, scrolled) {
      const hostRail = state.hostRail
      if (hostRail === null) return
      if (reason === 'scroll' && !scrolled.some(target => movesReading(hostRail, target))) return
      scheduleRefresh()
    },
  }

  return () => {
    state.stopped = true
    offPrefs()
    host.stop()
    if (state.cancelRefreshFrame !== null) state.cancelRefreshFrame()
    state.cancelRefreshFrame = null
    rail.unmountRail()
    state.mounted = null
    jump.stop()
    turnCard.release()
    card = null
    unregisterPopover(TURN_NAV_POPOVER)
    delete ui.turnNav
  }
}