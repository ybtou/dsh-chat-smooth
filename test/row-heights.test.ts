import assert from 'node:assert/strict'
import test from 'node:test'
import { createRowHeightCache, rowHeightKey } from '../src/features/row-skip/row-heights.ts'

/** A row is read only through `getAttribute` here, so the key test needs no page. */
function row(attributes: Record<string, string>) {
  return { getAttribute: (name: string) => attributes[name] ?? null } as unknown as Element
}

test('a row without a node key has no height key', () => {
  assert.equal(rowHeightKey(row({})), null)
})

test('the key separates a reasoning row from the answer row of one step', () => {
  const reasoning = rowHeightKey(row({ 'data-chat-node-key': 'n1', 'data-chat-flow-kind': 'assistant-step', 'data-chat-group-part': 'reasoning' }))
  const answer = rowHeightKey(row({ 'data-chat-node-key': 'n1', 'data-chat-flow-kind': 'assistant-step', 'data-chat-group-part': 'answer' }))
  assert.equal(reasoning, 'n1|assistant-step|reasoning')
  assert.equal(answer, 'n1|assistant-step|answer')
  assert.notEqual(reasoning, answer)
})

test('a row without kind or part still gets a key', () => {
  assert.equal(rowHeightKey(row({ 'data-chat-node-key': 'n7' })), 'n7||')
})

test('the cache keeps what it was given and reports its size', () => {
  const cache = createRowHeightCache(4)
  cache.set('a', 40)
  assert.equal(cache.get('a'), 40)
  assert.equal(cache.size, 1)
  assert.equal(cache.get('missing'), undefined)
})

test('the cache drops the oldest past its limit', () => {
  const cache = createRowHeightCache(3)
  cache.set('a', 1)
  cache.set('b', 2)
  cache.set('c', 3)
  // Reading `a` makes it the most recently touched, so `b` leaves first.
  assert.equal(cache.get('a'), 1)
  cache.set('d', 4)
  assert.equal(cache.size, 3)
  assert.equal(cache.get('b'), undefined)
  assert.equal(cache.get('a'), 1)
  assert.equal(cache.get('d'), 4)
})

test('a height that is not a positive number is never kept', () => {
  const cache = createRowHeightCache()
  cache.set('zero', 0)
  cache.set('negative', -12)
  cache.set('nan', Number.NaN)
  cache.set('infinite', Number.POSITIVE_INFINITY)
  assert.equal(cache.size, 0)
})

test('setting the same key again replaces its height and keeps one entry', () => {
  const cache = createRowHeightCache()
  cache.set('a', 10)
  cache.set('a', 22)
  assert.equal(cache.get('a'), 22)
  assert.equal(cache.size, 1)
})

test('clearing drops every height', () => {
  const cache = createRowHeightCache()
  cache.set('a', 10)
  cache.clear()
  assert.equal(cache.size, 0)
  assert.equal(cache.get('a'), undefined)
})
