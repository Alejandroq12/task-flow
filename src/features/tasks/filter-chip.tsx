import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { CloseIcon } from '@/features/tasks/icons'

const chipClasses = (active: boolean) =>
  `flex items-center gap-2 rounded px-4 py-1 text-body-m whitespace-nowrap ${
    active ? 'bg-neutral-2/10 font-semibold text-neutral-1' : 'text-neutral-2 hover:text-neutral-1'
  }`

interface FilterChipProps {
  /** Filter name, announced before the selected value so it keeps its context. */
  name: string
  /** Visible chip text: the selected value, or the filter name when unset. */
  label: string
  active: boolean
  /** Only the due-date picker is a real popup; the option lists are disclosures. */
  popup?: 'dialog'
  expanded: boolean
  onToggle: () => void
  /**
   * Called when the chip is likely about to be opened (the pointer moves over
   * it, or it takes focus), so its panel's data can start loading early.
   */
  onIntent?: () => void
  /** Closes the panel without moving focus, once focus has left the chip and panel. */
  onDismiss: () => void
  /** Removes this filter; shown as a small × button while the chip is active. */
  onClear?: () => void
  /** Accessible name of the × button; defaults to "Remove <name> filter". */
  clearLabel?: string
  /** Popup content, rendered only while the chip is expanded. */
  children: ReactNode
}

/** Arrow keys on a chip that move focus into its options. */
type OptionsEdge = 'first' | 'last'

/**
 * Focuses the option to start on in an open panel: the selected one when
 * there is one, else the first or last option.
 */
function focusOption(panel: HTMLElement | null, edge: OptionsEdge) {
  if (panel === null) return
  const options = [...panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
  const target =
    options.find((option) => option.getAttribute('aria-pressed') === 'true') ??
    (edge === 'first' ? options.at(0) : options.at(-1))
  target?.focus()
}

/**
 * A filter-bar button that discloses its options panel right below it.
 * ArrowDown or ArrowUp on it opens the panel and moves into the options, as on
 * a menu button; a dialog chip only opens, since its picker takes focus itself.
 */
export function FilterChip({
  name,
  label,
  active,
  popup,
  expanded,
  onToggle,
  onIntent,
  onDismiss,
  onClear,
  clearLabel = `Remove ${name.toLowerCase()} filter`,
  children,
}: FilterChipProps) {
  const panelId = useId()
  const chipRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // Set by an arrow key on the collapsed chip: the options it should focus
  // once the panel has rendered.
  const pendingFocus = useRef<OptionsEdge | null>(null)

  useEffect(() => {
    if (!expanded) return
    const edge = pendingFocus.current
    pendingFocus.current = null
    if (edge !== null) focusOption(panelRef.current, edge)
  }, [expanded])

  const onChipKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const edge = event.key === 'ArrowDown' ? 'first' : event.key === 'ArrowUp' ? 'last' : null
    if (edge === null) return
    // Also keeps the arrow from scrolling the page.
    event.preventDefault()
    if (expanded) {
      if (popup === undefined) focusOption(panelRef.current, edge)
      return
    }
    if (popup === undefined) pendingFocus.current = edge
    onToggle()
  }

  return (
    <div
      className="relative flex items-center"
      onBlur={(event) => {
        // Tabbing past the last option moves focus elsewhere, the remove
        // button included: close the panel so it does not linger over the
        // page. A null relatedTarget (an option re-rendering, say) keeps it
        // open; a click on empty panel space focuses the panel wrapper.
        const next = event.relatedTarget
        const staysInside =
          next === chipRef.current ||
          (next instanceof Node && panelRef.current?.contains(next) === true)
        if (expanded && next !== null && !staysInside) onDismiss()
      }}
    >
      <button
        ref={chipRef}
        type="button"
        aria-haspopup={popup}
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        onClick={onToggle}
        onKeyDown={onChipKeyDown}
        onPointerEnter={onIntent}
        onFocus={onIntent}
        className={chipClasses(active)}
      >
        {active && <span className="sr-only">{name}:</span>}
        {active && ' '}
        {label}
      </button>
      {/* A static, zero-size wrapper: absolutely positioned panels still anchor
          to the chip. It comes right after the chip so Tab from an open chip
          reaches the options before the remove button. It takes focus (but no
          Tab stop) on a click on empty panel space, such as the title, so focus
          stays inside rather than dropping to the page, where Escape would no
          longer reach the filter bar and the panel could not be closed by key. */}
      {expanded && (
        <div ref={panelRef} id={panelId} tabIndex={-1} className="outline-none">
          {children}
        </div>
      )}
      {active && onClear !== undefined && (
        <button
          type="button"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={() => {
            // This button unmounts once the filter is gone; keep focus on the chip.
            chipRef.current?.focus()
            onClear()
          }}
          className="rounded p-1 text-neutral-2 hover:bg-neutral-2/10 hover:text-neutral-1"
        >
          <CloseIcon className="size-4" />
        </button>
      )}
    </div>
  )
}

interface FilterOptionProps {
  selected: boolean
  onSelect: () => void
  /** Extra classes, e.g. a taller row for options with an avatar. */
  className?: string
  children: ReactNode
}

/**
 * Toggle button inside a filter panel. The selected option is bold and
 * pressed, so the current filter is visible and announced at a glance.
 */
export function FilterOption({ selected, onSelect, className = '', children }: FilterOptionProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`flex w-full items-center gap-2 px-4 py-1 text-left text-body-m text-neutral-1 hover:bg-neutral-2/10 ${
        selected ? 'font-semibold' : ''
      } ${className}`}
    >
      {children}
    </button>
  )
}
