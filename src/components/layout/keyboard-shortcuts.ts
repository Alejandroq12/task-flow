/**
 * Input types that take no typed text: letters pressed on them do nothing, so
 * page shortcuts stay live there (a focused theme radio, say).
 */
const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
])

/** Whether a key press is text entry (a text field, select or editable region). */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUT_TYPES.has(target.type)
  // A select's letters drive its own type-ahead; closest() also covers its options.
  return target.closest('textarea, select') !== null
}

/**
 * Whether `target` is inside the panel an expanded trigger controls, such as a
 * filter chip's options, where letters drive type-ahead. A letter that matches
 * no option is left unhandled there and must not also act on the page. Matching
 * on aria-controls keeps controls that merely sit next to an expanded button
 * (e.g. beside the open mobile search) responsive.
 */
export function isInOpenPanel(target: EventTarget | null): boolean {
  return (
    target instanceof Node &&
    [...document.querySelectorAll('[aria-expanded="true"][aria-controls]')].some((trigger) => {
      const panelId = trigger.getAttribute('aria-controls')
      return panelId !== null && document.getElementById(panelId)?.contains(target) === true
    })
  )
}

/**
 * Whether a single-key page shortcut should stand down for this key press:
 * modified or auto-repeated keys, keys already handled, typing in a field, or
 * an open modal dialog, which owns the keyboard. Shift is allowed because some
 * layouts need it to type `/` or `?`.
 */
export function shouldIgnoreShortcut(event: KeyboardEvent): boolean {
  return (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.repeat ||
    event.defaultPrevented ||
    isTypingTarget(event.target) ||
    document.querySelector('[aria-modal="true"]') !== null
  )
}
