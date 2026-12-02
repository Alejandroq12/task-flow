import { useId, type KeyboardEvent, type ReactNode } from 'react'

/** Index of the option to focus for a navigation key, or null for other keys. */
function nextIndex(key: string, current: number, count: number): number | null {
  switch (key) {
    case 'ArrowDown':
      return current < 0 ? 0 : (current + 1) % count
    case 'ArrowUp':
      return current <= 0 ? count - 1 : current - 1
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}

/**
 * Type-ahead: index of the next option after `current` whose text starts with
 * the typed character, wrapping around, or null when the key is not a letter
 * or digit or nothing matches.
 */
function matchIndex(event: KeyboardEvent, options: HTMLElement[], current: number): number | null {
  if (event.ctrlKey || event.metaKey || event.altKey || !/^[\p{L}\p{N}]$/u.test(event.key)) {
    return null
  }
  const char = event.key.toLocaleLowerCase()
  for (let step = 1; step <= options.length; step++) {
    const index = (current + step) % options.length
    const text = options[index]?.textContent ?? ''
    if (text.trim().toLocaleLowerCase().startsWith(char)) return index
  }
  return null
}

/**
 * Lets arrow, Home and End keys move focus between the panel's options, and a
 * typed letter jump to the next option starting with it.
 */
function navigateOptions(event: KeyboardEvent<HTMLDivElement>) {
  const options = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
  ]
  if (options.length === 0) return
  const current = options.findIndex((option) => option === document.activeElement)
  const target =
    nextIndex(event.key, current, options.length) ?? matchIndex(event, options, current)
  if (target === null) return
  event.preventDefault()
  options[target]?.focus()
}

/**
 * Dropdown panel of option buttons, titled and labelled by `title`.
 * It is absolutely positioned below its trigger, so render it inside a
 * `relative` wrapper. Arrow, Home and End keys move focus between options;
 * opening, closing and Escape handling stay with the caller.
 */
export function MenuPanel({
  title,
  className,
  children,
}: {
  title: string
  className: string
  children: ReactNode
}) {
  const titleId = useId()

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      onKeyDown={navigateOptions}
      className={`absolute top-full left-0 z-10 mt-2 flex flex-col rounded-lg border border-neutral-2 bg-neutral-3 py-2 shadow-drop-large ${className}`}
    >
      <span
        id={titleId}
        className="flex h-8 items-center px-4 text-body-xl font-semibold text-neutral-2"
      >
        {title}
      </span>
      {children}
    </div>
  )
}
