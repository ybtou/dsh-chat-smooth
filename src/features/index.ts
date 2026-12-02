/**
 * Every feature this plugin ships, each manifest joined to its installer, in
 * the ascending order the manifests declare. The order is the install order and
 * the scheduler's pass order, so a feature listed later sees a settled page.
 */

import type { Feature } from '../core/feature'
import chatFollow from './chat-follow/chat-follow.manifest'
import { install as installChatFollow } from './chat-follow/chat-follow'
import chatAnchor from './chat-anchor/chat-anchor.manifest'
import { install as installChatAnchor } from './chat-anchor/chat-anchor'
import chatFold from './chat-fold/chat-fold.manifest'
import { install as installChatFold } from './chat-fold/chat-fold'
import chatReveal from './chat-reveal/chat-reveal.manifest'
import { install as installChatReveal } from './chat-reveal/chat-reveal'
import rowSkip from './row-skip/row-skip.manifest'
import { install as installRowSkip } from './row-skip/row-skip'
import caret from './caret/caret.manifest'
import { install as installCaret } from './caret/caret'
import chatUpdate from './chat-update/chat-update.manifest'
import { install as installChatUpdate } from './chat-update/chat-update'

export const FEATURES: readonly Feature[] = [
  { ...chatFollow, install: installChatFollow },
  { ...chatAnchor, install: installChatAnchor },
  { ...chatFold, install: installChatFold },
  { ...chatReveal, install: installChatReveal },
  { ...rowSkip, install: installRowSkip },
  { ...caret, install: installCaret },
  { ...chatUpdate, install: installChatUpdate },
]
