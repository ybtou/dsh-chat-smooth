import { requestFrame } from '../frame'
import type { Dispatch } from './types'

/**
 * The resize and scroll frame: fixed popovers are anchored to their trigger,
 * and a scroll or a resize moves that anchor, so whichever is open re-resolves
 * it in the same frame. Scroll fires per frame at most, and a window drag fires
 * far faster, so both are coalesced into one frame the way the pass is (D40).
 * A frame with a resize in it is a resize; otherwise it is a scroll, handed the
 * targets that scrolled, so work that follows sizes skips a frame that only
 * moved content — the host scrolls a hovered sidebar title every frame.
 */
export function createViewportFrames(dispatch: Dispatch) {
  let cancelFrame: (() => void) | null = null
  let resized = false
  // Per frame: the targets that scrolled since the frame was queued, dropped
  // when its write phase hands them on or the scheduler stops.
  let scrolledTargets: EventTarget[] = []

  function queue() {
    if (cancelFrame !== null) return
    cancelFrame = requestFrame({
      read() {
        dispatch('measureReposition', resized ? 'resize' : 'scroll')
      },
      write() {
        cancelFrame = null
        const reason = resized ? 'resize' : 'scroll'
        const scrolled = scrolledTargets
        resized = false
        scrolledTargets = []
        dispatch('reposition', reason, scrolled)
      },
    })
  }

  function onResize() {
    resized = true
    queue()
  }

  function onScroll(event: Event) {
    if (event.target !== null && !scrolledTargets.includes(event.target)) scrolledTargets.push(event.target)
    queue()
  }

  return {
    add() {
      window.addEventListener('resize', onResize)
      window.addEventListener('scroll', onScroll, true)
    },
    remove() {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
      if (cancelFrame !== null) cancelFrame()
      cancelFrame = null
      resized = false
      scrolledTargets = []
    },
  }
}