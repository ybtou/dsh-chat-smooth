import { QUIET_ATTR } from '../../../constants'
import { buildElement } from '@dsh-chat-smooth/engine/dom'
import { motionReduced } from '../../../core/prefs'
import { motionMs } from '../../../shared/motion'
import { SWEEP_BAND_CLASS, buildSweepBand } from '../../../shared/sweep-band'
import { PROCESS_GROUP_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import {
  FIT_CLASS,
  GLYPHS_CLASS,
  PROCESS_SUMMARY_ATTR,
  PROCESS_SUMMARY_CLASS,
  PROCESS_SUMMARY_FORM_ATTR,
  PROCESS_SUMMARY_REPLACED_ATTR,
  PROCESS_SUMMARY_RUNNING_ATTR,
  ROLL_ATTR,
} from './marks'
import { summarySeparator, summaryText } from './words'
import type { SummaryForm, SummaryPart } from './words'
import type { ProcessFigure } from './counts'

/** How long a digit takes to roll, as the stylesheet's animations run it (D9). */
const ROLL_MS = motionMs('--dsh-claude-duration-roll')

export interface SummaryWriter {
  /** The summary span of one header, its hidden measurement standing inside it. */
  summaryOf(header: HTMLElement): HTMLElement
  /** The hidden span holding the sentence, whose width tells whether the header has room. */
  fitOf(summary: HTMLElement): HTMLElement
  /** Draw one header's summary part by part, so each count rolls in place. */
  render(summary: HTMLElement, parts: readonly SummaryPart[], form: SummaryForm, running: boolean): void
  /**
   * Take one header's summary down and give the host's words back.
   * @param writtenName the name this module wrote there, or null if it wrote none.
   */
  release(header: HTMLElement, writtenName: string | null): void
  /** Drop the digits still leaving, timers and all. */
  settleDigits(): void
}

/**
 * Everything the summary writes into the page: one header's parts, the digits
 * rolling inside them, and the band copy that carries the same figures.
 */
export function createSummaryWriter(): SummaryWriter {
  /** The digits still leaving, so a teardown or a quick second change can finish them. */
  const leaving = new Map<HTMLElement, number>()
  /** What each running summary's band copy says, so a pass that changes nothing writes nothing. */
  const bandSentences = new WeakMap<HTMLElement, string>()

  /** One figure's count, rolled from the one it showed. */
  function setCount(roll: HTMLElement, count: number) {
    const text = String(count)
    const current = roll.querySelector<HTMLElement>(`[${ROLL_ATTR}]:not([${ROLL_ATTR}="exit"])`)
    if (current !== null && current.textContent === text) return
    const sizer = roll.firstElementChild as HTMLElement
    sizer.textContent = text
    const animate = current !== null && !motionReduced()
    if (current !== null) {
      if (animate) {
        current.setAttribute(ROLL_ATTR, 'exit')
        leaving.set(current, window.setTimeout(() => {
          leaving.delete(current)
          current.remove()
        }, ROLL_MS))
      } else current.remove()
    }
    const digit = buildElement('span', 'dsh-claude-process-summary-digit', text)
    digit.setAttribute(ROLL_ATTR, animate ? 'enter' : 'settled')
    roll.appendChild(digit)
  }

  /** The summary span of one header, its hidden measurement standing inside it. */
  function summaryOf(header: HTMLElement) {
    const existing = header.querySelector<HTMLElement>(`:scope > .${PROCESS_SUMMARY_CLASS}`)
    if (existing !== null) return existing
    const summary = buildElement('span', PROCESS_SUMMARY_CLASS)
    summary.setAttribute(QUIET_ATTR, '')
    summary.setAttribute('aria-hidden', 'true')
    summary.appendChild(buildElement('span', FIT_CLASS))
    header.appendChild(summary)
    return summary
  }

  /** The hidden span holding the sentence, laid out without taking room. */
  function fitOf(summary: HTMLElement) {
    return summary.firstElementChild as HTMLElement
  }

  /** Rewrite the sweep copy only when its sentence changes; cloned digits use their settled state. */
  function syncBand(summary: HTMLElement, running: boolean, sentence: string) {
    const standing = summary.querySelector<HTMLElement>(`:scope > .${SWEEP_BAND_CLASS}`)
    if (!running) {
      standing?.remove()
      bandSentences.delete(summary)
      return
    }
    if (standing !== null && bandSentences.get(summary) === sentence) return
    let target = standing === null ? null : standing.firstElementChild
    if (target === null) {
      const built = buildSweepBand(null)
      built.glyphs.classList.add(GLYPHS_CLASS)
      summary.appendChild(built.band)
      target = built.glyphs
    }
    const copies: Node[] = []
    for (const part of summary.querySelectorAll(':scope > [data-figure]')) {
      const copy = part.cloneNode(true) as HTMLElement
      for (const digit of copy.querySelectorAll(`[${ROLL_ATTR}="exit"]`)) digit.remove()
      for (const digit of copy.querySelectorAll(`[${ROLL_ATTR}]`)) digit.setAttribute(ROLL_ATTR, 'settled')
      copies.push(copy)
    }
    target.replaceChildren(...copies)
    bandSentences.set(summary, sentence)
  }

  /** Draw one header's summary part by part, so each count rolls in place. */
  function render(summary: HTMLElement, parts: readonly SummaryPart[], form: SummaryForm, running: boolean) {
    summary.setAttribute(PROCESS_SUMMARY_FORM_ATTR, form)
    summary.toggleAttribute(PROCESS_SUMMARY_RUNNING_ATTR, running)
    const separator = summarySeparator(form)
    const kept = new Set(parts.map(part => part.figure))
    for (const stale of [...summary.children]) {
      if (stale === fitOf(summary) || stale.classList.contains(SWEEP_BAND_CLASS)) continue
      if (!kept.has((stale as HTMLElement).dataset.figure as ProcessFigure)) stale.remove()
    }
    let previous: Element | null = null
    for (const part of parts) {
      let element = summary.querySelector<HTMLElement>(`:scope > [data-figure="${part.figure}"]`)
      if (element === null) {
        element = buildElement('span', 'dsh-claude-process-summary-part')
        element.dataset.figure = part.figure
        element.append(buildElement('span', 'dsh-claude-process-summary-words'), buildElement('span', 'dsh-claude-process-summary-roll'), buildElement('span', 'dsh-claude-process-summary-words'))
        element.children[1].appendChild(buildElement('span', 'dsh-claude-process-summary-sizer'))
      }
      // Parts keep the figure order: a figure that appears later slots in behind its predecessor.
      const place: Element | null = previous === null ? fitOf(summary).nextElementSibling : previous.nextElementSibling
      if (place !== element) summary.insertBefore(element, place)
      const [before, roll, after] = element.children as HTMLCollectionOf<HTMLElement>
      const lead = previous === null ? part.before : separator + part.before
      if (before.textContent !== lead) before.textContent = lead
      if (after.textContent !== part.after) after.textContent = part.after
      setCount(roll, part.count)
      previous = element
    }
    syncBand(summary, running, summaryText(parts, form))
  }

  /** Take one header's summary down and give the host's words back. */
  function release(header: HTMLElement, writtenName: string | null) {
    header.querySelector(`:scope > .${PROCESS_SUMMARY_CLASS}`)?.remove()
    for (const label of header.querySelectorAll(`:scope > [${PROCESS_SUMMARY_REPLACED_ATTR}]`)) label.removeAttribute(PROCESS_SUMMARY_REPLACED_ATTR)
    if (writtenName !== null && header.getAttribute('aria-label') === writtenName) header.removeAttribute('aria-label')
    header.closest(PROCESS_GROUP_SELECTOR)?.removeAttribute(PROCESS_SUMMARY_ATTR)
  }

  function settleDigits() {
    for (const [digit, timer] of leaving) {
      window.clearTimeout(timer)
      digit.remove()
    }
    leaving.clear()
  }

  return { summaryOf, fitOf, render, release, settleDigits }
}