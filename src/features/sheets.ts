/**
 * The sheets the main style element carries, and the order they go in. Each
 * feature names its own files and ranks in its manifest, so the order has one
 * source; this module holds only the text of each file, because esbuild can
 * import a stylesheet only through a path written in the source.
 */

import type { FeatureStylesheet } from '../core/feature'
import type { HandleName } from '../core/handles'
import chatFollow from './chat-follow/chat-follow.manifest'
import chatFold from './chat-fold/chat-fold.manifest'
import chatReveal from './chat-reveal/chat-reveal.manifest'
import rowSkip from './row-skip/row-skip.manifest'
import caret from './caret/caret.manifest'
import chatUpdate from './chat-update/chat-update.manifest'
import chatFollowCss from './chat-follow/chat-follow.css'
import foldCss from './chat-fold/fold.css'
import foldMotionCss from './chat-fold/fold-motion.css'
import messageFoldCss from './chat-fold/message-fold.css'
import rowSkipCss from './row-skip/row-skip.css'
import caretCss from './caret/caret.css'
import chatUpdateCss from './chat-update/chat-update.css'

/** The text behind every file a manifest names, keyed `<handle>/<file>`: two features may repeat a file name. */
const SHEET_TEXT: Readonly<Record<string, string>> = {
  'rowSkip/row-skip.css': rowSkipCss,
  'chatFollow/chat-follow.css': chatFollowCss,
  'chatFold/fold.css': foldCss,
  'chatFold/message-fold.css': messageFoldCss,
  'chatFold/fold-motion.css': foldMotionCss,
  'caret/caret.css': caretCss,
  'chatUpdate/chat-update.css': chatUpdateCss,
}

/** Every feature that declares a sheet, as the main element reads them. */
const DECLARING: readonly { id: HandleName, stylesheets: readonly FeatureStylesheet[] }[] = [
  rowSkip,
  chatFollow,
  chatFold,
  chatReveal,
  caret,
  chatUpdate,
]

/** One sheet the main element carries, before its text is looked up. */
interface DeclaredSheet {
  /** The handle of the feature that declared it. */
  handle: string
  file: string
  rank: number
}

const declared: DeclaredSheet[] = []
for (const manifest of DECLARING) {
  for (const sheet of manifest.stylesheets) {
    // A generated sheet is built from its feature's own rules; a feature or
    // surface sheet ships on an element of its own (D74, D108). Neither is part
    // of the element this module feeds.
    if (!('file' in sheet) || sheet.scope === 'surface' || sheet.scope === 'feature') continue
    declared.push({ handle: manifest.id, file: sheet.file, rank: sheet.rank })
  }
}

/** The text of each sheet the main style element carries, lowest rank first. */
export const MAIN_SHEETS: readonly string[] = declared
  .sort((left, right) => left.rank - right.rank)
  .map((sheet) => {
    const text = SHEET_TEXT[`${sheet.handle}/${sheet.file}`]
    // A manifest naming a file no source imports would mount a sheet without its
    // rules and the build would still pass; refuse that here instead.
    if (text === undefined) throw new Error(`main sheets: no import for ${sheet.handle}/${sheet.file}`)
    return text
  })