import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'chatWait',
  order: 205,
  contracts: ["chat.flow","chat.running","chat.running-text","chat.scroller","conversation.session"],
  stylesheets: [{"file":"chat-wait.css","rank":175}],
} satisfies FeatureManifest
