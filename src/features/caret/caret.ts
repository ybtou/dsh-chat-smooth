import { readPrefs, subscribePrefs } from '../../core/prefs'
import { createCaretMotion } from './caret-motion'

/**
 * Install the caret motion and keep it in step with the preference.
 *
 * The switch installs this feature mid-session: the surface the reader is in
 * already holds the focus, and no selection event follows to draw its caret.
 */
export function install() {
  const motion = createCaretMotion(() => readPrefs().caretMotion)
  const stopPrefs = subscribePrefs(() => motion.resync())
  motion.resync()
  return () => {
    stopPrefs()
    motion.dispose()
  }
}
