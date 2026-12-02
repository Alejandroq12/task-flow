import { useId, type ReactNode } from 'react'

const chipClasses = (active: boolean) =>
  `flex items-center gap-2 rounded px-4 py-1 text-body-m whitespace-nowrap ${
    active ? 'bg-neutral-2/10 font-semibold text-neutral-1' : 'text-neutral-2'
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
  /** Popup content, rendered only while the chip is expanded. */
  children: ReactNode
}

/** A filter-bar button that discloses its options panel right below it. */
export function FilterChip({
  name,
  label,
  active,
  popup,
  expanded,
  onToggle,
  children,
}: FilterChipProps) {
  const panelId = useId()
  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup={popup}
        aria-expanded={expanded}
        aria-controls={expanded ? panelId : undefined}
        onClick={onToggle}
        className={chipClasses(active)}
      >
        {active && <span className="sr-only">{name}: </span>}
        {label}
      </button>
      {/* A static wrapper: absolutely positioned panels still anchor to the chip. */}
      {expanded && <div id={panelId}>{children}</div>}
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
