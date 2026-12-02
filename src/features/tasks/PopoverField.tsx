import { useEffect, useId, useRef, type ReactNode } from 'react'

/** Options flagged as the current choice, preferred as the initial focus target. */
const SELECTED_OPTION = '[aria-pressed="true"], [aria-current="true"], [aria-current="date"]'

const isVisible = (element: HTMLElement) => element.getClientRects().length > 0

/** Focuses the selected option in the popover, falling back to its first button. */
function focusInitialOption(panel: HTMLElement) {
  const visible = (selector: string) =>
    [...panel.querySelectorAll<HTMLElement>(selector)].find(isVisible)
  const target = visible(SELECTED_OPTION) ?? visible('button:not(:disabled)')
  target?.focus()
}

interface PopoverFieldProps {
  /** Tailwind order/layout classes for the wrapper that anchors the popover. */
  className: string
  /** Classes for the trigger button; they change with the field's empty/filled state. */
  triggerClassName: string
  /**
   * Set to 'dialog' when the popover is a dialog. Option panels are plain groups
   * of buttons (a disclosure), so they must not claim to be listboxes.
   */
  haspopup?: 'dialog'
  isOpen: boolean
  onToggle: () => void
  /** Content rendered inside the trigger button. */
  trigger: ReactNode
  /**
   * Accessible name for the trigger once it shows a value, e.g. "Status: Done",
   * so the field stays identifiable when its visible text is only the value.
   */
  triggerLabel?: string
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
  haspopup,
  isOpen,
  onToggle,
  trigger,
  triggerLabel,
  children,
}: PopoverFieldProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)
  const panelId = useId()

  useEffect(() => {
    if (isOpen && panelRef.current !== null) focusInitialOption(panelRef.current)
    // Closing unmounts the focused option, which drops focus onto <body> and
    // breaks the dialog's focus trap; hand it back to the trigger instead.
    const focusLost = document.activeElement === null || document.activeElement === document.body
    if (!isOpen && wasOpen.current && focusLost) triggerRef.current?.focus()
    wasOpen.current = isOpen
  }, [isOpen])

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={triggerLabel}
        aria-haspopup={haspopup}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={onToggle}
        className={triggerClassName}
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
