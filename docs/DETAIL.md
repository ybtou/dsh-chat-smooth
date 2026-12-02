# Chat smooth motion

Everything in the chat area that moves completes on one easing curve instead of snapping into place: scrolling, text arriving, folding, following. The plugin drives the host's own DOM and styles, leaves the host's layout algorithm alone, and has no React dependency.

## New-text fade

Characters that arrive in an assistant answer fade from soft to solid; characters already solid do not fade again. The fade is painted with the CSS Custom Highlight API, so the DOM is unchanged and copy, search and selection behave as before. Where `CSS.highlights` is missing the effect is not installed at all.

## Folding and unfolding

Thinking blocks, tool calls, process groups and expanded disclosure rows grow and collapse frame by frame instead of switching instantly. Three details:

- Collapsing runs the height down before the host unmounts the body; unfolding waits for the host to insert it, then rolls open from zero.
- Duration follows the distance: short spans take about 330ms, longer ones are computed at 0.85px/ms and capped at 460ms, which is roughly 20–28 frames at 60Hz.
- The curve starts gently so a dropped frame cannot eat half the distance, and short spans use an even gentler one because a handful of frames cannot afford a fast start.

## Following and scrolling

While the tail is still followed, appended content slides up from the lower edge with `transform` and the scroll position converges on a critically damped spring, so a paragraph lands without a jump. Scrolling away stops the follow; returning to the bottom or pressing the back-to-bottom button resumes it.

## Answer anchor

When on, the first line of a new answer is brought to a fixed height in the viewport as soon as the answer starts, so the reader does not have to scroll back for the opening. Off by default: it competes for the same scroll position as a theme package, and two owners of one position fight.

## Long conversations

Rows outside the viewport skip layout at the height they last laid out at, which pays off as a conversation grows, and returning to a session does not shift because of an estimated height. This one is the floor under long sessions and has no switch.

## Caret

The composer's native caret is hidden and a two-pixel layer is drawn over the insertion point instead, so the bar slides to the new position over 80ms rather than jumping. Each move restarts the blink from the top. A contenteditable surface is measured from the selection range; a textarea or single-line input is measured with a hidden mirror copy of its text, so a soft-wrapped line and a line break are placed where the reader sees them.

The layer falls back to the native caret whenever a measurement cannot be trusted — an empty line with no probe, a collapsed selection that left the field, a field scrolled out of view.

## Online update

Six hours after the page loads and every six hours after that, the plugin reads the published `package.json` and compares its version with the one this build was made from. A newer version puts a note at the lower right of the page.

The update button asks the host's plugin inventory what kind of copy is installed. A registry copy is handed to the host's own updater and the note reports the result. A copy installed by path, or pinned to a commit, gets the command to run in its own folder instead. Closing the note remembers that version, and it is not offered again.

## Settings

**Settings → Motion**

| Switch | Default | Effect |
| --- | --- | --- |
| Chat animations | On | The fold's roll and the follow's slide. Turned off, both land instantly. |
| New-text fade | Fade in | Choosing "Appears at once" drops the opacity transition. |
| Reasoning display | Two-line steps | "As it arrives" shows reasoning text as it streams, "Two-line steps" advances two lines at a time, "Keep collapsed" leaves the body closed until you open it. |
| Caret motion | Typing | The caret layer following the insertion point. Off restores the host's native caret. |

**Settings → Conversation**

| Switch | Default | Effect |
| --- | --- | --- |
| Answer anchor | Off | See "Answer anchor" above. |

**Settings → General**

| Switch | Default | Effect |
| --- | --- | --- |
| Online update | Check | See "Online update" above. Off stops the version check entirely. |

## Reduced motion

When the host reports `prefers-reduced-motion: reduce`, folds and scrolling land instantly and the fade does not run. The plugin keeps working; it just plays nothing.

## Known limits

- The plugin finds its targets through markers the host writes (`data-disclosure-row`, `data-step-process-body`, `data-streaming`, `data-chat-flow` and others). When a host release drops one, that effect degrades to "not taken over" without an error and without leaving half a style behind.
- A row whose body is very tall blocks the main thread on the frame the host renders it, so the first frame can still show four tenths of the distance. That is the host's rendering cost, not something duration can fix.
- Folding acts on rendered nodes only; the list is virtualised, so rows scrolled out of view take no part in it.

## Compatibility

Requires DSH `>=0.2.2-rc.3`. It follows the same scoping conventions as the `dsh-claude-style` theme package: the two never claim each other's styles or settings namespace, but do not run motion from both, because one scroll position can only have one owner.
