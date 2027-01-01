/**
 * The draft's snapshot, taken before React clears the submitted text.
 *
 * Every box here is in the page's own pixels — the space the stand-in's styles
 * and animations are read in — while the computed styles already are. The clone
 * carries the card's own classes, so the card's rules match on it; its identity
 * and focus hooks are removed, because a duplicate id breaks global lookups.
 */
/** Drop an over-deep chain whole: truncating outer links changes descendant-selector matches. */
const CHAT_MAX_ANCESTOR_LINKS = 8

/** Copy inherited typography lost with the ancestor chain; directly matched clone rules still win. */
const CHAT_INHERITED_PROPERTIES = [
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-feature-settings',
  'font-variation-settings', 'font-kerning', 'line-height', 'letter-spacing', 'word-spacing', 'text-rendering',
  '-webkit-font-smoothing', 'direction',
]

/** Remove composer identity and focus hooks, but keep the style hooks host rules match. */
const CHAT_IDENTITY_ATTRIBUTES = ['id', 'contenteditable', 'data-lexical-editor', 'tabindex', 'autofocus', 'aria-live']

/** Read a length; anything unreadable counts as 0 — a flight displaced a little is lighter than none. */
function chatSendPixel(value) {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

/** Flatten a translucent bubble fill over the canvas so it does not composite twice during landing. */
function chatSendOpaque(color, behind) {
  const front = colorParts(color)
  if (front === null) return color
  const alpha = front[3] ?? 1
  if (alpha >= 1) return color
  const back = colorParts(behind)
  if (back === null) return color
  const backAlpha = back[3] ?? 1
  const total = alpha + backAlpha * (1 - alpha)
  const mix = (index) => {
    if (total === 0) return 0
    const over = front[index] ?? 0
    const under = back[index] ?? 0
    return Math.round((over * alpha + under * backAlpha * (1 - alpha)) / total)
  }
  if (total >= 1) return 'rgb(' + mix(0) + ', ' + mix(1) + ', ' + mix(2) + ')'
  return 'rgba(' + mix(0) + ', ' + mix(1) + ', ' + mix(2) + ', ' + Math.round(total * 1000) / 1000 + ')'
}

/** Index path from an ancestor element down to a descendant, or null when unrelated. */
function pathWithin(ancestor, descendant) {
  const path = []
  let walk = descendant
  while (walk !== null && walk !== ancestor) {
    const parent = walk.parentElement
    if (parent === null) return null
    path.unshift(Array.from(parent.children).indexOf(walk))
    walk = parent
  }
  return walk === ancestor ? path : null
}

/** Find the painted surface: a card's rules may paint its scroll box instead of the card. */
function chatSendSurface(card, cardStyle) {
  if (colorAlpha(cardStyle.backgroundColor) > 0) return { element: card, path: [] }
  const queue = Array.from(card.children)
  while (queue.length > 0) {
    const node = queue.shift()
    if (node === undefined) break
    if (!(node instanceof HTMLElement)) continue
    if (colorAlpha(getComputedStyle(node).backgroundColor) > 0) {
      const path = pathWithin(card, node)
      if (path !== null) return { element: node, path }
    }
    for (const child of node.children) queue.push(child)
  }
  return { element: card, path: [] }
}

/** Turn the border into a halo ring so hairline and shadow shrink together. */
function chatSendSurfaceShadow(style) {
  const parts = []
  const shadow = style.boxShadow
  if (shadow !== '' && shadow !== 'none') parts.push(shadow)
  if (chatSendPixel(style.borderTopWidth) > 0 && colorAlpha(style.borderTopColor) > 0) {
    parts.push('0 0 0 ' + style.borderTopWidth + ' ' + style.borderTopColor)
  }
  return parts.join(', ')
}

/** The element a child-index path from the card names, inside the clone. */
function chatSendElementAt(root, path) {
  let element = root
  for (const index of path) element = element?.children[index]
  return element instanceof HTMLElement ? element : null
}

/** Host and plugin `!important` rules still match retained hooks; inline `!important` keeps measured geometry. */
function chatSendPin(element, declarations) {
  for (const [name, value] of declarations) element.style.setProperty(name, value, 'important')
}

/** The element that paints a bubble and carries its text inset; 0.4.1-alpha.2 moves a fitted bubble's fill and padding into an inner line block. */
function chatSendBubblePaint(bubble) {
  const style = getComputedStyle(bubble)
  if (colorAlpha(style.backgroundColor) > 0) return bubble
  const child = bubble.firstElementChild
  if (child instanceof HTMLElement && colorAlpha(getComputedStyle(child).backgroundColor) > 0) return child
  return bubble
}

/** The horizontal paint offset a fitted line block applies inside its clipping bubble. */
function chatSendPaintX(element) {
  const transform = getComputedStyle(element).transform
  if (transform === '' || transform === 'none') return 0
  const matrix = /^matrix\(([^)]+)\)$/.exec(transform)
  if (matrix !== null) {
    const parts = matrix[1].split(',').map(Number)
    return Number.isFinite(parts[4]) ? parts[4] : 0
  }
  const matrix3d = /^matrix3d\(([^)]+)\)$/.exec(transform)
  if (matrix3d !== null) {
    const parts = matrix3d[1].split(',').map(Number)
    return Number.isFinite(parts[12]) ? parts[12] : 0
  }
  return 0
}

/** Remove identity and focus hooks from a clone. */
function chatSendScrub(root) {
  const all = [root, ...root.querySelectorAll('*')]
  for (const element of all) {
    for (const name of CHAT_IDENTITY_ATTRIBUTES) element.removeAttribute(name)
  }
  // The vendored caret draws a layer inside the composer card; it is a second
  // copy of the focused surface, not part of the card the reader sees.
  for (const layer of root.querySelectorAll('[' + VENDOR_CARET_LAYER_ATTR + ']')) layer.remove()
}

/** Clone content with all typesetting properties, so line breaks and glyphs match the real bubble. */
function chatSendTextLayer(bubble, style) {
  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;left:0;top:0;margin:0;padding:0;border:0;box-sizing:content-box;will-change:transform,opacity'
  for (const name of CHAT_TEXT_PROPERTIES) layer.style.setProperty(name, style.getPropertyValue(name))
  for (const node of bubble.childNodes) {
    const copy = node.cloneNode(true)
    if (copy instanceof Element) chatSendScrub(copy)
    layer.appendChild(copy)
  }
  return layer
}

/** What a text layer copies off the bubble: miss one and the breaks or the glyphs disagree. */
const CHAT_TEXT_PROPERTIES = [
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-feature-settings',
  'font-variation-settings', 'font-kerning', 'letter-spacing', 'word-spacing', 'text-rendering',
  '-webkit-font-smoothing', 'direction', 'text-align', 'text-transform', 'text-indent', 'tab-size',
  'white-space', 'word-break', 'overflow-wrap', 'line-break', 'hyphens',
]

/**
 * Take the snapshot.
 * @returns the snapshot, or null when the card has no box or the draft is not
 *     laid out inside it. Not capturing stays safe: no snapshot means no flight.
 */
function snapshotComposer(input, card) {
  const box = inPageBox(card.getBoundingClientRect())
  if (box.width === 0 || box.height === 0) return null
  const scroll = input.closest(DOM.COMPOSER_SCROLL)
  // 0.4.1-alpha.2 wraps the scrollport in .draft, so resolve it by an index path rather than a direct-child check.
  const scrollPath = scroll === null ? null : pathWithin(card, scroll)
  if (scroll === null || scrollPath === null) return null
  const cardStyle = getComputedStyle(card)
  const inputStyle = getComputedStyle(input)

  const clone = card.cloneNode(true)
  chatSendScrub(clone)
  const draftScroll = chatSendElementAt(clone, scrollPath)
  if (draftScroll === null) return null
  for (const name of CHAT_INHERITED_PROPERTIES) clone.style.setProperty(name, cardStyle.getPropertyValue(name))
  // The measured geometry is pinned inline so a class the clone lost cannot
  // reshape it before the first frame paints.
  chatSendPin(clone, [
    ['width', box.width + 'px'],
    ['height', box.height + 'px'],
    ['box-sizing', 'border-box'],
  ])

  // The imitation ancestor chain: an ancestor's own class carries descendant
  // rules the clone's content depends on. `display: contents` gives the link no
  // box and no containing block, so the chain cannot reshape the layout.
  const ancestors = []
  for (let walk = card.parentElement; walk !== null && ancestors.length < CHAT_MAX_ANCESTOR_LINKS; walk = walk.parentElement) {
    if (walk === document.body || walk === document.documentElement) break
    ancestors.unshift({ tag: 'div', className: walk.className })
  }

  const surface = chatSendSurface(card, cardStyle)
  const surfaceClone = chatSendElementAt(clone, surface.path)
  // The common case paints the card itself: reuse its box instead of measuring the same element twice.
  const surfaceBox = surface.element === card ? box : inPageBox(surface.element.getBoundingClientRect())
  // 0.4.1-alpha.2's hero draft height hangs off `.hero .input`; keep the cloned scrollport at its measured height.
  const scrollBox = surface.element === scroll ? surfaceBox : inPageBox(scroll.getBoundingClientRect())
  chatSendPin(draftScroll, [
    ['height', scrollBox.height + 'px'],
    ['min-height', '0px'],
    ['max-height', 'none'],
  ])
  const context = []
  for (const name of CHAT_INHERITED_PROPERTIES) context.push([name, cardStyle.getPropertyValue(name)])

  const inputBox = inPageBox(input.getBoundingClientRect())

  return {
    box,
    clone,
    ancestors,
    surface: {
      left: surfaceBox.left - box.left,
      top: surfaceBox.top - box.top,
      width: surfaceBox.width,
      height: surfaceBox.height,
      radius: chatSendPixel(cardStyle.borderTopLeftRadius),
    },
    shadow: chatSendSurfaceShadow(getComputedStyle(surfaceClone ?? card)),
    context,
    radius: chatSendPixel(cardStyle.borderTopLeftRadius),
    // The draft's content area, which is where the words sit inside the card:
    // the two insets from the card's edge, and the line the words are set on.
    text: {
      left: inputBox.left - box.left,
      top: inputBox.top - box.top,
      right: Math.max(0, box.width - (inputBox.left - box.left) - inputBox.width),
      lineHeight: chatSendPixel(inputStyle.lineHeight),
    },
    draft: clone,
    draftScroll,
    draftScrollTop: scroll.scrollTop,
    chrome: [],
    inputStyle,
    cardStyle,
  }
}
