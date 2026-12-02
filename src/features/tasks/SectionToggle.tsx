import { CaretDownIcon } from '@/features/tasks/icons'
import { taskCountLabel, twoDigits } from '@/features/tasks/task-display'

interface SectionToggleProps {
  /** Status name shown as the heading text. */
  title: string
  /** Number of tasks in the section, shown padded and spoken in full. */
  count: number
  expanded: boolean
  onToggle: () => void
  /** Id of the element the toggle shows and hides; referenced only while it is rendered. */
  controls?: string
  /** Colour classes for the padded count. */
  countClassName?: string
}

/**
 * The heading of a status section in the board or list view: a disclosure
 * button with a caret, the status name, and its task count, which stays
 * visible (and spoken) while the section is collapsed.
 */
export function SectionToggle({
  title,
  count,
  expanded,
  onToggle,
  controls,
  countClassName = '',
}: SectionToggleProps) {
  return (
    <h2 className="text-body-l font-semibold text-neutral-1">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? controls : undefined}
        onClick={onToggle}
        className="flex items-center gap-2 rounded text-left"
      >
        <CaretDownIcon
          className={`size-6 text-neutral-2 transition-transform ${expanded ? '' : '-rotate-90'}`}
        />
        {title}
        {/* The leading space keeps "Title (02)" apart in copied text; flex gap spaces it visually. */}
        <span aria-hidden="true" className={countClassName}>
          {' '}
          ({twoDigits(count)})
        </span>
        <span className="sr-only">, {taskCountLabel(count)}</span>
      </button>
    </h2>
  )
}
