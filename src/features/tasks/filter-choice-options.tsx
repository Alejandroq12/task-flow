import { FilterOption } from '@/features/tasks/filter-chip'

interface FilterChoiceOptionsProps<T extends string> {
  /** Every choice, in the order the panel lists them. */
  options: readonly T[]
  /** The current choice, or null when none is picked. */
  selected: T | null
  /** Visible text of an option. */
  labelOf: (option: T) => string
  /** Picks an option, or null when the selected one is picked again. */
  onSelect: (option: T | null) => void
}

/**
 * Options of a single-choice filter panel (status, estimate, sort order).
 * Picking the selected option again clears the choice.
 */
export function FilterChoiceOptions<T extends string>({
  options,
  selected,
  labelOf,
  onSelect,
}: FilterChoiceOptionsProps<T>) {
  return (
    <>
      {options.map((option) => (
        <FilterOption
          key={option}
          selected={option === selected}
          onSelect={() => {
            onSelect(option === selected ? null : option)
          }}
        >
          {labelOf(option)}
        </FilterOption>
      ))}
    </>
  )
}
