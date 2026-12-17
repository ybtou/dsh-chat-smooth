/**
 * Global Claude typeface preset, ported from nwflower/dsh-claude-style.
 *
 * The UI uses the Claude sans stack, conversation prose uses the serif stack,
 * and code uses the mono stack. The OFL look-alikes ship under fonts/; the
 * optional Anthropic faces are never bundled and are declared only when the
 * host reports a copy in the reader's own drop point.
 */

const CLAUDE_FONT_STYLE_ID = 'dsh-chat-smooth-claude-fonts'
const CLAUDE_FONT_OPTIONAL_STYLE_ID = 'dsh-chat-smooth-claude-fonts-optional'
const CLAUDE_FONT_ATTR = 'data-dsh-motion-claude-font'
const CLAUDE_FONT_API = 'api/dsh-chat-smooth/'

const CLAUDE_FONT_STACK_UI = "'Anthropic Sans Web Text','Anthropic Sans','Claude Style Inter','Claude Style Symbols','Noto Sans SC','Source Han Sans SC',-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Hiragino Sans GB','Microsoft YaHei','Helvetica Neue',Helvetica,Arial,sans-serif"
const CLAUDE_FONT_STACK_PROSE = "'Anthropic Serif Web Text','Anthropic Serif','Claude Style Noto Serif','Claude Style Symbols','Noto Sans SC','Source Han Sans SC','PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif"
const CLAUDE_FONT_STACK_CODE = "'Anthropic Mono Web','Anthropic Mono Variable','Anthropic Mono','JetBrains Mono','Noto Sans SC','Source Han Sans SC','PingFang SC','Hiragino Sans GB','Microsoft YaHei',ui-monospace,'SF Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,monospace"

const CLAUDE_OPTIONAL_FACES = [
  { family: 'Anthropic Sans Web Text', file: 'AnthropicSansWebText.ttf' },
  { family: 'Anthropic Serif Web Text', file: 'AnthropicSerifWebText.ttf' },
  { family: 'Anthropic Mono Web', file: 'AnthropicMonoWeb.ttf' },
]

function claudeFontApiUrl(subpath) {
  try { return new URL(CLAUDE_FONT_API + subpath, document.baseURI).toString() } catch { return '/api/dsh-chat-smooth/' + subpath }
}

function claudeFontUrl(file) { return claudeFontApiUrl('fonts/' + file) }

function claudeFontFace(family, file, weight, style, unicodeRange) {
  return `@font-face { font-family: '${family}'; src: url('${claudeFontUrl(file)}') format('woff2'); font-weight: ${weight}; font-style: ${style}; font-display: swap;${unicodeRange ? ' unicode-range: ' + unicodeRange + ';' : ''} }`
}

const CLAUDE_FONT_FACES = [
  claudeFontFace('JetBrains Mono', 'JetBrainsMonoVariable.woff2', '100 800', 'normal'),
  claudeFontFace('JetBrains Mono', 'JetBrainsMonoItalicVariable.woff2', '100 800', 'italic'),
  claudeFontFace('Claude Style Inter', 'InterVariable.woff2', '100 900', 'normal', 'U+000D, U+0020-007E, U+00A0-017F, U+0192, U+01CD-01D4, U+01E2-01EB, U+01F4-01FF, U+0218-021B, U+0227, U+022F-0237, U+0245, U+0259, U+028C, U+02B0-02BC, U+02C6-02C7, U+02CD, U+02D8-02DD, U+02E1-02E3, U+0300-0304, U+0306-0313, U+0323-0328, U+0331, U+03A9, U+03C0, U+1D37-1D39, U+1D43-1D5B, U+1D9C-1DA0, U+1DBB, U+1E02-1EF3, U+2002-200B, U+2012-2015, U+2018-2022, U+2026, U+2030-2034, U+2039-203D, U+2044, U+2070-208E, U+20AC, U+2122, U+2153-215F, U+2190-2193, U+2196-2199, U+2202, U+2206, U+220F, U+2211-2212, U+221A, U+221E, U+222B, U+2248, U+2260, U+2264-2265, U+2329-232A, U+25CA, U+25E6, U+2E18, U+2E3A-2E3B, U+FB01-FB02'),
  claudeFontFace('Claude Style Inter', 'InterCyrillicVariable.woff2', '100 900', 'normal', 'U+0301, U+0400-0479, U+0480-049D, U+04A0-04FF, U+052F, U+20B4, U+2116, U+2DFF, U+A69F'),
  claudeFontFace('Claude Style Noto Serif', 'NotoSerifVariable.woff2', '100 900', 'normal', 'U+0020-007E, U+00A0-00B4, U+00B6-017F, U+01CD-01D4, U+01E2-01EB, U+01F4-01FF, U+0218-021B, U+0227, U+022F-0237, U+0245, U+0259, U+028C, U+02B0-02BC, U+02C6-02C7, U+02CD, U+02D8-02DD, U+02E1-02E3, U+0300-0304, U+0306-0313, U+0323-0328, U+0331, U+1D37-1D39, U+1D43-1D5B, U+1D9C-1DA0, U+1DBB, U+1E02-1EF3, U+2002-200B, U+2012-2015, U+2018-2022, U+2026, U+2030-2034, U+2039-203D, U+2044, U+2070-208E, U+20AC, U+2122, U+2153-215F, U+2212, U+2329-232A, U+25E6, U+2E18, U+2E3A-2E3B, U+E101-E116, U+FB00-FB04'),
  claudeFontFace('Claude Style Noto Serif', 'NotoSerifCyrillicVariable.woff2', '100 900', 'normal', 'U+0301, U+0400-052F, U+1C80-1C88, U+20B4, U+2116, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F'),
  claudeFontFace('Claude Style Symbols', 'JetBrainsMonoVariable.woff2', '100 800', 'normal', 'U+00A7, U+2190-21FF, U+2200-22FF'),
]

const CLAUDE_FONT_CSS = `${CLAUDE_FONT_FACES.join('\n')}` + `
body[data-dsh-motion-smooth][data-dsh-motion-claude-font] {
  --dsw-font-family: ${CLAUDE_FONT_STACK_UI};
  --dsh-claude-font-serif: ${CLAUDE_FONT_STACK_PROSE};
  --dsh-claude-font-prose: ${CLAUDE_FONT_STACK_PROSE};
  --ds-font-family-code: ${CLAUDE_FONT_STACK_CODE};
  --dsh-claude-font-code: var(--ds-font-family-code);
  --dsh-claude-font-brand: 'Anthropic Serif Web Text','Anthropic Serif', var(--dsh-claude-font-serif);
  font-family: var(--dsw-font-family);
}
body[data-dsh-motion-smooth][data-dsh-motion-claude-font] :is(h1, h2, h3, h4) {
  font-family: var(--dsh-claude-font-serif);
}
body[data-dsh-motion-smooth][data-dsh-motion-claude-font] :is([class^="_markdown_"], [class*=" _markdown_"], [class$="_markdown"], [class*="_markdown "]):not([class*="_icon"]):not(svg) {
  font-family: var(--dsh-claude-font-prose);
}
body[data-dsh-motion-smooth][data-dsh-motion-claude-font] :is([class^="_markdown_"], [class*=" _markdown_"], [class$="_markdown"], [class*="_markdown "]):not([class*="_icon"]):not(svg) :is(h1, h2, h3, h4, h5, h6, th, td, blockquote) {
  font-family: var(--dsh-claude-font-prose);
}
`

function claudeOptionalFontRules(faces) {
  return CLAUDE_OPTIONAL_FACES
    .filter((face) => faces.includes(face.file))
    .map((face) => `@font-face { font-family: '${face.family}'; src: url('${claudeFontUrl(face.file)}') format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }`)
    .join('\n')
}

function createClaudeFonts() {
  if (typeof document === 'undefined' || !document.head || !document.body) return () => {}
  const body = document.body
  body.setAttribute(CLAUDE_FONT_ATTR, '')
  let style = document.getElementById(CLAUDE_FONT_STYLE_ID)
  if (style === null) {
    style = document.createElement('style')
    style.id = CLAUDE_FONT_STYLE_ID
    document.head.appendChild(style)
  }
  style.textContent = CLAUDE_FONT_CSS
  let optional = null
  let disposed = false
  const loadOptional = async () => {
    if (typeof fetch !== 'function') return
    try {
      const response = await fetch(claudeFontApiUrl('webfonts'), { cache: 'no-store', credentials: 'same-origin' })
      const data = await response.json()
      if (disposed || !data || data.ok !== true || !Array.isArray(data.faces)) return
      const rules = claudeOptionalFontRules(data.faces)
      if (rules === '') return
      optional = document.getElementById(CLAUDE_FONT_OPTIONAL_STYLE_ID)
      if (optional === null) {
        optional = document.createElement('style')
        optional.id = CLAUDE_FONT_OPTIONAL_STYLE_ID
        document.head.appendChild(optional)
      }
      optional.textContent = rules
    } catch { /* host without font routes: shipped look-alikes remain */ }
  }
  void loadOptional()
  return () => {
    disposed = true
    const base = document.getElementById(CLAUDE_FONT_STYLE_ID)
    if (base !== null) base.remove()
    if (optional !== null) optional.remove()
    const extra = document.getElementById(CLAUDE_FONT_OPTIONAL_STYLE_ID)
    if (extra !== null) extra.remove()
    body.removeAttribute(CLAUDE_FONT_ATTR)
  }
}
