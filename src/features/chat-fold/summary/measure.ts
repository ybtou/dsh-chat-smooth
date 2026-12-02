import { inPagePixels } from '../../../shared/page-zoom'
import { summaryForm } from './words'
import type { SummaryForm } from './words'

/** Widths kept before the table is dropped; a lost width only costs one measurement. */
const FIT_WIDTH_LIMIT = 512

export interface SummaryMeter {
  /** The wording a rendered header has room for. */
  formFor(header: HTMLElement, summary: HTMLElement, sentence: string): SummaryForm
  /** A face arrived: every width measured under the old ones is stale. */
  forget(): void
}

/**
 * How wide a sentence is, and how much room a header has for it. Both reads are
 * the expensive part of a pass, so a width is kept under its sentence and the
 * face it is set in, and the face is read once per header until a face arrives.
 */
export function createSummaryMeter(): SummaryMeter {
  /** Cache natural widths by wording and font face to avoid repeated layout (D9). */
  const widths = new Map<string, number>()
  /** Cache font signatures until fonts load to avoid recalculating them per group. */
  const signatures = new WeakMap<HTMLElement, { epoch: number, signature: string }>()
  /** Moves when a face arrives, so every kept signature is read again. */
  let epoch = 0

  /** The hidden span holding the sentence, laid out without taking room. */
  function fitOf(summary: HTMLElement) {
    return summary.firstElementChild as HTMLElement
  }

  /** Measure against the containing block: the content-sized header would otherwise validate its current wording. */
  function availableWidth(header: HTMLElement, summary: HTMLElement) {
    const style = getComputedStyle(header)
    const parent = header.parentElement
    const parentStyle = parent === null ? null : getComputedStyle(parent)
    const limit = parent === null || parentStyle === null
      ? header.clientWidth
      : parent.clientWidth - (parseFloat(parentStyle.paddingLeft) || 0) - (parseFloat(parentStyle.paddingRight) || 0)
    const gap = parseFloat(style.columnGap) || 0
    let room = limit
      - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
      - (parseFloat(style.borderLeftWidth) || 0) - (parseFloat(style.borderRightWidth) || 0)
    for (const child of header.children) {
      if (child === summary) continue
      // The child's box in the pixels the styles around it are given in
      // (shared/page-zoom.ts).
      const width = inPagePixels(child.getBoundingClientRect().width)
      if (width > 0) room -= width + gap
    }
    return Math.max(0, room)
  }

  /** Font signature completes the width cache key and is cached per epoch. */
  function faceSignature(fit: HTMLElement): string {
    const kept = signatures.get(fit)
    if (kept !== undefined && kept.epoch === epoch) return kept.signature
    const style = getComputedStyle(fit)
    const signature = `${style.fontSize}\u0000${style.fontFamily}\u0000${style.fontWeight}\u0000${style.letterSpacing}`
    signatures.set(fit, { epoch, signature })
    return signature
  }

  /** Reuse measurements for repeated sentences under the same font face. */
  function fitWidth(fit: HTMLElement, sentence: string): number {
    const key = `${sentence}\u0000${faceSignature(fit)}`
    const known = widths.get(key)
    if (known !== undefined) return known
    if (fit.textContent !== sentence) fit.textContent = sentence
    const width = inPagePixels(fit.getBoundingClientRect().width)
    if (widths.size >= FIT_WIDTH_LIMIT) widths.clear()
    widths.set(key, width)
    return width
  }

  return {
    formFor(header, summary, sentence) {
      return summaryForm(fitWidth(fitOf(summary), sentence), availableWidth(header, summary))
    },
    forget() {
      epoch += 1
      widths.clear()
    },
  }
}