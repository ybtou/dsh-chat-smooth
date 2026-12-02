import { copy } from '../copy'
import type { CopyKey } from '../copy'
import type { ProcessCounts, ProcessFigure } from './counts'

/** The two wordings: the sentence, and the compact one a narrow header falls back to. */
export type SummaryForm = 'full' | 'compact'

const FIGURES: readonly ProcessFigure[] = ['thinking', 'output', 'tool', 'record']

/** This figure's words, by the key they stand under in the feature's own copy. */
type CopyText = CopyKey

/** English singular/plural keys mirror the host's message.turnProcess dictionaries. */
const FIGURE_COPY: Record<ProcessFigure, { full: { one: CopyText, other: CopyText }, compact: CopyText }> = {
  thinking: {
    full: {
      one: 'processSummaryFullThoughtOne',
      other: 'processSummaryFullThoughtOther',
    },
    compact: 'processSummaryThinking',
  },
  output: {
    full: {
      one: 'processSummaryFullOutputOne',
      other: 'processSummaryFullOutputOther',
    },
    compact: 'processSummaryOutput',
  },
  tool: {
    full: {
      one: 'processSummaryFullToolOne',
      other: 'processSummaryFullToolOther',
    },
    compact: 'processSummaryTool',
  },
  record: {
    full: {
      one: 'processSummaryFullRecordOne',
      other: 'processSummaryFullRecordOther',
    },
    compact: 'processSummaryRecord',
  },
}

/** The sentence's separator; the compact figures keep the host's own (message.turnProcess.separator). */
const FULL_SEPARATOR = () => copy('processSummaryFullSeparator')
const COMPACT_SEPARATOR = ' · '

/** One figure's words in one form, the count standing where `{count}` is. */
export function figureWords(figure: ProcessFigure, form: SummaryForm, count: number) {
  const words = FIGURE_COPY[figure]
  if (form === 'compact') return copy(words.compact)
  return copy(count === 1 ? words.full.one : words.full.other)
}

/** The separator between two figures of one form. */
export function summarySeparator(form: SummaryForm) {
  return form === 'full' ? FULL_SEPARATOR() : COMPACT_SEPARATOR
}

/**
 * Which wording fits: the sentence while its natural width is within what the
 * header has for it, the compact figures otherwise.
 */
export function summaryForm(naturalWidth: number, availableWidth: number): SummaryForm {
  return naturalWidth <= availableWidth ? 'full' : 'compact'
}

/** One figure of the summary: the words around its count. */
export interface SummaryPart {
  figure: ProcessFigure
  before: string
  count: number
  after: string
}

/** The figures a group shows, the empty ones left out; none for a group with nothing counted. */
export function summaryParts(counts: ProcessCounts, form: SummaryForm): SummaryPart[] {
  const parts: SummaryPart[] = []
  for (const figure of FIGURES) {
    if (counts[figure] === 0) continue
    const template = figureWords(figure, form, counts[figure])
    const at = template.indexOf('{count}')
    parts.push(at < 0
      ? { figure, before: template, count: counts[figure], after: '' }
      : { figure, before: template.slice(0, at), count: counts[figure], after: template.slice(at + '{count}'.length) })
  }
  return parts
}

/** One form's line of text, for the header's name and the fit measurement. */
export function summaryText(parts: readonly SummaryPart[], form: SummaryForm) {
  const separator = summarySeparator(form)
  let text = ''
  parts.forEach((part, at) => {
    text += `${at === 0 ? '' : separator}${part.before}${part.count}${part.after}`
  })
  return text
}