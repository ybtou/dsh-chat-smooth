import type { FeatureManifest } from '../../core/feature'
import { CHAT_UPDATE_ON } from '../../constants'

export default {
  id: 'chatUpdate',
  order: 250,
  // The check reads this package's own manifest over the network and may hand
  // the profile manager an update; it touches no host element.
  contracts: [],
  pref: 'chatUpdate',
  prefValues: [CHAT_UPDATE_ON],
  stylesheets: [{ file: 'chat-update.css', rank: 230 }],
  settingsRows: [{
    tab: 'general',
    rank: 95,
    pref: 'chatUpdate',
    title: 'chatUpdateTitle',
    desc: 'chatUpdateDesc',
    choiceLabels: {
      on: 'chatUpdateOn',
      off: 'chatUpdateOff',
    },
  }],
  cases: ['chat-update'],
} satisfies FeatureManifest
