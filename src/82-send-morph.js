/**
 * The stand-in: the draught's shape becoming the bubble's shape on one
 * compositor timeline.
 *
 * The shell carries the visible extent and clips; the scaler applies the
 * reciprocal so the content stays visually unchanged while the shell shrinks.
 * Both share the displacement's timeline and therefore stall together.
 */
/**
 * @param snapshot - the card as it was at the press.
 * @param bubble - the row's bubble, which is what the stand-in lands as.
 * @param end - the bubble's box in page pixels.
 * @param capped - a message the fold holds flies as the folded message it will stand as.
 * @returns the handles the flight drives, or null when there is nowhere to land.
 */
function startMorph(snapshot, bubble, end, capped) {
  if (end.width === 0 || end.height === 0) return null
  const start = snapshot.box
  const style = getComputedStyle(bubble)
  const paint = chatSendBubblePaint(bubble)
  const paintStyle = getComputedStyle(paint)
  const W0 = start.width
  const H0 = start.height
  // A self-sizing bubble flies to its settled border-box width so a growing row
  // does not break CJK words one character early; a folded bubble keeps its cap.
  const settledWidth = capped ? end.width : maxContentWidthOf(bubble, paint)
  const W1 = settledWidth > 0 ? settledWidth : end.width
  // Reread the growing row so the stand-in covers its full final height.
  const H1 = Math.max(end.height, inPagePixels(bubble.getBoundingClientRect().height))
  const R0 = snapshot.radius
  const R1 = chatSendPixel(style.borderTopLeftRadius)
  const paintX = paint === bubble ? 0 : chatSendPaintX(paint)
  const to = {
    left: bubble.clientLeft + chatSendPixel(paintStyle.paddingLeft) + paintX,
    top: bubble.clientTop + chatSendPixel(paintStyle.paddingTop),
    right: chatSendPixel(style.borderRightWidth) + chatSendPixel(paintStyle.paddingRight),
    lineHeight: chatSendPixel(style.lineHeight),
  }
  // A message the fold holds carries its own words from the first frame, at the
  // place the row will hold them: the composer's draft belongs to the flight
  // that takes off as the card.
  const from = capped ? to : snapshot.text
  const boxWidth = Math.max(W0, W1)
  const boxHeight = Math.max(H0, H1)
  const dx = end.left - start.left
  const dy = end.top - start.top
  const samples = chatSendSamples(from, to, W0, H0, W1, H1, R0, R1, dx)

  const wrapper = markQuiet(document.createElement('div'))
  wrapper.setAttribute(GHOST_ATTR, '')
  wrapper.setAttribute('aria-hidden', 'true')
  wrapper.inert = true
  wrapper.style.cssText = 'position:fixed;margin:0;width:0;height:0;pointer-events:none'
  wrapper.style.left = start.left + 'px'
  wrapper.style.top = start.top + 'px'
  const mover = document.createElement('div')
  mover.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;will-change:transform'
  // Place the halo on the actual painted surface, which may sit inside the card frame.
  const surface = snapshot.surface
  const halo = document.createElement('div')
  halo.style.cssText = 'position:absolute;transform-origin:0 0;background:transparent;will-change:transform,opacity'
  halo.style.left = surface.left + 'px'
  halo.style.top = surface.top + 'px'
  halo.style.width = surface.width + 'px'
  halo.style.height = surface.height + 'px'
  halo.style.borderRadius = surface.radius + 'px'
  halo.style.boxShadow = snapshot.shadow
  const shell = document.createElement('div')
  shell.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;transform-origin:0 0;will-change:transform'
  shell.style.width = boxWidth + 'px'
  shell.style.height = boxHeight + 'px'
  // Keep an opaque destination fill on the visible shell from the first frame: a
  // translucent fill would composite twice during landing.
  shell.style.backgroundColor = chatSendOpaque(paintStyle.backgroundColor, getComputedStyle(document.body).backgroundColor)
  // The shape carries the destination's own edge as well: a bubble the fold
  // holds softens its bottom with a mask, and the stand-in is that bubble until
  // it lands. A bubble nothing holds computes to `none`, which writes nothing.
  shell.style.setProperty('mask-image', style.maskImage)
  shell.style.setProperty('-webkit-mask-image', style.maskImage)
  for (const [name, value] of snapshot.context) shell.style.setProperty(name, value)
  const scaler = document.createElement('div')
  scaler.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform'
  scaler.style.width = boxWidth + 'px'
  scaler.style.height = boxHeight + 'px'
  // The corner is written once explicitly: the frame or two while the animation
  // is still pending paint at offset 0, and without this a slow machine shows a
  // square box first.
  shell.style.borderRadius = chatSendCornerRadius(R0, W0 / boxWidth, H0 / boxHeight)
  shell.appendChild(scaler)
  // Recreate ancestor selector matching with `display: contents` links around the
  // clone only. These links create no boxes and no containing blocks.
  let cloneHost = scaler
  for (const mark of snapshot.ancestors) {
    const link = document.createElement(mark.tag)
    // Ancestor-class rules may be !important; a boxed link would become the
    // clone's containing block.
    link.style.setProperty('display', 'contents', 'important')
    link.setAttribute('aria-hidden', 'true')
    // `display: contents` takes away the link's own box but not its
    // pseudo-elements: an ancestor's `::before` would paint across the stand-in,
    // so the link carries the mark the stylesheet hangs their removal on.
    link.setAttribute(SEND_LINK_ATTR, '')
    if (mark.className !== '') link.className = mark.className
    cloneHost.appendChild(link)
    cloneHost = link
  }
  cloneHost.appendChild(snapshot.clone)

  // The words: laid out at every width along the way first, then grouped into
  // steps by equal breaks and one line-height notch. The first step is the draft
  // inside the cloned card itself; every other is a layer of its own.
  const bottomPadding = chatSendPixel(paintStyle.paddingBottom) + chatSendPixel(style.borderBottomWidth)
  const windows = chatSendTextWindows(bubble, paint, paintStyle, samples, to.lineHeight, bottomPadding, H0, H1, capped)
  const draftWindow = windows[0]
  const layers = windows.slice(1).map((window) => {
    const layer = chatSendTextLayer(paint, paintStyle)
    layer.style.width = window.width + 'px'
    layer.style.lineHeight = window.lineHeight + 'px'
    scaler.appendChild(layer)
    return { layer, window }
  })

  mover.appendChild(halo)
  mover.appendChild(shell)
  wrapper.appendChild(mover)
  // The stand-in always lands last in the document: document.querySelector takes
  // the first in document order, so anything looking for the card or the input —
  // both ahead of it — keeps finding the real ones.
  document.body.appendChild(wrapper)
  // The clone can only be scrolled to its old place once it is in the document.
  if (snapshot.draftScrollTop > 0) (snapshot.draftScroll ?? snapshot.draft).scrollTop = snapshot.draftScrollTop

  const timing = { duration: CHAT_FLIGHT_MS, easing: 'linear', fill: 'forwards' }
  const animations = []
  const run = (element, frames) => {
    const animation = element.animate(frames, timing)
    animations.push(animation)
    return animation
  }
  // Sample only the active window and pin both ends; keyframes outside it add
  // setup cost only.
  const between = (windowFrom, windowUntil, frame, stride) => {
    const step = stride === undefined ? 1 : stride
    const inside = samples.filter((sample) => sample.u >= windowFrom && sample.u <= windowUntil)
    const frames = []
    inside.forEach((sample, index) => {
      // Shape and content require identical samples to remain reciprocal;
      // decorative runs may stride.
      if (index % step !== 0) return
      frames.push({ ...frame(sample), offset: sample.u })
    })
    // The last sample always goes in: it is the settled value.
    const final = inside[inside.length - 1]
    if (final !== undefined && (frames[frames.length - 1]?.offset ?? -1) !== final.u) {
      frames.push({ ...frame(final), offset: final.u })
    }
    const first = frames[0]
    const last = frames[frames.length - 1]
    if (first !== undefined && (first.offset ?? 0) > 0) frames.unshift({ ...first, offset: 0 })
    if (last !== undefined && (last.offset ?? 1) < 1) frames.push({ ...last, offset: 1 })
    return frames
  }

  // Share duration and offsets with the shape so displacement and width stall together.
  const travel = run(mover, samples.map((sample) => ({
    offset: sample.u,
    transform: 'translate(' + dx * sample.m + 'px, ' + dy * chatSendRiseProgress(sample.u) + 'px)',
  })))
  // The shape: the shell scales to the stretch that can really be drawn right
  // now. `sample.visible` is the right-edge clamp, and `sample.m` is the same one
  // the displacement uses, so the right-edge equation holds.
  const shape = run(shell, between(0, CHAT_MORPH_END, (sample) => ({
    transform: 'scale(' + sample.visible / boxWidth + ', ' + sample.height / boxHeight + ')',
  })))
  // The content's inverse scale, the reciprocal of the shell's step by step. The
  // floor stops the division by zero when `visible` is clamped to 0.
  const inverse = run(scaler, between(0, CHAT_MORPH_END, (sample) => ({
    transform: 'scale(' + boxWidth / Math.max(sample.visible, CHAT_MIN_REVERSE_DIVISOR) + ', '
      + boxHeight / Math.max(sample.height, CHAT_MIN_REVERSE_DIVISOR) + ')',
  })))
  // The corner has to live on the shell: the visible right edge is the shell's
  // own clip, so a corner on the inner layer would round the left and leave the
  // right square. It does not composite, so it is its own run on the main thread,
  // apart from the geometry that keeps the shell's transform on the compositor.
  const corners = run(shell, between(0, CHAT_MORPH_END, (sample) => ({
    borderRadius: chatSendCornerRadius(sample.radius, sample.visible / boxWidth, sample.height / boxHeight),
  }), 2))

  /**
   * The progress right now, taken from the displacement animation's own
   * `currentTime`. Reading the animation's clock rather than the wall clock is
   * for the first frame or two: the animation is still pending then and paints
   * at offset 0 while the wall clock has already run a dozen milliseconds.
   */
  const progress = () => {
    const raw = travel.currentTime
    if (typeof raw !== 'number') return 0
    const u = raw / CHAT_FLIGHT_MS
    if (!(u > 0)) return 0
    return u > 1 ? 1 : u
  }

  let normalized = false
  /** The halo's run: the seal in `compact` cancels exactly this. */
  const sealed = []
  /**
   * Once the shape's stretch is over, normalize the shell: the layout size
   * becomes the visible size of that moment and both scales return to 1. Without
   * it the content would stay on the "grown, then scaled back" path and
   * rasterise at the grown size, leaving the words soft.
   */
  const compact = (u) => {
    if (normalized || u < CHAT_MORPH_END) return false
    const final = samples.find((sample) => sample.u >= CHAT_MORPH_END) ?? samples[samples.length - 1]
    if (final === undefined) return false
    normalized = true
    shape.cancel()
    inverse.cancel()
    corners.cancel()
    shell.style.width = final.visible + 'px'
    shell.style.height = final.height + 'px'
    shell.style.transform = 'none'
    shell.style.borderRadius = final.radius + 'px'
    scaler.style.transform = 'none'
    halo.style.opacity = '0'
    for (const animation of sealed) animation.cancel()
    return true
  }

  // The halo hangs outside the shell so the shell's `overflow: hidden` cannot
  // clip it; its scale accounts for the surface plus the shadow's spread.
  const shadow = chatSendShadowSpread(snapshot.shadow)
  sealed.push(run(halo, between(0, CHAT_MORPH_END, (sample) => ({
    transform: 'scale(' + sample.visible / (surface.left + surface.width + shadow) + ', '
      + sample.height / (surface.top + surface.height + shadow) + ')',
    opacity: String(Math.max(0, 1 - sample.m / CHAT_HALO_GONE_AT)),
  }), 2)))
  for (const piece of snapshot.chrome) {
    const x = piece.rect[0]
    const y = piece.rect[1]
    const width = piece.rect[2]
    const height = piece.rect[3]
    // It drives into the nearest corner: the right half follows the right side
    // and the lower half the bottom, and the scale takes that corner as its origin.
    const anchorRight = x + width / 2 > W0 / 2
    const anchorBottom = y + height / 2 > H0 / 2
    piece.element.style.transformOrigin = (anchorRight ? '100%' : '0%') + ' ' + (anchorBottom ? '100%' : '0%')
    run(piece.element, between(0, CHAT_MORPH_END, (sample) => {
      const gone = Math.min(1, sample.m / CHAT_CHROME_GONE_AT)
      const shiftX = anchorRight ? sample.visible - W0 : 0
      const shiftY = anchorBottom ? sample.height - H0 : 0
      return {
        transform: 'translate(' + shiftX + 'px, ' + shiftY + 'px) scale(' + (1 - (1 - CHAT_CHROME_MIN_SCALE) * gone) + ')',
        opacity: String(1 - gone),
      }
    }, 2))
  }

  // The first step of the words is the draft inside the composer: it stays in
  // place in the cloned card and follows the content area's origin.
  const draftUntil = draftWindow === undefined ? 1 : draftWindow.until
  run(snapshot.draft, between(0, draftUntil, (sample) => ({
    transform: 'translate(' + (sample.left - from.left) + 'px, '
      + (sample.top - from.top + (sample.lineHeight - from.lineHeight) / 2) + 'px)',
  })))
  run(snapshot.draft, chatSendStepOpacity(0, draftUntil))
  for (const { layer, window } of layers) {
    run(layer, between(window.from, window.until, (sample) => ({
      transform: 'translate(' + sample.left + 'px, ' + (sample.top + (sample.lineHeight - window.lineHeight) / 2) + 'px)',
    })))
    run(layer, chatSendStepOpacity(window.from, window.until))
  }
  return { wrapper, mover, shell, compact, progress, animations }
}
