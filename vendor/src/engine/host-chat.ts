/**
 * The chat readings the ported chat-wait / turn-activity features use: what the
 * host's running turn is doing, read off the chat snapshot.
 */
import type { HostAssistantStep, HostChatSnapshot, HostRunningCall, HostTurn } from '@dsh-smooth-chat/contracts/services'

/** What an open turn is doing. */
export type TurnActivity =
  | { kind: 'assistant', assistant: HostAssistantStep, newest: string | null }
  | { kind: 'tools', call: HostRunningCall }

/** The step's newest block kind through the host's keyed step data. */
function assistantOf(step: HostTurn['steps'][number] | undefined): HostAssistantStep | undefined {
  if (step === undefined) return undefined
  const data = step.data
  const assistant = data instanceof Map ? data.get('assistant-step') : data.get('assistant-step')
  return assistant
}

/**
 * The newest assistant output while it streams, else the call the host reports
 * in flight, else null while the turn waits on the model.
 */
export function readTurnActivity(snapshot: HostChatSnapshot, turn: HostTurn): TurnActivity | null {
  const step = turn.steps.length === 0 ? undefined : turn.steps[turn.steps.length - 1]
  const assistant = assistantOf(step)
  if (assistant !== undefined && assistant.status === 'running') {
    const blocks = assistant.blocks
    return { kind: 'assistant', assistant, newest: blocks.length === 0 ? null : blocks[blocks.length - 1].kind ?? null }
  }
  const calls = snapshot.legacy?.runningCalls ?? []
  let running: HostRunningCall | undefined
  for (let i = 0; i < calls.length; i++) {
    if (calls[i].turn === turn.turn) running = calls[i]
  }
  return running === undefined ? null : { kind: 'tools', call: running }
}
