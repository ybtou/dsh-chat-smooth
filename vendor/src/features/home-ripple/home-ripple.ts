/**
 * Ripple glyph background, ported from nwflower/dsh-claude-style's home-ripple
 * feature (v0.8.8 / a0f0219, MIT). The field, wave solver, shader and atlas are
 * the upstream implementation; this copy mounts on the main conversation
 * surface rather than only the hero page, so the same background is live on the
 * new-conversation screen and during an active conversation.
 */

import { DARK_THEME_ATTRIBUTE } from '@dsh-smooth-chat/contracts/dom'
import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { buildElement } from '@dsh-smooth-chat/engine/dom'
import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import type { FrameTask } from '@dsh-smooth-chat/engine/frame'
import { observeSize } from '@dsh-smooth-chat/engine/size-bus'
import { motionReduced, subscribePrefs } from '../../core/prefs'
import { pageHidden, subscribePageHidden } from '../../core/page-visibility'
import { inPageBox, inPagePixels } from '../../shared/page-zoom'
import { createGlyphField, readColour } from './ripple-field'
import type { FieldPalette, GlyphField, Rgb } from './ripple-field'
import { RIPPLE } from './ripple-params'
import { createWaveField } from './ripple-wave'
import type { WaveField } from './ripple-wave'

/** The main conversation surface while the field is mounted in it. */
const RIPPLE_ATTR = 'data-dsh-motion-ripple'
const CANVAS_CLASS = 'dsh-motion-ripple-canvas'
/** Frosted layer between the glyphs and the page content; it blurs the field behind it for readability. */
const VEIL_CLASS = 'dsh-motion-ripple-veil'
/** The theme tokens the canvas is drawn with; defined in home-ripple.css. */
const INK_TOKEN = '--dsh-motion-ripple-ink'
const WAVE_TOKEN = '--dsh-motion-ripple-wave'
const FONT_TOKEN = '--dsh-motion-ripple-font'
/** The consecutive unreadable-colour rounds the feature rides out before it rests until the theme changes. */
const FAILED_ROUNDS_TO_RETIRE = 5

/** The field on one conversation surface: the canvas, the grid it is sized for, and the two layers that fill it. */
interface Mounted {
  root: HTMLElement
  canvas: HTMLCanvasElement
  veil: HTMLElement
  width: number
  height: number
  dpr: number
  waves: WaveField
  field: GlyphField
  /** What the page's tokens resolve to, or null until it has applied them. */
  palette: FieldPalette | null
  /** Whether theme, font or layout changed since `palette` was last resolved. */
  paletteDirty: boolean
  stopPresses: () => void
  stopFrames: () => void
  stopSize: () => void
  stopVisibility: () => void
  stopTheme: () => void
  wake: () => void
  /** The pending idle wake-up, or 0. */
  timer: number
}

/**
 * The visible main conversation surface. The hero screen and an active
 * conversation both render one `[data-conversation-content]`; embedded
 * conversations use the `embedded` variant and are left alone.
 */
function findRippleSurface(): HTMLElement | null {
  const surfaces = document.querySelectorAll<HTMLElement>('[data-conversation-content][data-conversation-variant="main"]')
  for (let index = 0; index < surfaces.length; index += 1) {
    const surface = surfaces[index]!
    if (surface.closest('[data-sidebar-chat]') !== null) continue
    if (surface.getClientRects().length === 0) continue
    if (surface.clientWidth <= 0 || surface.clientHeight <= 0) continue
    return surface
  }
  return null
}

/**
 * A token's colour as channels, or null while the page has not applied the
 * token yet. A value the canvas cannot paint is a mistake in the token table.
 */
function colour(style: CSSStyleDeclaration, token: string): Rgb | null {
  const value = style.getPropertyValue(token).trim()
  if (value === '') return null
  const channels = readColour(value)
  if (channels === null) throw new Error('ripple: ' + token + ' is "' + value + '", not an opaque colour')
  return channels
}

/**
 * The conversation page's background: a field of digits and letters, set in
 * the code face, that redraws a couple of times a second under a drifting
 * cloud and shows only where the cloud is thin. A press on the page starts
 * waves from it that reveal the characters they pass, blue at the front and
 * grey behind.
 */
export function installRipple(): () => void {
  let mounted: Mounted | null = null
  let stopped = false
  /** Set when the browser cannot create the WebGL2 field; no mutation retries it. */
  let suspended = false
  let syncFrame = 0

  function readPalette(canvas: HTMLCanvasElement): FieldPalette | null {
    const style = getComputedStyle(canvas)
    const ink = colour(style, INK_TOKEN)
    const wave = colour(style, WAVE_TOKEN)
    if (ink === null || wave === null) return null
    return {
      ink,
      wave,
      dark: document.body.hasAttribute(DARK_THEME_ATTRIBUTE),
      fontFamily: style.getPropertyValue(FONT_TOKEN).trim() || 'monospace',
    }
  }

  /** Size the canvas to the surface, and build the grid and the two layers for that size. */
  function layout(current: Mounted) {
    const width = current.root.clientWidth
    const height = current.root.clientHeight
    if (width <= 0 || height <= 0) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    if (width === current.width && height === current.height && dpr === current.dpr) return
    const columns = Math.ceil(width / RIPPLE.cellWidth)
    const rows = Math.ceil(height / RIPPLE.cellHeight)
    current.width = width
    current.height = height
    current.dpr = dpr
    // The canvas covers whole cells, so the last column and row may reach past the surface's edge.
    current.canvas.width = Math.round(columns * RIPPLE.cellWidth * dpr)
    current.canvas.height = Math.round(rows * RIPPLE.cellHeight * dpr)
    current.canvas.style.width = columns * RIPPLE.cellWidth + 'px'
    current.canvas.style.height = rows * RIPPLE.cellHeight + 'px'
    current.waves = createWaveField(columns, rows)
    current.field.resize(columns, rows, current.waves)
    current.paletteDirty = true
  }

  function mount(root: HTMLElement): Mounted | null {
    const canvas = buildElement('canvas', CANVAS_CLASS)
    const veil = buildElement('div', VEIL_CLASS)
    veil.setAttribute('aria-hidden', 'true')
    root.appendChild(canvas)
    root.appendChild(veil)
    root.setAttribute(RIPPLE_ATTR, '')
    let waves: WaveField
    let field: GlyphField
    try {
      waves = createWaveField(0, 0)
      field = createGlyphField(canvas, 0, 0, waves)
    } catch (error) {
      canvas.remove()
      veil.remove()
      root.removeAttribute(RIPPLE_ATTR)
      suspended = true
      reportError(error)
      return null
    }
    const current: Mounted = {
      root,
      canvas,
      veil,
      width: -1,
      height: -1,
      dpr: 0,
      waves,
      field,
      palette: null,
      paletteDirty: true,
      stopPresses: () => {},
      stopFrames: () => {},
      stopSize: () => {},
      stopVisibility: () => {},
      stopTheme: () => {},
      wake: () => {},
      timer: 0,
    }
    let previous = performance.now()
    let frameWanted = false
    /** The consecutive rounds whose colour read failed; a readable read clears it. */
    let failedRounds = 0

    /** Ask for a frame now; a pending timer is dropped, since the frame decides the next wake-up. */
    function wake() {
      window.clearTimeout(current.timer)
      current.timer = 0
      // A page off screen runs no frame: coming back to it asks again.
      if (pageHidden() || frameWanted) return
      frameWanted = true
      current.stopFrames = requestFrame(task)
    }
    current.wake = wake

    /** Wait on a timer for the next change of characters. */
    function sleep(now: number) {
      if (pageHidden() || motionReduced()) return
      const period = 1000 / RIPPLE.changeRate
      current.timer = window.setTimeout(wake, period - (now % period) + 1)
    }

    const task: FrameTask = {
      write(now) {
        frameWanted = false
        const still = motionReduced()
        current.waves.advance(still ? 0 : (now - previous) / 1000)
        previous = now
        if (current.canvas.width > 0 && current.field.needsDraw(now, still)) {
          // Cache the resolved palette across animation frames so 120Hz waves
          // avoid calling getComputedStyle every frame; re-read only while
          // unresolved or after theme/copy/layout invalidation.
          if (current.paletteDirty || current.palette === null) {
            try {
              current.palette = readPalette(canvas)
              current.paletteDirty = current.palette === null
              failedRounds = 0
            } catch (error) {
              failedRounds += 1
              reportError(error)
              if (failedRounds >= FAILED_ROUNDS_TO_RETIRE) {
                // Rest until a theme or font change invalidates the palette; waking
                // again on every timer tick would only repeat the same failure.
                return
              }
            }
          }
          if (current.palette !== null) current.field.draw(now, current.palette, still)
        }
        if (current.field.busy() && !still) wake()
        else sleep(now)
      },
    }

    function onPress(event: PointerEvent) {
      if (event.button !== 0 || motionReduced()) return
      // The press arrives in the window's pixels and the cells are the page's:
      // the offset is divided by the page's scale before it is counted in them.
      const box = inPageBox(canvas.getBoundingClientRect())
      const column = Math.floor((inPagePixels(event.clientX) - box.left) / RIPPLE.cellWidth)
      const row = Math.floor((inPagePixels(event.clientY) - box.top) / RIPPLE.cellHeight)
      previous = performance.now()
      current.waves.disturb(column, row)
      wake()
    }
    root.addEventListener('pointerdown', onPress, { passive: true })
    current.stopPresses = () => { root.removeEventListener('pointerdown', onPress) }
    // The size callback hears the surface's size once on subscribing, which builds the first grid.
    current.stopSize = observeSize(root, () => {
      layout(current)
      wake()
    })
    // A page off screen holds both clocks: the frames and the character clock are
    // work for a window nobody sees, and what they queued is what the return has
    // to catch up on. Coming back starts from now, so the field redraws at its own
    // pace rather than replaying the absence.
    current.stopVisibility = subscribePageHidden((hidden) => {
      if (!hidden) {
        previous = performance.now()
        wake()
        return
      }
      window.clearTimeout(current.timer)
      current.timer = 0
      // A cancelled frame never reaches `write`, which is the only other place
      // this flag comes down: left standing, it would hold every later wake-up.
      frameWanted = false
      current.stopFrames()
    })
    current.stopTheme = subscribeMutations(document.body, {
      attributes: true,
      attributeFilter: [DARK_THEME_ATTRIBUTE, 'style', 'class', 'data-dsh-motion-claude-font'],
    }, () => {
      current.paletteDirty = true
      current.field.invalidate()
      failedRounds = 0
      wake()
    })
    layout(current)
    wake()
    return current
  }

  function unmount() {
    if (mounted === null) return
    window.clearTimeout(mounted.timer)
    mounted.stopFrames()
    mounted.stopSize()
    mounted.stopPresses()
    mounted.stopVisibility()
    mounted.stopTheme()
    mounted.field.dispose()
    mounted.canvas.width = 0
    mounted.canvas.height = 0
    mounted.canvas.remove()
    mounted.veil.remove()
    mounted.root.removeAttribute(RIPPLE_ATTR)
    mounted = null
  }

  /** Follow the visible main conversation surface: mount on it, move with it, leave when the page does. */
  function sync() {
    if (stopped || suspended) return
    if (mounted !== null) {
      if (mounted.root.isConnected && mounted.canvas.isConnected && mounted.root.getClientRects().length > 0) return
      unmount()
    }
    const root = findRippleSurface()
    if (root !== null) mounted = mount(root)
  }

  function scheduleSync() {
    if (stopped || suspended || syncFrame !== 0) return
    syncFrame = window.requestAnimationFrame(() => {
      syncFrame = 0
      sync()
    })
  }

  const stopDomWatch = subscribeMutations(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden', 'data-phase', 'data-content-phase', 'data-conversation-variant'],
  }, scheduleSync)

  // A preference change can turn reduced motion on or off without remounting the
  // field; wake it so a frozen field resumes and a newly reduced one rests.
  const stopPrefs = subscribePrefs(() => {
    if (stopped) return
    if (mounted !== null) {
      mounted.paletteDirty = true
      mounted.field.invalidate()
      mounted.wake()
    }
    scheduleSync()
  })

  sync()

  return () => {
    stopped = true
    if (syncFrame !== 0) {
      window.cancelAnimationFrame(syncFrame)
      syncFrame = 0
    }
    stopDomWatch()
    stopPrefs()
    unmount()
  }
}
