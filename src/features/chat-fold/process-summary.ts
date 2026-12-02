import { observeSize, subscribeMutations } from '@dsh-chat-smooth/engine/bus'
import { requestFrame } from '@dsh-chat-smooth/engine/frame'
import { rendered } from '@dsh-chat-smooth/engine/dom'
import { FLOW_KIND_ATTRIBUTE, PROCESS_ACTIVITY_SELECTOR, PROCESS_CONTENT_SELECTOR, PROCESS_GROUP_SELECTOR, PROCESS_HEADER_LABEL_SELECTOR, SHIMMER_ATTRIBUTE, SHIMMER_SELECTOR } from '@dsh-chat-smooth/contracts/dom'
import { countProcessItems } from './summary/counts'
import { summaryParts, summaryText } from './summary/words'
import type { SummaryForm, SummaryPart } from './summary/words'
import { createSummaryMeter } from './summary/measure'
import { createSummaryWriter, fitOf } from './summary/write'
import { PROCESS_SUMMARY_ATTR, PROCESS_SUMMARY_CLASS, PROCESS_SUMMARY_REPLACED_ATTR } from './summary/marks'

/* The visible summary is aria-hidden and quiet; the header carries the full sentence as its
   accessible name. Narrow headers use compact figures. */

/** What one group says: the figures in both wordings, and the sentence for the name. */
interface SummaryReading {
  full: SummaryPart[]
  compact: SummaryPart[]
  name: string
}

export function createProcessSummary() {
  /** Each summarised header: the name written there, and the summary element it carries. */
  const named = new Map<HTMLElement, { name: string, summary: HTMLElement }>()
  /** The summaries one size subscription watches, and how to take it down (D40). */
  let watchedSummaries: HTMLElement[] = []
  let stopSummarySizes: (() => void) | null = null
  /** The groups waiting for the next frame. */
  const pending = new Set<Element>()
  let queued = false
  /** Set by the teardown: nothing more is queued, and the frame in flight is cancelled. */
  let stopped = false
  /** Cancels the frame the pending groups wait on. */
  let cancelFrame: (() => void) | null = null
  /**
   * Headers a pass left unmeasured because the page does not render them: a
   * folded turn's, or one in a row content-visibility skips. A style or layout
   * read inside such a subtree lays that subtree out on its own, every time it
   * is read, and a folded transcript holds dozens of them. Their size observer
   * hears them show and measures them in that report, before the frame paints.
   * Per row: a header leaves when it is measured, released, or found detached.
   */
  const unseen = new Set<HTMLElement>()
  let watchedUnseen: HTMLElement[] = []
  let stopUnseenSizes: (() => void) | null = null

  const meter = createSummaryMeter()
  const writer = createSummaryWriter()

  /** What the group holds, or null for a group with nothing counted. */
  function readingOf(group: Element): SummaryReading | null {
    const content = group.querySelector(PROCESS_CONTENT_SELECTOR)
    if (content === null) return null
    const counts = countProcessItems(content)
    const full = summaryParts(counts, 'full')
    if (full.length === 0) return null
    return { full, compact: summaryParts(counts, 'compact'), name: summaryText(full, 'full') }
  }

  /** Take one header's summary down, and forget it here. */
  function dropHeader(header: HTMLElement) {
    const kept = named.get(header)
    writer.release(header, kept === undefined ? null : kept.name)
    named.delete(header)
    unseen.delete(header)
  }

  /** Share one size subscription across summaries (D40). */
  function watchSummaries(summaries: HTMLElement[]) {
    if (sameElements(summaries, watchedSummaries)) return
    if (stopSummarySizes !== null) stopSummarySizes()
    watchedSummaries = summaries
    stopSummarySizes = summaries.length === 0 ? null : observeSize(summaries, entries => {
      for (const entry of entries) {
        const group = entry.target.closest(PROCESS_GROUP_SELECTOR)
        if (group !== null) queue(group)
      }
    })
  }

  /** Whether two lists hold the same elements, in the same order. */
  function sameElements(next: readonly HTMLElement[], watched: readonly HTMLElement[]) {
    if (next.length !== watched.length) return false
    for (let index = 0; index < next.length; index += 1) {
      if (next[index] !== watched[index]) return false
    }
    return true
  }

  /** Watch the unmeasured headers with one size subscription (D40); the first report of a hidden one says nothing. */
  function watchUnseen() {
    for (const header of unseen) if (!header.isConnected) unseen.delete(header)
    const headers = [...unseen]
    if (sameElements(headers, watchedUnseen)) return
    if (stopUnseenSizes !== null) stopUnseenSizes()
    watchedUnseen = headers
    stopUnseenSizes = headers.length === 0 ? null : observeSize(headers, entries => {
      const shown: Element[] = []
      for (const entry of entries) {
        const header = entry.target as HTMLElement
        if (!unseen.has(header) || !rendered(header)) continue
        const group = header.closest(PROCESS_GROUP_SELECTOR)
        if (group !== null) shown.push(group)
      }
      if (shown.length === 0) return
      // The report comes once the frame has laid the header out: measured and
      // written here, the summary is drawn with the frame that shows it.
      const pass = createPass()
      readForms(shown, pass)
      for (const candidate of writeForms(shown, pass)) queue(candidate)
    })
  }

  /** Keep the accessible name as the full sentence even when the visible wording is compact. */
  function flush(groups: readonly Element[], forms: Map<HTMLElement, SummaryForm>, readings: Map<Element, SummaryReading | null>) {
    for (const group of groups) {
      if (!group.isConnected) continue
      const header = group.querySelector<HTMLElement>(PROCESS_ACTIVITY_SELECTOR)
      if (header === null) continue
      // The read half already counted this pass's groups; counting again here
      // was the same walk over the same rows, twice per frame.
      const reading = readings.get(group) ?? readingOf(group)
      if (reading === null) {
        if (named.has(header)) dropHeader(header)
        continue
      }
      const form = forms.get(header)
      // A group whose summary or sentence was written this frame waits for the next one (queue).
      if (form === undefined) continue
      const summary = writer.summaryOf(header)
      writer.render(summary, form === 'full' ? reading.full : reading.compact, form, header.querySelector(SHIMMER_SELECTOR) !== null)
      if (header.getAttribute('aria-label') !== reading.name) header.setAttribute('aria-label', reading.name)
      const known = named.get(header)
      if (known === undefined) {
        // A header only ever shrinks with its row, so its own size is what to watch.
        named.set(header, { name: reading.name, summary })
      } else {
        known.name = reading.name
        known.summary = summary
      }
      if (!group.hasAttribute(PROCESS_SUMMARY_ATTR)) group.setAttribute(PROCESS_SUMMARY_ATTR, '')
      // The host can place a tool status beside the count sentence. Hide every
      // non-flow header copy; flow rows and extension slots keep their own content visible.
      for (const label of header.querySelectorAll(PROCESS_HEADER_LABEL_SELECTOR)) {
        if (label.hasAttribute(FLOW_KIND_ATTRIBUTE) || label.hasAttribute('data-slot')) label.removeAttribute(PROCESS_SUMMARY_REPLACED_ATTR)
        else label.setAttribute(PROCESS_SUMMARY_REPLACED_ATTR, '')
      }
    }
    // A header the host replaced or unmounted takes nothing more from this module.
    for (const header of [...named.keys()]) {
      if (!header.isConnected) dropHeader(header)
    }
    watchSummaries([...named.values()].map(entry => entry.summary))
  }

  /**
   * What one pass carries from its read half to its write half: the wording
   * each measured header takes, and the groups whose summary or measuring text
   * it has to write, with the sentence to put there. Per pass: dropped once
   * the write half has run.
   */
  function createPass() {
    return {
      forms: new Map<HTMLElement, SummaryForm>(),
      deferred: new Map<Element, string>(),
      readings: new Map<Element, SummaryReading | null>(),
    }
  }

  /**
   * The read half of a pass: the wording each group's header has room for.
   * Missing measuring content is built by the write half and measured by the
   * next pass (D40); a header the page does not render waits in `unseen`.
   */
  function readForms(candidates: Iterable<Element>, { forms, deferred, readings }: ReturnType<typeof createPass>) {
    for (const candidate of candidates) {
      if (!candidate.isConnected) continue
      const header = candidate.querySelector<HTMLElement>(PROCESS_ACTIVITY_SELECTOR)
      const reading = readingOf(candidate)
      readings.set(candidate, reading)
      if (header === null || reading === null) continue
      const sentence = summaryText(reading.full, 'full')
      const summary = header.querySelector<HTMLElement>(`:scope > .${PROCESS_SUMMARY_CLASS}`)
      if (summary === null || fitOf(summary).textContent !== sentence) {
        deferred.set(candidate, sentence)
        continue
      }
      if (!rendered(header)) {
        unseen.add(header)
        continue
      }
      unseen.delete(header)
      forms.set(header, meter.formFor(header, summary, sentence))
    }
  }

  /**
   * The write half of a pass.
   * @returns the groups whose measuring text it wrote, for the next pass to measure.
   */
  function writeForms(groups: readonly Element[], { forms, deferred, readings }: ReturnType<typeof createPass>) {
    // Every write first: the next frame's reads then pay one layout for the
    // whole batch, where a write between two reads paid one per group.
    const measureNext: Element[] = []
    for (const [candidate, sentence] of deferred) {
      if (!candidate.isConnected) continue
      const header = candidate.querySelector<HTMLElement>(PROCESS_ACTIVITY_SELECTOR)
      if (header === null) continue
      const fit = fitOf(writer.summaryOf(header))
      if (fit.textContent !== sentence) fit.textContent = sentence
      measureNext.push(candidate)
    }
    flush(groups, forms, readings)
    watchUnseen()
    return measureNext
  }

  function queue(group: Element) {
    if (stopped) return
    pending.add(group)
    if (queued) return
    queued = true
    const pass = createPass()
    cancelFrame = requestFrame({
      read() {
        readForms(pending, pass)
      },
      write() {
        cancelFrame = null
        queued = false
        const groups = [...pending]
        pending.clear()
        for (const candidate of writeForms(groups, pass)) queue(candidate)
      },
    })
  }

  const stopMutations = subscribeMutations(document.body, {
    subtree: true,
    childList: true,
    attributeFilter: [SHIMMER_ATTRIBUTE],
    skipQuiet: true,
  }, records => {
    let removed = false
    for (const record of records) {
      if (record.removedNodes.length > 0) removed = true
      const target = record.target instanceof Element ? record.target : record.target.parentElement
      const group = target?.closest(PROCESS_GROUP_SELECTOR) ?? null
      if (group !== null) queue(group)
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue
        if (node.matches(PROCESS_GROUP_SELECTOR)) queue(node)
        for (const found of node.querySelectorAll(PROCESS_GROUP_SELECTOR)) queue(found)
      }
    }
    // A header the host unmounted takes its summary and its size subscription
    // with it now: the next transcript may hold no group at all, and the flush
    // that would have swept it never comes.
    if (removed) {
      for (const header of [...named.keys()]) if (!header.isConnected) dropHeader(header)
      watchSummaries([...named.values()].map(entry => entry.summary))
    }
  })
  for (const group of document.querySelectorAll(PROCESS_GROUP_SELECTOR)) queue(group)

  // A face arriving changes what a wording measures: nothing measured under the
  // faces of the first frame stands past them.
  const onFacesLoaded = () => meter.forget()
  document.fonts.addEventListener('loadingdone', onFacesLoaded)

  return {
    /** The shell language changed: every summary is written again in it. */
    rewrite() {
      for (const group of document.querySelectorAll(PROCESS_GROUP_SELECTOR)) queue(group)
    },
    stop() {
      // First: a frame still waiting would otherwise write the summaries again
      // after this teardown and subscribe their sizes with nothing left to
      // unsubscribe them (D12 — the feature stays off for the generation).
      stopped = true
      if (cancelFrame !== null) cancelFrame()
      cancelFrame = null
      queued = false
      pending.clear()
      stopMutations()
      document.fonts.removeEventListener('loadingdone', onFacesLoaded)
      meter.forget()
      writer.settleDigits()
      for (const header of [...named.keys()]) dropHeader(header)
      // A summary written this frame whose measuring pass never ran is the
      // module's too: it stands in the header before the pass that would name
      // it, so teardown sweeps every span it wrote, not only the named ones
      // (D12 — teardown is the one cleanup point).
      for (const summary of document.querySelectorAll(`.${PROCESS_SUMMARY_CLASS}`)) {
        const header = summary.parentElement
        if (header !== null) dropHeader(header)
      }
      if (stopSummarySizes !== null) stopSummarySizes()
      stopSummarySizes = null
      watchedSummaries = []
      if (stopUnseenSizes !== null) stopUnseenSizes()
      stopUnseenSizes = null
      watchedUnseen = []
      unseen.clear()
      for (const group of document.querySelectorAll(`[${PROCESS_SUMMARY_ATTR}]`)) group.removeAttribute(PROCESS_SUMMARY_ATTR)
    },
  }
}
