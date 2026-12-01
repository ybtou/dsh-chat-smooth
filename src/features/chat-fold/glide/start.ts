/** Waiting for a frame a paused roll can actually be painted in. */

import { requestFrame } from '@dsh-chat-smooth/engine/frame'

/** A frame that arrives later than this is a stall: the press's own layout is still running and a roll started in it would paint mid-stretch. */
const FOLD_STEADY_GAP_MS = 24
/** Frames a roll waits at most for a steady one before starting anyway. */
const FOLD_STEADY_WAIT_FRAMES = 2

/**
 * Start a paused roll once frames arrive on time.
 *
 * The press starts the host's own layout of the inserted body in the same task, and that
 * layout can cost one frame or three. A roll started inside it paints its first frame already
 * that far in — a fifth of a short roll — and no curve can take that back. Held on its first
 * keyframe, the roll waits for a frame that arrives on time, so the first frame it paints is
 * the one it was meant to start from.
 */
export function startRollWhenSteady(start: () => void) {
  let lastMark = performance.now()
  const step = (waited: number) => {
    window.requestAnimationFrame(() => {
      const now = performance.now()
      const gap = now - lastMark
      lastMark = now
      if (gap > FOLD_STEADY_GAP_MS && waited < FOLD_STEADY_WAIT_FRAMES) {
        step(waited + 1)
        return
      }
      requestFrame({ write: start })
    })
  }
  step(0)
}