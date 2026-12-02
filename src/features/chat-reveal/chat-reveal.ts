import { CHAT_REVEAL_ATTR } from '../../constants'
import { mountRevealStylesheet } from '../../core/stylesheet'
import { keepMotionEngine } from '../../core/motion-engine'
import { createChatRevealEngine } from './reveal-engine'
import { revealStepsSheet } from './reveal-steps'

/**
 * The token reveal's installer: new characters fade in.
 *
 * The entry installs this only while the preference is on and dsh-chat-ux, whose
 * step highlights over the same text would stack with these, is off the page
 * (the manifest); uninstalled, there are no step rules, no scan observer and no
 * paint frames. The engine answers null where the browser cannot draw the fade,
 * and the mark the stylesheet reads is not written then either (D40).
 *
 * The step rules are mounted with the engine and go when it goes (D108): they
 * are the one part of this plugin whose rules the browser re-matches over every
 * element of a streaming answer, so a page that shows no fade carries none.
 */
export function install() {
  return keepMotionEngine(CHAT_REVEAL_ATTR, () => {
    const stopSheet = mountRevealStylesheet(revealStepsSheet())
    const stopEngine = createChatRevealEngine()
    if (stopEngine === null) {
      stopSheet()
      return null
    }
    return () => {
      stopEngine()
      stopSheet()
    }
  })
}
