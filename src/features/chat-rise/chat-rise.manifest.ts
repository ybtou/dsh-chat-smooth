import type { FeatureManifest } from '../../core/feature'

/**
 * Blocks arrive at a pace the reader watches, so the fade answers to the switch
 * the package's other motion answers to and carries no switch of its own. It
 * draws with the Web Animations API, so it mounts no stylesheet either.
 */
export default {
  id: 'chatRise',
  order: 215,
  contracts: ['chat.flow-kind', 'process.content', 'process.group'],
  pref: 'chatAnimations',
  stylesheets: [],
  cases: ['chat-rise'],
} satisfies FeatureManifest
