import {
  useEffect,
  useId,
  useRef,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

/**
 * Initial focus candidates in priority order: the current choice, then today
 * in a calendar, then the first enabled button.
 */
const INITIAL_FOCUS = [
  '[aria-pressed="true"], [aria-current="true"]',
  '[aria-current="date"]',
  'button:not(:disabled)',
]

const isVisible = (element: HTMLElement) => element.getClientRects().length > 0

/** Focuses the best visible candidate in the popover and returns it, if any. */
function focusInitialOption(panel: HTMLElement): HTMLElement | null {
  for (const selector of INITIAL_FOCUS) {
    const target = [...panel.querySelectorAll<HTMLElement>(selector)].find(isVisible)
    if (target !== undefined) {
      target.focus()
      return target
    }
  }
  return null
}

interface PopoverFieldProps {
  /** Tailwind order/layout classes for the wrapper that anchors the popover. */
  className: string
  /** Classes for the trigger button; they change with the field's empty/filled state. */
  triggerClassName: string
  /** Id for the trigger button, so the form can move focus to it. */
  triggerId?: string
  /** Id of text that describes the trigger, e.g. its validation message. */
  triggerDescribedBy?: string
  /**
   * Set to 'dialog' when the popover is a dialog. Option panels are plain groups
   * of buttons (a disclosure), so they must not claim to be listboxes.
   */
  haspopup?: 'dialog'
  isOpen: boolean
  onToggle: () => void
  /**
   * The field cannot be changed right now, e.g. while its form saves. The
   * trigger stays focusable, so focus is not lost, but no longer opens.
   */
  disabled?: boolean
  /** Called while open when focus moves to a control outside the field, e.g. on Tab. */
  onFocusLeave?: () => void
  /** Content rendered inside the trigger button. */
  trigger: ReactNode
  /**
   * Accessible name for the trigger once it shows a value, e.g. "Status: Done",
   * so the field stays identifiable when its visible text is only the value.
   */
  triggerLabel?: string
  /**
   * Changes when the popover's options change while it is open, e.g. once
   * they finish loading. Initial focus is then chosen again, unless the user
   * has already moved it, so the current choice gets focus once it appears.
   */
  contentKey?: unknown
  /** Popover content, rendered only while the field is open. */
  children: ReactNode
}

/**
 * A form field made of a trigger button and a popover anchored below it.
 * TaskForm owns which field is open; this component only renders the pair.
 */
export function PopoverField({
  className,
  triggerClassName,
  triggerId,
  triggerDescribedBy,
  haspopup,
  isOpen,
  onToggle,
  disabled = false,
  onFocusLeave,
  trigger,
  triggerLabel,
  contentKey,
  children,
}: PopoverFieldProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)
  /** The option focused when the popover opened, until the user moves on. */
  const initialFocus = useRef<HTMLElement | null>(null)
  const panelId = useId()

  useEffect(() => {
    if (isOpen && panelRef.current !== null) {
      initialFocus.current = focusInitialOption(panelRef.current)
    }
    // Closing unmounts the focused option, which drops focus onto <body> and
    // breaks the dialog's focus trap; hand it back to the trigger instead.
    const focusLost = document.activeElement === null || document.activeElement === document.body
    if (!isOpen && wasOpen.current && focusLost) triggerRef.current?.focus()
    wasOpen.current = isOpen
  }, [isOpen])

  useEffect(() => {
    const panel = panelRef.current
    if (panel === null) return
    // Refocus only if focus still sits where opening put it, or was lost
    // because the focused control (e.g. a Retry button) just unmounted.
    const active = document.activeElement
    const untouched = active === initialFocus.current || active === null || active === document.body
    if (untouched) initialFocus.current = focusInitialOption(panel)
  }, [contentKey])

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    // A null relatedTarget means focus went nowhere (e.g. a click on the
    // panel's title or an option unmounting), which must not close it.
    const next = event.relatedTarget
    if (isOpen && next !== null && !event.currentTarget.contains(next)) onFocusLeave?.()
  }

  // Like a menu button, Down or Up arrow opens an option panel, which then
  // focuses its current choice; on an open panel's trigger (reached with
  // Shift+Tab) they go back into it. Dialog popovers keep the arrows.
  const enterWithArrow = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (haspopup !== undefined) return
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    if (!isOpen) {
      if (!disabled) onToggle()
    } else if (panelRef.current !== null) {
      initialFocus.current = focusInitialOption(panelRef.current)
    }
  }

  return (
    <div className={`relative ${className}`} onBlur={handleBlur}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-label={triggerLabel}
        aria-describedby={triggerDescribedBy}
        aria-haspopup={haspopup}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        // aria-disabled rather than disabled: a disabled trigger would drop
        // focus onto <body>, outside the dialog's focus trap.
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) onToggle()
        }}
        onKeyDown={enterWithArrow}
        // Dimmed with a busy cursor while disabled, like other controls
        // waiting on a request.
        className={`${triggerClassName} aria-disabled:cursor-wait aria-disabled:opacity-60`}
      >
        {trigger}
      </button>
      {isOpen && (
        <div ref={panelRef} id={panelId}>
          {children}
        </div>
      )}
    </div>
  )
}
