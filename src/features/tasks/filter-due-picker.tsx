import { useEffect, useRef, type KeyboardEvent } from 'react'
import { DatePicker, DatePickerDialog } from '@/features/tasks/DatePicker'

/**
 * Keeps Tab inside the mobile dialog, which dims the page like a modal: Tab
 * from its last control wraps to the first and Shift+Tab the other way, rather
 * than leaving it (which would silently dismiss the staged day).
 */
function cycleTab(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return
  const stops = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
  ].filter((button) => button.tabIndex >= 0)
  const first = stops.at(0)
  const last = stops.at(-1)
  const edge = event.shiftKey ? first : last
  if (edge === undefined || document.activeElement !== edge) return
  event.preventDefault()
  ;(event.shiftKey ? last : first)?.focus()
}

interface FilterDuePickerProps {
  /** The filtered YYYY-MM-DD day, or null when no due date is filtered. */
  value: string | null
  /** Sets the filtered day, or clears it with null. */
  onChange: (day: string | null) => void
  /** Closes the picker without changing the filter (the mobile Cancel button). */
  onCancel: () => void
}

/**
 * Due-date filter panel: a compact calendar below the chip from lg up, and a
 * centred dialog with Cancel and OK below that. Only one of the two is shown
 * at a time (by CSS), so both are rendered and the hidden one stays inert.
 */
export function FilterDuePicker({ value, onChange, onCancel }: FilterDuePickerProps) {
  const rootRef = useRef<HTMLDivElement>(null)

  // The chip opens a dialog, and a dialog takes focus when it opens: start on
  // the calendar's tab stop (the chosen day, else today). Focusing a day in
  // the hidden calendar does nothing, so try each until one takes focus.
  useEffect(() => {
    const days = rootRef.current?.querySelectorAll<HTMLElement>(
      '[role="grid"] [data-iso][tabindex="0"]',
    )
    for (const day of days ?? []) {
      day.focus()
      if (document.activeElement === day) return
    }
  }, [])

  return (
    // A static wrapper: the positioned calendars still anchor to the chip.
    <div ref={rootRef}>
      <div className="absolute top-full left-0 z-10 mt-2 hidden lg:block">
        <DatePicker
          value={value ?? ''}
          onSelect={(day) => {
            // Picking the filtered day again clears the filter.
            onChange(day === value ? null : day)
          }}
        />
      </div>
      <div
        onKeyDown={cycleTab}
        className="fixed inset-x-0 top-1/2 z-30 flex -translate-y-1/2 justify-center px-4 lg:hidden"
      >
        <DatePickerDialog value={value ?? ''} onCancel={onCancel} onConfirm={onChange} />
      </div>
    </div>
  )
}
