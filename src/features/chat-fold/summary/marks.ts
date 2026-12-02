/**
 * The attributes and classes the summary writes. In one place because the
 * stylesheet matches them and the writer is the only module that sets them.
 */

/** On a group root while its header shows the summary; the stylesheet hides the host's words under it. */
export const PROCESS_SUMMARY_ATTR = 'data-dsh-claude-summary'
/** On host header copy the summary stands in for; the stylesheet hides every marked element. */
export const PROCESS_SUMMARY_REPLACED_ATTR = 'data-dsh-claude-summary-replaced'
/** On the summary while the group's section still runs, which is while its band stands (syncBand). */
export const PROCESS_SUMMARY_RUNNING_ATTR = 'data-dsh-claude-summary-running'
/** On the summary: the wording it stands in. */
export const PROCESS_SUMMARY_FORM_ATTR = 'data-dsh-claude-summary-form'
/** On a rolling digit: `enter` rises into place, `exit` leaves upward, `settled` stands. */
export const ROLL_ATTR = 'data-dsh-claude-roll'
/** The summary span itself. */
export const PROCESS_SUMMARY_CLASS = 'dsh-claude-process-summary'
/** The hidden span holding the sentence, whose natural width tells whether the header has room for it. */
export const FIT_CLASS = 'dsh-claude-process-summary-fit'
/** On the band's copy of the figures, which lays them out the way the summary does (fold.css). */
export const GLYPHS_CLASS = 'dsh-claude-process-summary-glyphs'