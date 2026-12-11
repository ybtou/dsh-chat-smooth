/**
 * The motion table, copied from the upstream token set so script and stylesheet
 * read one source. A name this table does not carry throws at the call: a
 * silent fallback would hide a renamed token as a motion that merely stopped.
 */
const MOTION = {
  '--dsh-claude-duration-instant': '80ms',
  '--dsh-claude-duration-feedback': '120ms',
  '--dsh-claude-duration-reveal': '120ms',
  '--dsh-claude-duration-stream-fade': '240ms',
  '--dsh-claude-duration-enter': '320ms',
  '--dsh-claude-duration-surface': '150ms',
  '--dsh-claude-duration-slide': '240ms',
  '--dsh-claude-duration-flight': '400ms',
  '--dsh-claude-duration-enter-hold': '1280ms',
  '--dsh-claude-period-host-sweep': '1500ms',
  '--dsh-claude-duration-host-sweep-delay': '300ms',
  '--dsh-claude-period-blink': '1000ms',
  '--dsh-claude-ease-out': 'ease-out',
  '--dsh-claude-ease-enter': 'cubic-bezier(0.34, 1.3, 0.64, 1)',
  '--dsh-claude-ease-glide': 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  '--dsh-claude-ease-standard': 'ease',
  '--dsh-claude-ease-host-sweep': 'steps(48, end)',
  '--dsh-claude-distance-travel': '8px',
  '--dsh-claude-layer-takeover': '60',
}

function motionValue(token) {
  const value = MOTION[token]
  if (value === undefined) throw new Error('motion: the table carries no ' + token)
  return value
}

/** A motion token as a number of milliseconds, for a duration and a timer. */
function motionMs(token) {
  const value = motionValue(token).trim()
  const match = /^([\d.]+)(ms|s)$/.exec(value)
  if (match === null) throw new Error('motion: ' + token + ' is "' + value + '", not a duration')
  return match[2] === 's' ? Number(match[1]) * 1000 : Number(match[1])
}

/** A motion token as an easing curve, for WAAPI `easing` and CSS. */
function motionEase(token) {
  const value = motionValue(token)
  if (!value.startsWith('cubic-bezier(') && !['ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear'].includes(value)) {
    throw new Error('motion: ' + token + ' is "' + value + '", not an easing curve')
  }
  return value
}
