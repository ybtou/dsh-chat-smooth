import assert from 'node:assert/strict'
import test from 'node:test'
import { revealStagger } from '../src/features/chat-reveal/reveal-stagger.ts'

/** One fade, as the stylesheet's stream token declares it. */
const FADE_MS = 500

test('one character needs no stagger', () => {
  assert.equal(revealStagger(0, FADE_MS), 0)
  assert.equal(revealStagger(1, FADE_MS), 0)
})

test('a batch spreads over no more than one fade', () => {
  const count = 300
  const step = revealStagger(count, FADE_MS)
  assert.ok((count - 1) * step <= FADE_MS + 1e-9, `spread ${(count - 1) * step}ms`)
  assert.ok(step > 0)
})

test('the step is capped at 8ms however short the batch', () => {
  assert.equal(revealStagger(2, 5000), 8)
})

test('a very short fade still steps by at least 1ms', () => {
  const step = revealStagger(2, 10)
  assert.equal(step, 1)
})

test('more characters mean a smaller step', () => {
  const few = revealStagger(10, FADE_MS)
  const many = revealStagger(400, FADE_MS)
  assert.ok(many < few, `${many} !< ${few}`)
})
