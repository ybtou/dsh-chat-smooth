/**
 * DSH 0.4.0-rc.1 contract checks (source baseline: GitHub deepseek-ai/deepseek-harness
 * tag dsh-v0.4.0-rc.1, commit a27af8b2726eccfcbdbffc1c79b5100248bb81bc).
 * Self-contained: the assertions below mirror the rc.1 source shapes and run offline.
 * rc.1 leaves a turn-process placeholder at height 0 (data-chat-empty), resets the width
 * variables below the chat column and the composer card, wraps the model and attachments
 * slots in display:contents divs, and lets DisclosureRow keep a click that ends a drag
 * selection. These checks pin the plugin's answers to those changes.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const clientArtifact = await readFile(resolve(root, 'client.js'), 'utf8')
const src = (name) => readFile(resolve(root, 'src', name), 'utf8')
const stylesSource = await src('05-styles.js')
const foldSource = await src('84-fold.js')
const mdThemeSource = await src('85-md-theme.js')
const settingsSource = await src('91-settings.js')
const antigravitySource = await src('99-antigravity-composer.js')

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

// --- 1. engines.dsh range covers 0.4.0-rc.1 ---
function parseSemver(text) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(text).trim())
  if (!m) return null
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] === undefined ? [] : m[4].split('.') }
}
function cmpSemver(a, b) {
  for (const k of ['major', 'minor', 'patch']) { if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1 }
  if (a.pre.length === 0 && b.pre.length === 0) return 0
  if (a.pre.length === 0) return 1
  if (b.pre.length === 0) return -1
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    if (a.pre[i] === undefined) return -1
    if (b.pre[i] === undefined) return 1
    if (a.pre[i] === b.pre[i]) continue
    const an = /^\d+$/.test(a.pre[i]), bn = /^\d+$/.test(b.pre[i])
    if (an && bn) return Number(a.pre[i]) < Number(b.pre[i]) ? -1 : 1
    if (an !== bn) return an ? -1 : 1
    return a.pre[i] < b.pre[i] ? -1 : 1
  }
  return 0
}
const range = String(pkg.engines?.dsh ?? '')
const admits = (version) => {
  const v = parseSemver(version)
  return v !== null && range.includes('>=0.3.0-alpha.1') && range.includes('<0.5.0')
    && cmpSemver(v, parseSemver('0.3.0-alpha.1')) >= 0 && cmpSemver(v, parseSemver('0.5.0')) < 0
}
check('engines.dsh admits 0.4.0-rc.1 alongside alpha.1 and rc.5, and still excludes 0.2.3 and 0.5.0',
  admits('0.4.0-rc.1') && admits('0.4.0-alpha.1') && admits('0.3.0-rc.5') && !admits('0.2.3') && !admits('0.5.0'), range)

// --- 2. data-chat-empty placeholders stay out of content-visibility ---
const cvSelector = '[data-chat-flow] [data-chat-flow-key]:not([hidden]):not([data-chat-empty])'
check('longChatRender leaves rc.1 data-chat-empty placeholders to the host instead of skipping them',
  stylesSource.includes(cvSelector) && clientArtifact.includes(cvSelector), cvSelector)
check('the content-visibility rule still applies only to top-level flow rows',
  stylesSource.includes('[' + 'data-chat-flow] [data-chat-flow-key]') && stylesSource.includes('content-visibility: auto')
    && stylesSource.includes('[data-step-process-body] [data-chat-flow-key]'), 'top-level scope')

// --- 3. width variables reset below the chat column ---
const tableRule = /table\[\$\{MD_TABLE_HEAD_ATTR\}\]\s*\{([^}]*)\}/.exec(mdThemeSource)?.[1] ?? ''
check('themed tables cap at 100% of the markdown box instead of reading the column width variable rc.1 resets',
  /max-width:\s*100%\s*!important/.test(tableRule) && !mdThemeSource.includes('var(--dsh-chat-content-width'),
  tableRule.replace(/\s+/g, ' ').trim())

// --- 4. DisclosureRow selection guard mirrored in the capture-phase fold handler ---
check('fold click handler mirrors the rc.1 drag-selection guard before it rolls a disclosure',
  foldSource.includes('event.detail > 0') && foldSource.includes('selection.isCollapsed === false')
    && foldSource.includes('control.contains(selection.anchorNode)')
    && clientArtifact.includes('control.contains(selection.anchorNode)'), 'guard present')
check('the selection guard runs after the disclosure row is identified and before any streaming or motion exit',
  foldSource.indexOf('selection.anchorNode') > foldSource.indexOf('const control = foldControlAt(target)')
    && foldSource.indexOf('selection.anchorNode') < foldSource.indexOf('control.closest(DOM.STREAMING)'), 'guard order')

// --- 5. InputBar wrappers (.model / .attachments are display:contents above the slot anchors) ---
check('model seat constants anchor at the slot element, so the rc.1 .model wrapper above it does not break the button chain',
  antigravitySource.includes(`const AG_MODEL_SEAT = "[data-slot='conversation.input.model']"`)
    && antigravitySource.includes(`const AG_MODEL_BUTTON = AG_MODEL_SEAT + AG_MODEL_OWNER + " > div > button[aria-haspopup='menu']"`),
  'slot anchor')
check('no Antigravity rule reaches the model or attachments slot through a direct-child or sibling combinator',
  !/(^|[>+~])\s*\[data-slot='conversation\.input\.(model|attachments)'\]/m.test(antigravitySource), 'no wrapper-sensitive combinator')
check('attachment rules stay scoped to the attachments slot and its internal rail',
  antigravitySource.includes(`[data-composer-card] [data-slot='conversation.input.attachments'] > [class*='_rail']`)
    && antigravitySource.includes(`[data-composer-card] [data-slot='conversation.input.attachments'] [class*='_item']:has([class*='_imageItem'])`),
  'attachments slot scope')
check('composer row rules still key on the card child row that rc.1 keeps as a direct child',
  antigravitySource.includes(`[data-composer-card] > [class*='_row']:not(:has([class*='_trailingActive']))`), 'row rule')

// --- 6. pointer focus suppression is keyed on the focused control by rc.1 ---
check('settings focus ring uses the theme token so rc.1 pointer-focus suppression reaches it',
  settingsSource.includes('outline: 2px solid var(--dsw-focus-ring-color') && !/outline[^;]*!important/.test(settingsSource), 'focus token')
check('plugin styles leave pointer focus suppression to the host instead of keying on the modality attribute',
  !stylesSource.includes('data-input-modality') && !settingsSource.includes('data-input-modality')
    && !stylesSource.includes('data-dsh-pointer-focus') && !settingsSource.includes('data-dsh-pointer-focus'), 'host-owned')

console.log(failures === 0 ? 'rc.1 contract checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
