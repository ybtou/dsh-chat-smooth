/**
 * DSH 0.4.1-alpha.2 contract checks.
 * Baseline: deepseek-ai/deepseek-harness dsh-v0.4.1-alpha.2 (361c7c02f1cdfd9afb63042cbbdf7f909d127754).
 * Self-contained, offline. alpha.2 wraps the composer scrollport in .draft,
 * gives fitted user bubbles an inner painted line block, and adds composer expansion.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const artifact = await readFile(resolve(root, 'client.js'), 'utf8')
const src = (name) => readFile(resolve(root, 'src', name), 'utf8')
const snapshotSource = await src('80-send-snapshot.js')
const shapeSource = await src('81-send-shape.js')
const morphSource = await src('82-send-morph.js')
const flightSource = await src('83-send-flight.js')
const antigravitySource = await src('99-antigravity-composer.js')
const domSource = await src('40-dom.js')

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

// --- engines.dsh range covers alpha.2 ---
const range = String(pkg.engines?.dsh ?? '')
check('engines.dsh range covers 0.4.1-alpha.2', range.includes('>=0.3.0-alpha.1') && range.includes('<0.5.0'), range)

// --- alpha.2 InputBar wraps the scrollport in .draft ---
check('composer snapshot resolves the alpha.2 scrollport by index path within the card',
  snapshotSource.includes('function pathWithin(ancestor, descendant)') 
    && snapshotSource.includes('const path = pathWithin(card, node)')
    && snapshotSource.includes('const scrollPath = scroll === null ? null : pathWithin(card, scroll)')
    && snapshotSource.includes('const draftScroll = chatSendElementAt(clone, scrollPath)')
    && !snapshotSource.includes('scroll.parentElement !== card')
    && !snapshotSource.includes('scroll.closest(DOM.COMPOSER_CARD) !== card'))
check('composer snapshot keeps the cloned scrollport so a long draft keeps its scroll position',
  snapshotSource.includes('draftScroll,')
    && morphSource.includes('snapshot.draftScroll ?? snapshot.draft'))
check('composer snapshot pins the cloned scrollport height for the alpha.2 hero draft',
  snapshotSource.includes('const scrollBox = surface.element === scroll ? surfaceBox : inPageBox(scroll.getBoundingClientRect())')
    && snapshotSource.includes("['height', scrollBox.height + 'px']")
    && snapshotSource.includes("['min-height', '0px']")
    && snapshotSource.includes("['max-height', 'none']"))
check('plain Enter in an expanded alpha.2 composer is not captured as a send',
  flightSource.includes("card.hasAttribute('data-composer-expanded')")
    && flightSource.includes('if (card !== null && card.hasAttribute'))
check('Antigravity keeps composer text and placeholder clear of the alpha.2 resize button',
  antigravitySource.includes('[data-composer-card][data-composer-expandable] [data-composer-input]')
    && antigravitySource.includes('padding-inline-end: 32px;')
    && antigravitySource.includes('[data-composer-card][data-composer-expandable] [data-composer-placeholder]')
    && antigravitySource.includes('inset-inline-end: 32px;'), 'expandable padding')
check('Antigravity lets the alpha.2 composer card shrink with its content',
  /flex: 0 1 auto;\r?\n\s*border-radius: 18px;/.test(antigravitySource))
check('Antigravity attachment rail clears the alpha.2 expand control',
  antigravitySource.includes('margin: 0 calc(12px + var(--dsh-composer-attachment-clearance, 0px)) 2px 12px;'), 'attachment clearance')

// --- alpha.2 fitted user bubbles paint through an inner line block ---
check('fitted user bubbles expose their painted inner line block to the send morph',
  snapshotSource.includes('function chatSendBubblePaint(bubble)')
    && snapshotSource.includes('colorAlpha(getComputedStyle(child).backgroundColor) > 0')
    && morphSource.includes('const paint = chatSendBubblePaint(bubble)')
    && morphSource.includes('chatSendOpaque(paintStyle.backgroundColor')
    && morphSource.includes('chatSendTextLayer(paint, paintStyle)')
    && shapeSource.includes('chatSendTextLayer(paint, paintStyle)')
    && shapeSource.includes('function maxContentWidthOf(bubble, paint = chatSendBubblePaint(bubble))'))
check('fitted bubble paint inset and line offset feed the morph geometry',
  morphSource.includes('paintStyle.paddingLeft') && morphSource.includes('chatSendPaintX(paint)')
    && morphSource.includes('paintStyle.paddingTop') && morphSource.includes('paintStyle.paddingBottom')
    && morphSource.includes('paintStyle.paddingRight'))
check('the fitted-bubble helper and its call sites survive bundling',
  artifact.includes('function chatSendBubblePaint(bubble)')
    && artifact.includes('const paint = chatSendBubblePaint(bubble)')
    && artifact.includes('data-composer-expanded'), 'bundled')

// --- alpha.2 keeps the host anchors this plugin reads ---
check('alpha.2 host anchors stay on the plugin contract',
  domSource.includes("COMPOSER_CARD: '[data-composer-card]'")
    && domSource.includes("COMPOSER_INPUT: '[data-composer-input]'")
    && domSource.includes("COMPOSER_SCROLL: '[data-input-scroll]'")
    && domSource.includes("MESSAGE_BUBBLE: '[data-message-bubble]'")
    && domSource.includes("CHAT_FLOW: '[data-chat-flow]'")
    && artifact.includes("COMPOSER_SCROLL: '[data-input-scroll]'"), 'anchors')
check('the plugin still keys the flight on the local echo and the marked message bubble',
  flightSource.includes("CHAT_ECHO_SELECTOR = DOM.CHAT_FLOW + ' ' + DOM.SUBMISSION_ECHO")
    && flightSource.includes('captureOrigin(input)')
    && domSource.includes("SUBMISSION_ECHO: '[data-submission-echo]'")
    && domSource.includes("MESSAGE_BUBBLE: '[data-message-bubble]'"), 'echo contract')

console.log(failures === 0 ? '0.4.1-alpha.2 contract checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
