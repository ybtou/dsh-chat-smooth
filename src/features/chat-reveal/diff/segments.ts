/** A stretch of the batch's text, in offsets of the whole answer. */
export interface RevealRange {
  readonly start: number
  readonly end: number
}

/**
 * The new characters as stretches: consecutive unmatched characters merge
 * into one, and each stretch is shifted into the answer's own offsets.
 */
export function addedCharacterRanges(matched: Uint8Array, prefix: number): RevealRange[] {
  const ranges: RevealRange[] = []
  let rangeStart = -1
  for (let index = 0; index < matched.length; index += 1) {
    if (matched[index] === 1) {
      if (rangeStart >= 0) ranges.push({ start: rangeStart + prefix, end: index + prefix })
      rangeStart = -1
      continue
    }
    if (rangeStart < 0) rangeStart = index
  }
  if (rangeStart >= 0) ranges.push({ start: rangeStart + prefix, end: matched.length + prefix })
  return ranges
}
