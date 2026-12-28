/**
 * Upstream dsh-claude-style sync checks (Nwflower/dsh-claude-style, 2026-12-25 fixes).
 * Self-contained: the running-owner probe below runs the bundled function on plain objects.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const read = (p) => readFile(resolve(root, p), 'utf8')
const [clientArtifact, vendorArtifact, chatWait, runningOwner, player, waitCss, turnActivity, fold, sendFlight, dom, snapshot, bus, matchPlan, selectorFeatures, runningOwnerSrc] = await Promise.all([
  read('client.js'), read('vendor/bundle.js'),
  read('vendor/src/features/chat-wait/chat-wait.ts'),
  read('vendor/src/features/chat-wait/running-owner.ts'),
  read('vendor/src/features/chat-wait/corner-dots-player.ts'),
  read('vendor/src/features/chat-wait/chat-wait.css'),
  read('vendor/src/features/chat-wait/turn-activity.ts'),
  read('src/84-fold.js'), read('src/83-send-flight.js'), read('src/40-dom.js'), read('src/80-send-snapshot.js'),
  read('vendor/src/engine/bus.ts'), read('vendor/src/engine/match-plan.ts'), read('vendor/src/engine/selector-features.ts'),
  read('vendor/src/engine/host-seats.ts'),
])

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

// --- 1. chat-wait ownership + visibility fix (ba6d9210) ---
check('chat-wait watches the whole flow slot per running row and drops the stale shape caches',
  chatWait.includes('interface OwnershipWatch') && chatWait.includes('const root = row.closest(CHAT_FLOW_SELECTOR) ?? row')
    && chatWait.includes('if (watch.verdict?.words !== words)') && !chatWait.includes('tailVerdicts') && !chatWait.includes('foreignVerdicts')
    && chatWait.includes('for (const watch of ownershipWatches.values()) watch.verdict = undefined'))
check('vendored chat-wait keeps the local rc.3/rc.4 running-part markers and hostParts cleanup',
  chatWait.includes('markRunningParts') && chatWait.includes('hostParts.get(words)?.()') && chatWait.includes('@dsh-smooth-chat/contracts/dom'))
check('running-owner requires non-empty text content and restores the words marker synchronously',
  runningOwner.includes('element.textContent.trim() !== \'\'') && runningOwner.includes('if (!words.hasAttribute(wordsAttribute)) return !words.checkVisibility(VISIBILITY)')
    && runningOwner.includes('words.setAttribute(wordsAttribute, \'\')'))

// --- 2. wait-loader dots state and size (68b7182f) ---
check('the corner-dots loader is 20x20 and the CSS seat matches it',
  player.includes('const LOADER_SIZE = 20') && waitCss.includes('width: 20px;') && waitCss.includes('height: 20px;')
    && !waitCss.includes('width: 18px;') && !waitCss.includes('height: 14px;'))
check('preparing a tool call uses the default corner-dots state',
  turnActivity.includes("if (newest === 'tool-call') return { words: ACTIVITY_TOOL_CALL, state: 'default' }"))

// --- 3. fold click deferral (8f1122da) ---
const foldControlAt = fold.indexOf('const control = foldControlAt(target)')
const foldShutting = fold.indexOf('if (shutting) {', foldControlAt)
check('fold resolves the disclosure control before deferring a press during a collapse',
  foldControlAt > 0 && foldShutting > foldControlAt && fold.slice(foldShutting, foldShutting + 160).includes('queued = control')
    && !fold.includes('queued = target\n      event.stopPropagation()'))
check('fold still mirrors the rc.1 selection guard before deferring',
  fold.indexOf('document.getSelection()') > foldControlAt && fold.indexOf('document.getSelection()') < foldShutting)

// --- 4. chat-send capture narrowing (422fcd58, adapted to host _primary buttons) ---
check('send capture is scoped to the pressed composer and to the editor on Enter',
  sendFlight.includes('const card = target.closest(DOM.COMPOSER_CARD)') && sendFlight.includes('findComposerInput(card)')
    && sendFlight.includes('event.target.closest(DOM.COMPOSER_INPUT)') && sendFlight.includes('captureOrigin(input)')
    && dom.includes('function findComposerInput(scope = document)'))
check('send capture skips the rc.1 stop button that now shares the _primary class',
  sendFlight.includes("button.querySelector(':scope > svg > rect') !== null") && sendFlight.includes('captureOrigin(button)'))
check('snapshot reuses the card box when the card is its own painted surface',
  snapshot.includes('surface.element === card ? box : inPageBox(surface.element.getBoundingClientRect())'))
check('the built client carries the narrowed send capture and fold deferral',
  clientArtifact.includes('findComposerInput(card)') && clientArtifact.includes("button.querySelector(':scope > svg > rect') !== null")
    && clientArtifact.includes('queued = control'))

// --- 5. engine refactors (a4994172 + 3af9a5da + 5a744f7c): bus, match-plan, selector-features ---
check('bus keeps subscriptions in one insertion-ordered Set and updates observed targets in place',
  bus.includes('const mutationSubscriptions = new Set<MutationSubscription>()') && bus.includes('mutationObserver.observe(target, init)')
    && bus.includes('export const observeMatches = createRegistryGroup(false)') && bus.includes('export const observeMarker'))
check('selector feature extraction and indexable attribute tests live in selector-features.ts',
  selectorFeatures.includes('export function selectorFeatures(') && selectorFeatures.includes('export function indexableAttribute(')
    && matchPlan.includes("import { indexableAttribute } from './selector-features'") && bus.includes("import { selectorFeatures } from './selector-features'"))
check('vendored host-seats still compiles against the new bus exports',
  runningOwnerSrc.includes('cacheFirstMatch') && runningOwnerSrc.includes('observeMatches') && runningOwnerSrc.includes('subscribeMutations')
    && !runningOwnerSrc.includes('takePendingMutations'))

// --- 6. behavior: foreignRunningLineOwns on plain objects ---
const vendor = new Function(vendorArtifact + '; return __DSH_CHAT_SMOOTH_VENDOR__;')()
const WORDS_ATTR = 'data-dsh-claude-words'
class FakeHTMLElement {
  constructor(props = {}) { Object.assign(this, props) }
  getAttribute(name) { return this.attrs?.has(name) ? this.attrs.get(name) : null }
  hasAttribute(name) { return this.attrs?.has(name) ?? false }
  setAttribute(name, value) { this.attrs.set(name, String(value)) }
  removeAttribute(name) { this.attrs.delete(name) }
}
globalThis.HTMLElement = FakeHTMLElement
function scenario({ replacementText, replacementInner, replacementVisible = true, wordsMarked, wordsExternallyHidden }) {
  const words = new FakeHTMLElement({
    attrs: new Map(wordsMarked ? [[WORDS_ATTR, '']] : []),
    visibilityCalls: 0,
    checkVisibility() {
      this.visibilityCalls += 1
      // Our marker hides the words; without it, an external owner still hides them when flagged.
      return !this.hasAttribute(WORDS_ATTR) && !wordsExternallyHidden
    },
  })
  const replacement = new FakeHTMLElement({
    attrs: new Map(),
    textContent: replacementText,
    innerText: replacementInner,
    checkVisibility: () => replacementVisible,
  })
  const siblings = [words, replacement]
  words.parentElement = { children: siblings }
  const own = vendor.foreignRunningLineOwns(words, undefined, WORDS_ATTR)
  return { own, words, wordsMarkedAfter: words.hasAttribute(WORDS_ATTR), visibilityCalls: words.visibilityCalls }
}
{
  const empty = scenario({ replacementText: '   ', replacementInner: 'Third-party status', wordsMarked: true, wordsExternallyHidden: true })
  check('an in-place edit that leaves only whitespace textContent does not claim ownership',
    empty.own === false && empty.wordsMarkedAfter === true, JSON.stringify({ own: empty.own, marked: empty.wordsMarkedAfter }))
  const visible = scenario({ replacementText: 'Third-party status', replacementInner: 'Third-party status', wordsMarked: true, wordsExternallyHidden: false })
  check('a readable replacement over words visible once our marker is lifted does not own them, and the marker returns',
    visible.own === false && visible.wordsMarkedAfter === true && visible.visibilityCalls === 1,
    JSON.stringify({ own: visible.own, marked: visible.wordsMarkedAfter, calls: visible.visibilityCalls }))
  const hidden = scenario({ replacementText: 'Third-party status', replacementInner: 'Third-party status', wordsMarked: true, wordsExternallyHidden: true })
  check('a readable replacement over externally hidden words owns them, and the marker returns',
    hidden.own === true && hidden.wordsMarkedAfter === true && hidden.visibilityCalls === 1,
    JSON.stringify({ own: hidden.own, marked: hidden.wordsMarkedAfter, calls: hidden.visibilityCalls }))
  const unmarkedHidden = scenario({ replacementText: 'Third-party status', replacementInner: 'Third-party status', wordsMarked: false, wordsExternallyHidden: true })
  check('unmarked words that are externally hidden are owned without touching attributes',
    unmarkedHidden.own === true && unmarkedHidden.wordsMarkedAfter === false && unmarkedHidden.visibilityCalls === 1,
    JSON.stringify({ own: unmarkedHidden.own, marked: unmarkedHidden.wordsMarkedAfter, calls: unmarkedHidden.visibilityCalls }))
  const unmarkedVisible = scenario({ replacementText: 'Third-party status', replacementInner: 'Third-party status', wordsMarked: false, wordsExternallyHidden: false })
  check('unmarked words that stay visible are not owned', unmarkedVisible.own === false && unmarkedVisible.wordsMarkedAfter === false)
}

console.log(failures === 0 ? 'upstream sync checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
