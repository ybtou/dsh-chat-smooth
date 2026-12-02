import type { RevealSnapshot } from './reveal-params'

/** `b` sits after `a` in document order. */
const FOLLOWS = Node.DOCUMENT_POSITION_FOLLOWING

/**
 * Extend the text index when this batch only inserted nodes past the end of it.
 *
 * The common shape of a streaming answer past its first paragraph: the
 * markdown layer closes the block it was writing and opens the next one, so the
 * batch carries inserted nodes and no text mutation this module can splice.
 * Walking the container again for those would index the whole message on every
 * such batch — the one cost here that grows with how long the answer already
 * is, while the host itself only re-renders the block still being written
 * (its StreamingRenderer freezes every completed block).
 *
 * The extension is only safe under conditions that are checkable, and it gives
 * up — the caller falls back to the full walk — otherwise:
 *
 * - nothing was removed, so every indexed node is still in the tree;
 * - at most one text node changed, and it is the indexed tail, whose data only
 *   grew (its start, and so every earlier offset, still holds);
 * - every inserted node comes after that tail, so no recorded offset moves.
 *
 * @param previous - the index this container had.
 * @param records - the mutations this batch made inside it.
 * @returns the extended snapshot, or null when the index has to be rebuilt.
 */
export function extendRevealSnapshot(previous: RevealSnapshot | undefined, records: readonly MutationRecord[] | undefined): RevealSnapshot | null {
  if (previous === undefined || records === undefined || records.length === 0) return null
  const entries = previous.entries
  const tail = entries[entries.length - 1]
  if (tail === undefined || !tail.node.isConnected) return null
  const added: Node[] = []
  for (const record of records) {
    if (record.type === 'characterData') {
      // Another node's text changed: its offset and the ones after it are unknown.
      if (record.target !== tail.node) return null
      continue
    }
    if (record.type !== 'childList' || record.removedNodes.length > 0) return null
    for (const node of record.addedNodes) added.push(node)
  }
  const data = tail.node.data
  if (data === tail.data) {
    if (added.length === 0) return null
  } else if (!data.startsWith(tail.data) || added.length === 0) {
    // A rewritten tail is not an extension: fall back to the walk.
    return null
  }
  for (const node of added) {
    if (!node.isConnected) return null
    if ((tail.node.compareDocumentPosition(node) & FOLLOWS) === 0) return null
  }
  // An inserted subtree can carry a second insertion of its own; the outer one
  // already covers it, and walking both would index that text twice.
  const roots = added.filter(node => !added.some(other => other !== node && other.contains(node)))
  roots.sort((left, right) => ((left.compareDocumentPosition(right) & FOLLOWS) !== 0 ? -1 : 1))
  let length = tail.start + data.length
  entries[entries.length - 1] = { node: tail.node, start: tail.start, data }
  for (const root of roots) {
    if (root.nodeType === Node.TEXT_NODE) {
      const text = root as Text
      entries.push({ node: text, start: length, data: text.data })
      length += text.data.length
      continue
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const text = node as Text
      entries.push({ node: text, start: length, data: text.data })
      length += text.data.length
    }
  }
  return { length, entries }
}
