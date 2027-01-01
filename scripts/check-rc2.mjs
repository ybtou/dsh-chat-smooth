/**
 * DSH 0.4.0-rc.2 and 0.4.1-alpha.1 contract checks.
 * Baselines: deepseek-ai/deepseek-harness dsh-v0.4.0-rc.2 (29eacede0b60)
 * and dsh-v0.4.1-alpha.1 (c66d0951286d). Self-contained, offline.
 *
 * rc.2 and 0.4.1-alpha.1 keep every selector this plugin reads. rc.2 narrows the
 * frame clearance variable and moves Windows caption styling into module
 * classes; 0.4.1-alpha.1 adds admitting inbox rows, a blank-header pointer
 * target on DisclosureRow, and uses native :has() throughout its markdown sheet.
 * These checks pin the plugin's answers and the optimizations kept or removed.
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const clientArtifact = await readFile(resolve(root, 'client.js'), 'utf8')
const vendorArtifact = await readFile(resolve(root, 'vendor', 'bundle.js'), 'utf8')
const src = (name) => readFile(resolve(root, 'src', name), 'utf8')
const stylesSource = await src('05-styles.js')
const domSource = await src('40-dom.js')
const foldSource = await src('84-fold.js')
const mdThemeSource = await src('85-md-theme.js')
const memberEnterSource = await src('88-member-enter.js')
const settingsSource = await src('91-settings.js')
const antigravitySource = await src('99-antigravity-composer.js')
const scopeSource = await src('00-scope.js')
const installSource = await src('90-install.js')
const chatWaitCss = await readFile(resolve(root, 'vendor', 'src', 'features', 'chat-wait', 'chat-wait.css'), 'utf8')
const vendorDomSource = await readFile(resolve(root, 'vendor', 'src', 'contracts', 'dom.ts'), 'utf8')
const vendorChatDomSource = await readFile(resolve(root, 'vendor', 'src', 'engine', 'chat-dom.ts'), 'utf8')

let failures = 0
const check = (label, ok, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail === '' ? '' : ' :: ' + detail))
  if (!ok) failures += 1
}

// --- engines.dsh range covers rc.2 and 0.4.1-alpha.1 ---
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
check('engines.dsh admits 0.4.0-rc.2 and 0.4.1-alpha.1 while still excluding 0.2.3 and 0.5.0',
  admits('0.4.0-rc.2') && admits('0.4.1-alpha.1') && !admits('0.2.3') && !admits('0.5.0'), range)

// --- rc.2 scope moves do not leave stale selectors or variables in the plugin ---
const allSources = [stylesSource, domSource, foldSource, mdThemeSource, memberEnterSource, settingsSource, antigravitySource, scopeSource, installSource].join('\n')
for (const token of ['dsh-frame-leading-clearance', 'data-windows-titlebar', 'data-windows-sidebar-collapsed', 'data-sidebar-right-split', 'data-windows-menu-start']) {
  check('rc.2 moved host hook is not read by the plugin: ' + token, !allSources.includes(token) && !clientArtifact.includes(token))
}

// --- flow anchors read by the plugin stay present through rc.2 and 0.4.1-alpha.1 ---
const emptyExclusion = '[data-chat-flow] [data-chat-flow-key]:not([hidden]):not([data-chat-empty])'
check('longChatRender still excludes rc.1/rc.2/0.4.1 empty turn-process placeholders',
  stylesSource.includes(emptyExclusion) && clientArtifact.includes(emptyExclusion))
check('longChatRender remains the pure-CSS off-screen rule after the 0.4.1-alpha.1 review',
  stylesSource.includes('content-visibility: auto') && stylesSource.includes('contain-intrinsic-block-size: auto 120px')
    && !clientArtifact.includes('createLongChatRender'), 'content-visibility kept')
check('streaming compaction still gets layout containment without taking over host rendering',
  stylesSource.includes('[data-streaming] [data-markdown-variant="compact"]') && stylesSource.includes('contain: layout'), 'contain: layout kept')

// --- 0.4.1-alpha.1 inbox admitting rows keep the local echo contract ---
check('send flight still keys on the local submission echo and the settled user row',
  domSource.includes("SUBMISSION_ECHO: '[data-submission-echo]'") && domSource.includes("USER_ROW: '[data-chat-flow-kind=\"user\"]'"))
check('the admitting marker is known to the vendored row selector without becoming a local echo',
  vendorDomSource.includes("INBOX_ADMITTING_SELECTOR = '[data-inbox-admitting]'")
    && vendorChatDomSource.includes('CHAT_INBOX_ADMITTING_SELECTOR')
    && vendorChatDomSource.includes('${CHAT_INBOX_ADMITTING_SELECTOR}, ${SUBMISSION_ECHO_SELECTOR}')
    && domSource.includes("SUBMISSION_ECHO: '[data-submission-echo]'"), 'admitting row selector')
check('fold and member-enter still yield rows the host animates under data-chat-motion',
  foldSource.includes('[data-chat-motion="collapse"], [data-chat-motion="reveal"]')
    && memberEnterSource.includes("MEMBER_HOST_MOTION = '[data-chat-motion]'"), 'host motion respected')
check('DisclosureRow clicking still starts at data-disclosure-row with aria-expanded or data-expandable',
  foldSource.includes('target.closest(DOM.DISCLOSURE_ROW)') && foldSource.includes('aria-expanded')
    && foldSource.includes('DOM.DISCLOSURE_EXPANDABLE'), 'disclosure detection')
check('the rc.1 drag-selection guard remains ahead of the fold decision',
  foldSource.indexOf('selection.anchorNode') > foldSource.indexOf('const control = foldControlAt(target)')
    && foldSource.indexOf('selection.anchorNode') < foldSource.indexOf('control.closest(DOM.STREAMING)'), 'guard order')

// --- 0.4.1-alpha.1 keeps the Antigravity anchors the skin reads ---
check('Antigravity model seat and model menu anchors stay on the host model-selection plugin',
  antigravitySource.includes('const AG_MODEL_OWNER = "[data-plugin=\'@deepseek-ai/dsh-client-ui-model-selection\']"')
    && antigravitySource.includes('const AG_MODEL_MENU = \'[data-document-portal]\' + AG_MODEL_OWNER + \' > [data-model-menu]\''))
check('Antigravity composer bar still requires the card plus dock siblings under the active main conversation',
  antigravitySource.includes(":not([data-conversation-variant='embedded'] *) > :has(> [data-composer-card] + [data-composer-dock])")
    && antigravitySource.includes('data-conversation-variant=\'main\''), 'composer bar anchor')

// --- 0.4.1-alpha.1 review: removed negative helpers and the optimizations kept ---
check('code and table Markdown themes are parked behind off switches; native rules remain and no JS marker comes back',
  mdThemeSource.includes('const MARKDOWN_CODE_THEME_ENABLED = false')
    && mdThemeSource.includes('const MARKDOWN_TABLE_THEME_ENABLED = false')
    && mdThemeSource.includes('table:has(thead)') && !mdThemeSource.includes('data-dsh-motion-has-thead')
    && !mdThemeSource.includes('markMarkdownTables') && !mdThemeSource.includes('subscribeMutations')
    && clientArtifact.includes('MARKDOWN_CODE_THEME_ENABLED = false')
    && clientArtifact.includes('MARKDOWN_TABLE_THEME_ENABLED = false')
    && clientArtifact.includes('table:has(thead)') && !clientArtifact.includes('markMarkdownTables'), 'native rules parked')
check('the no-benefit composer containment is removed from styles and artifact',
  !stylesSource.includes('contain: style') && !clientArtifact.includes('contain: style'), 'no style containment')
check('rippleBackground, its installer and its vendored code are fully removed',
  !clientArtifact.includes('rippleBackground') && !clientArtifact.includes('installRipple')
    && !clientArtifact.includes('data-dsh-motion-ripple') && !vendorArtifact.includes('installRipple')
    && !settingsSource.includes('rippleBackground') && !scopeSource.includes('rippleBackground')
    && !installSource.includes('installRipple'), 'removed')
const renderPerfSource = await readFile(resolve(root, 'lib', 'render-perf.js'), 'utf8')
check('the formula cache wrapper still targets the ui-primitives client bundle and keeps its renderer anchor',
  renderPerfSource.includes('@deepseek-ai/dsh-client-ui-primitives') && renderPerfSource.includes('wrapClientModules')
    && renderPerfSource.includes('renderToString') && renderPerfSource.includes('__dshMotionMathCache'), 'host-side cache kept')

// --- upstream a9743d02: 0.4.1-alpha.1 corner-shape, fold hidden body and inline-code padding ---
check('chat-wait dots opt out of the 0.4.1-alpha.1 global corner-shape into true circles',
  /border-radius: 50%;\r?\n\s*corner-shape: round;/.test(chatWaitCss), 'chat-wait dot round')
check('the plugin settings switch and knob stay round under the host corner-shape rule',
  /border-radius: 999px;\r?\n\s*corner-shape: round;/.test(settingsSource)
    && /border-radius: 50%;\r?\n\s*corner-shape: round;/.test(settingsSource), 'settings round controls')
check('Antigravity primary send/stop controls stay circular under the host corner-shape rule',
  /border-radius: 999px;\r?\n\s*corner-shape: round;\r?\n\s*background: var\(--ag-send-bg\);/.test(antigravitySource), 'send/stop round')
check('fold closing accepts a still-connected disclosure body marked hidden',
  foldSource.includes("!body.isConnected || body.hasAttribute('hidden')"), 'fold collapsed predicate')
check('inline code keeps the upstream 1px 4px padding under 0.4.1-alpha.1 markdown',
  mdThemeSource.includes('padding: 1px 4px;') && mdThemeSource.includes('code:not(pre code)'), 'inline code padding')

console.log(failures === 0 ? 'rc.2 / 0.4.1-alpha.1 contract checks passed' : failures + ' check(s) failed')
process.exit(failures === 0 ? 0 : 1)
