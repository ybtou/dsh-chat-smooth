/**
 * The flight's shape: two springs sampled into one timeline, and the words laid
 * out at every width along the way.
 *
 * Displacement and shape must share one compositor curve and one timeline, so a
 * main-thread stall cannot move the right edge outside the column. The across
 * motion is critically damped; the under-damped rise supplies the give on
 * landing.
 */
/** The effect has one switch; duration comes from the token table. */
const CHAT_FLIGHT_MS = motionMs('--dsh-claude-duration-flight')

/** Crossfade the stand-in into the real bubble without leaving two visible copies. */
const CHAT_LANDING_MS = motionMs('--dsh-claude-duration-surface')

const CHAT_ACROSS_OMEGA = 16

/** The vertical spring's damping ratio, 1 being critical. A ratio near critical leaves a give too small to read as a landing. */
const CHAT_RISE_DAMPING = 0.75

/** The vertical spring's angular frequency, on the same clock as the whole flight. */
const CHAT_RISE_OMEGA = 7.5

/** Finish the shape early so the right edge returns inside the column before the rise lands. */
const CHAT_MORPH_END = 0.45

/** Keep the inverse scale finite when the visible width reaches zero. */
const CHAT_MIN_REVERSE_DIVISOR = 0.5

/** Only prevent division by zero; a larger floor under-compensates corner radii. */
const CHAT_MIN_CORNER_SCALE = 0.02

/** Sample count: the spring and the shape are continuous curves approached with a polyline. */
const CHAT_SHAPE_SAMPLES = 60

/** The toolbar is gone by this share of the shape; what is extra leaves first, and what is left is the bubble. */
const CHAT_CHROME_GONE_AT = 0.8
const CHAT_CHROME_MIN_SCALE = 0.55
/** The halo leaves a little after the toolbar: a bubble has no shadow. */
const CHAT_HALO_GONE_AT = 0.9
/** The draft clone lights until at latest this share, then the bubble's own setting takes over. */
const CHAT_DRAFT_HANDOFF_AT = 0.5
/** The granularity line heights are rounded to. */
const CHAT_LINE_HEIGHT_STEP = 0.5
/** Bound compositor textures by merging the shortest text-layout steps. */
const CHAT_MAX_TEXT_LAYERS = 14

/** Damped-spring response; the caller clamps u, and under-damped values may overshoot. */
function chatSendSpringProgress(u, damping, omega) {
  if (damping >= 1) return 1 - (1 + omega * u) * Math.exp(-omega * u)
  const damped = omega * Math.sqrt(1 - damping * damping)
  return 1 - Math.exp(-damping * omega * u) * (Math.cos(damped * u) + (damping * omega / damped) * Math.sin(damped * u))
}

/** Subtract the spring's residual with a late cubic so stand-in and bubble meet exactly at landing. */
function chatSendRiseProgress(u) {
  const residual = chatSendSpringProgress(1, CHAT_RISE_DAMPING, CHAT_RISE_OMEGA) - 1
  return chatSendSpringProgress(u, CHAT_RISE_DAMPING, CHAT_RISE_OMEGA) - residual * u * u * u
}

/** Normalize the compressed spring by its endpoint so the shape reaches the target without a jump. */
function chatSendMorphProgress(u) {
  if (u >= CHAT_MORPH_END) return 1
  return chatSendSpringProgress(u / CHAT_MORPH_END, 1, CHAT_ACROSS_OMEGA) / chatSendSpringProgress(1, 1, CHAT_ACROSS_OMEGA)
}

/** Divide each axis by its scale so non-uniform shell scaling does not flatten corners. */
function chatSendCornerRadius(radius, sx, sy) {
  return (radius / Math.max(sx, CHAT_MIN_CORNER_SCALE)) + 'px / ' + (radius / Math.max(sy, CHAT_MIN_CORNER_SCALE)) + 'px'
}

/** Ignore numbers inside colour functions; unreadable shadows contribute zero rather than extend past the column. */
function chatSendShadowSpread(shadow) {
  if (shadow === '' || shadow === 'none') return 0
  let spread = 0
  for (const part of shadow.split(/,(?![^()]*\))/)) {
    const clean = part.replace(/[a-z-]+\([^)]*\)/gi, ' ')
    const found = clean.match(/-?\d*\.?\d+px/g)
    if (found === null) continue
    const values = found.map(Number.parseFloat)
    spread = Math.max(spread, (values[2] ?? 0) + (values[3] ?? 0))
  }
  return spread
}

/** Duplicate offsets create compositor-switch steps at both ends. */
function chatSendStepOpacity(from, until) {
  const frames = []
  if (from > 0) frames.push({ offset: 0, opacity: '0' }, { offset: from, opacity: '0' })
  frames.push({ offset: from, opacity: '1' }, { offset: until, opacity: '1' })
  if (until < 1) frames.push({ offset: until, opacity: '0' }, { offset: 1, opacity: '0' })
  return frames
}

/**
 * The border-box width a self-sizing bubble settles at, in page pixels.
 *
 * The row can still be growing when the flight takes off, so its own box can be
 * narrower than the message it will hold. Measuring a quiet copy that carries the
 * bubble's own children, typesetting, insets and `max-width` inside a host sized
 * to the parent's content width reports the settled width without outgrowing a
 * wrapped bubble's cap.
 */
function maxContentWidthOf(bubble, paint = chatSendBubblePaint(bubble)) {
  const style = getComputedStyle(bubble)
  const paintStyle = getComputedStyle(paint)
  const parent = bubble.parentElement
  let parentWidth = 0
  if (parent !== null) {
    const parentStyle = getComputedStyle(parent)
    parentWidth = Math.max(0, inPagePixels(parent.getBoundingClientRect().width)
      - chatSendPixel(parentStyle.paddingLeft) - chatSendPixel(parentStyle.paddingRight)
      - chatSendPixel(parentStyle.borderLeftWidth) - chatSendPixel(parentStyle.borderRightWidth))
  }
  const probeHost = markQuiet(document.createElement('div'))
  probeHost.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;contain:layout style;pointer-events:none'
  if (parentWidth > 0) probeHost.style.width = parentWidth + 'px'
  const probe = chatSendTextLayer(paint, paintStyle)
  probe.style.position = 'static'
  probe.style.width = parentWidth > 0 ? 'fit-content' : 'max-content'
  probe.style.maxWidth = style.maxWidth
  probe.style.boxSizing = style.boxSizing
  probe.style.paddingLeft = paintStyle.paddingLeft
  probe.style.paddingRight = paintStyle.paddingRight
  probe.style.borderLeft = paintStyle.borderLeftWidth + ' solid transparent'
  probe.style.borderRight = paintStyle.borderRightWidth + ' solid transparent'
  probeHost.appendChild(probe)
  document.body.appendChild(probeHost)
  const width = inPagePixels(probe.getBoundingClientRect().width)
  probeHost.remove()
  return width
}

/** Precompute one compositor timeline: the host replaces the echo before the real row arrives. */
function chatSendSamples(from, to, W0, H0, W1, H1, R0, R1, dx) {
  // Clamp the right edge to the destination if shape and displacement ever
  // disagree. `reach` is measured from the take-off edge like `dx`, so
  // `reach - dx` is `W1` when the flight lands.
  const reach = dx + W1
  const samples = []
  for (let step = 0; step <= CHAT_SHAPE_SAMPLES; step += 1) {
    const u = step / CHAT_SHAPE_SAMPLES
    const m = chatSendMorphProgress(u)
    const width = W0 + (W1 - W0) * m
    samples.push({
      u,
      m,
      width,
      visible: Math.max(0, Math.min(width, reach - dx * m)),
      height: H0 + (H1 - H0) * m,
      radius: R0 + (R1 - R0) * m,
      left: from.left + (to.left - from.left) * m,
      top: from.top + (to.top - from.top) * m,
      content: Math.max(1, width - from.left - from.right),
      lineHeight: from.lineHeight + (to.lineHeight - from.lineHeight) * m,
    })
  }
  return samples
}

/**
 * Group the samples into text steps by equal line breaks and one line-height
 * notch, so each step is one laid-out copy of the words.
 */
function chatSendTextWindows(bubble, paint, paintStyle, samples, finalLineHeight, bottomPadding, fromHeight, destinationHeight, held) {
  const probeHost = markQuiet(document.createElement('div'))
  probeHost.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;contain:layout style;pointer-events:none'
  const probe = chatSendTextLayer(paint, paintStyle)
  probe.style.position = 'static'
  probeHost.appendChild(probe)
  document.body.appendChild(probeHost)
  const layouts = new Map()
  const layoutAt = (width) => {
    // The width goes in as it is, unrounded: a bubble shrinks to the width of
    // its words, its content area being the longest line, and rounding even a
    // fraction of a pixel down pushes that last line onto the next one.
    const known = layouts.get(width)
    if (known !== undefined) return known
    probe.style.width = width + 'px'
    const range = document.createRange()
    range.selectNodeContents(probe)
    const tops = new Set()
    const parts = []
    for (const rect of range.getClientRects()) {
      tops.add(Math.round(rect.top))
      parts.push(Math.round(rect.top) + ':' + Math.round(rect.right))
    }
    const layout = { signature: parts.join(','), lines: tops.size }
    layouts.set(width, layout)
    return layout
  }

  // Use each step's narrowest width so words cannot outgrow the shrinking shell;
  // the first step keeps the draft's own line breaking. The width is rounded up
  // to the next whole pixel: a CJK line whose advance sum lands within a fraction
  // of the interpolated width breaks one character early, and the words then sit
  // a line taller than the row they land on.
  const widths = samples.map((sample, index) => {
    const next = samples[index + 1]
    const content = index === 0 || next === undefined ? sample.content : Math.min(sample.content, next.content)
    return Math.ceil(content)
  })
  // Greedy line breaking is monotonic: equal layouts at both ends imply equal
  // layouts between them.
  const perSample = new Array(widths.length)
  const fill = (from, to) => {
    if (to - from <= 1) return
    const left = perSample[from]
    const right = perSample[to]
    if (left !== undefined && right !== undefined && left.signature === right.signature) {
      for (let index = from + 1; index < to; index += 1) perSample[index] = left
      return
    }
    const middle = (from + to) >> 1
    perSample[middle] = layoutAt(widths[middle] ?? 0)
    fill(from, middle)
    fill(middle, to)
  }
  const lastIndex = widths.length - 1
  perSample[0] = layoutAt(widths[0] ?? 0)
  perSample[lastIndex] = layoutAt(widths[lastIndex] ?? 0)
  fill(0, lastIndex)

  const windows = []
  samples.forEach((sample, index) => {
    const width = widths[index] ?? sample.content
    const layout = perSample[index] ?? layoutAt(width)
    // Match self-sizing bubbles, but never drop below the interpolated destination edge.
    const floor = fromHeight + (destinationHeight - fromHeight) * sample.m
    if (!held) {
      const needed = sample.top + layout.lines * sample.lineHeight + bottomPadding
      if (needed > sample.height) sample.height = needed
    }
    if (sample.height < floor) sample.height = floor
    // With one line the line height does not move the glyphs, so it needs no
    // layer of its own.
    const lineHeight = layout.lines > 1
      ? Math.round(sample.lineHeight / CHAT_LINE_HEIGHT_STEP) * CHAT_LINE_HEIGHT_STEP
      : finalLineHeight
    const key = layout.signature + '|' + lineHeight
    const last = windows[windows.length - 1]
    if (last !== undefined) last.until = sample.u
    if (last !== undefined && last.key === key) return
    windows.push({ key, from: sample.u, until: sample.u, width, lineHeight })
  })
  probeHost.remove()
  const lastWindow = windows[windows.length - 1]
  if (lastWindow !== undefined) lastWindow.until = 1
  // A folded message uses the bubble layout from the first step; other flights
  // hand the draft over by CHAT_DRAFT_HANDOFF_AT, so quote and chip styling
  // changes with ownership.
  const handoff = held ? 0 : samples.find((sample) => sample.m >= CHAT_DRAFT_HANDOFF_AT)?.u ?? 1
  const first = windows[0]
  if (first !== undefined && first.until > handoff) {
    windows.splice(1, 0, { key: first.key, from: handoff, until: first.until, width: first.width, lineHeight: first.lineHeight })
    first.until = handoff
  }
  // Merge into the following, narrower step so words never retain a wider layout
  // after shrinking; the initial draft and handover steps are preserved.
  while (windows.length > CHAT_MAX_TEXT_LAYERS) {
    let shortest = 2
    for (let index = 3; index < windows.length - 1; index += 1) {
      const window = windows[index]
      const best = windows[shortest]
      if (window === undefined || best === undefined) continue
      if (window.until - window.from < best.until - best.from) shortest = index
    }
    const removed = windows[shortest]
    const following = windows[shortest + 1]
    if (removed === undefined || following === undefined) break
    following.from = removed.from
    windows.splice(shortest, 1)
  }
  return windows
}
