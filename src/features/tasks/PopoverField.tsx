import type { ReactNode } from 'react'

interface PopoverFieldProps {
  /** Tailwind order/layout classes for the wrapper that anchors the popover. */
  className: string
  /** Classes for the trigger button; they change with the field's empty/filled state. */
  triggerClassName: string
  /** Kind of popup the trigger opens, announced to assistive technology. */
  haspopup?: 'listbox' | 'dialog'
  isOpen: boolean
  onToggle: () => void
  /** Content rendered inside the trigger button. */
  trigger: ReactNode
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
  haspopup = 'listbox',
  isOpen,
  onToggle,
  trigger,
  children,
}: PopoverFieldProps) {
  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup={haspopup}
        aria-expanded={isOpen}
        onClick={onToggle}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {isOpen && children}
    </div>
  )
}
