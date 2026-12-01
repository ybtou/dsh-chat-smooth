import { CHAT_REVEAL_LOCAL_REWRITE_LIMIT } from '../reveal-params'

/**
 * Which characters of a rewritten stretch are new, by a bottom-up
 * common-subsequence table walked back from its corner.
 *
 * @returns one flag per character of `next` (1 matches the old text, 0 is
 *     new), or null when the batch rewrote the stretch rather than closing a
 *     marker: nothing matched, or more than the local limit did not.
 */
export function matchedCharacters(previous: string, next: string): Uint8Array | null {
  const matched = new Uint8Array(next.length)
  // A bottom-up common-subsequence length table, walked back to decide which
  // new characters match the old text.
  const columns = next.length + 1
  const lengths = new Uint16Array((previous.length + 1) * columns)
  for (let row = previous.length - 1; row >= 0; row -= 1) {
    for (let column = next.length - 1; column >= 0; column -= 1) {
      const sameCharacter = previous.charCodeAt(row) === next.charCodeAt(column)
      lengths[row * columns + column] = sameCharacter
        ? (lengths[(row + 1) * columns + column + 1] ?? 0) + 1
        : Math.max(lengths[(row + 1) * columns + column] ?? 0, lengths[row * columns + column + 1] ?? 0)
    }
  }
  let matchedCount = 0
  let row = 0
  let column = 0
  while (row < previous.length && column < next.length) {
    if (previous.charCodeAt(row) === next.charCodeAt(column)) {
      matched[column] = 1
      matchedCount += 1
      row += 1
      column += 1
      continue
    }
    // Walk towards the larger table value.
    const skipOldRow = lengths[(row + 1) * columns + column] ?? 0
    const skipNewColumn = lengths[row * columns + column + 1] ?? 0
    const advanceOldRow = skipOldRow >= skipNewColumn
    if (advanceOldRow) row += 1
    if (!advanceOldRow) column += 1
  }
  if (matchedCount === 0 || next.length - matchedCount > CHAT_REVEAL_LOCAL_REWRITE_LIMIT) return null
  return matched
}
