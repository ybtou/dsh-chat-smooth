import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'chatFollow',
  order: 215,
  contracts: ["chat.scroller","chat.following-tail-attribute","fold.toggle"],
  stylesheets: [{"file":"chat-follow.css","rank":165}],
} satisfies FeatureManifest
