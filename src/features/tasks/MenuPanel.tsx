import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

/** Keys typed within this many milliseconds of each other build one search. */
const TYPEAHEAD_TIMEOUT_MS = 500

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
 * Text as type-ahead compares it: lower-cased and without accents, so typing
 * "e" finds "Émile" on a keyboard without an É key, and "é" finds "Eva".
 */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()

/**
 * The typed character, folded, when the key can take part in type-ahead.
 * A space only counts inside a search, e.g. "sam l" for "Sam Lee"; on its own
 * it keeps pressing the focused option.
 */
function typeaheadChar(key: string, searching: boolean): string | null {
  if (key === ' ') return searching ? key : null
  return /^[\p{L}\p{N}]$/u.test(key) ? fold(key) : null
}

/**
 * Index of the option whose text starts with `query`, searching from the
 * current option and wrapping around, or null when nothing matches. A growing
 * word may still match the current option; a single letter, or one letter
 * repeated, moves on to the next option starting with it.
 */
function matchIndex(query: string, options: HTMLElement[], current: number): number | null {
  const chars = Array.from(new Intl.Segmenter().segment(query), ({ segment }) => segment)
  const repeated = chars.every((char) => char === chars[0])
  const prefix = repeated ? (chars[0] ?? '') : query
  const start = current < 0 ? 0 : current + (repeated ? 1 : 0)
  for (let step = 0; step < options.length; step++) {
    const index = (start + step) % options.length
    const text = options[index]?.textContent ?? ''
    if (fold(text.trim()).startsWith(prefix)) return index
  }
  return null
}

/**
 * Dropdown panel of option buttons, titled and labelled by `title`.
 * It is absolutely positioned below its trigger, so render it inside a
 * `relative` wrapper. Arrow, Home and End keys move focus between options and
 * typing the start of an option's text jumps to it; opening, closing and
 * Escape handling stay with the caller.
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
  const typed = useRef({ query: '', at: Number.NEGATIVE_INFINITY })

  const navigateOptions = (event: KeyboardEvent<HTMLDivElement>) => {
    // Chords such as Alt+ArrowDown or Ctrl+Home belong to the browser, the
    // screen reader or the form (Ctrl+Enter saves), not to the menu.
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const options = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
    ]
    if (options.length === 0) return
    const current = options.findIndex((option) => option === document.activeElement)
    let target = nextIndex(event.key, current, options.length)
    // Moving by arrow, Home or End ends a search, so a quick Space after it
    // presses the option reached rather than extending the search.
    if (target !== null) typed.current = { query: '', at: Number.NEGATIVE_INFINITY }
    const now = performance.now()
    const searching = now - typed.current.at < TYPEAHEAD_TIMEOUT_MS
    const char = target === null ? typeaheadChar(event.key, searching) : null
    if (char === ' ') {
      // Part of the search, so it must not also press the focused option.
      event.preventDefault()
      typed.current = { query: typed.current.query + char, at: now }
      return
    }
    if (char !== null) {
      const query = searching ? typed.current.query + char : char
      // A word that stops matching starts over from the letter just typed.
      const fromWord = matchIndex(query, options, current)
      target = fromWord ?? matchIndex(char, options, current)
      typed.current = { query: fromWord === null ? char : query, at: now }
    }
    if (target === null) return
    event.preventDefault()
    options[target]?.focus()
  }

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
