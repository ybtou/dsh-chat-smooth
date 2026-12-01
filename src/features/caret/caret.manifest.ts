import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'caret',
  order: 240,
  contracts: ['composer.input', 'composer.textarea'],
  pref: 'caretMotion',
  // dsh-chat-ux draws its own caret on the same surfaces, and two drawn carets
  // blink out of phase; that plugin owns the behaviour while it is on the page.
  yieldsTo: 'dsh-chat-ux',
  stylesheets: [{ file: 'caret.css', rank: 220 }],
  settingsRows: [{
    tab: 'motion',
    rank: 30,
    pref: 'caretMotion',
    title: 'caretTitle',
    desc: 'caretDesc',
    choiceLabels: {
      typing: 'caretTyping',
      off: 'caretOff',
    },
    stillWhenReduced: true,
  }],
  cases: ['caret'],
} satisfies FeatureManifest
