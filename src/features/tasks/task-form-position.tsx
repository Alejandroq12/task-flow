import { MAX_POSITION } from '@/features/tasks/task-form-values'

/** The position input shown when editing: a whole number from 0 up. */
export function PositionField({
  id,
  value,
  onChange,
  describedBy,
  className,
}: {
  /** Id of the input, so the form can move focus to it. */
  id: string
  /** Raw text of the input; validated by the form. */
  value: string
  onChange: (position: string) => void
  /** Id of the field's validation message while it is shown; marks it invalid. */
  describedBy?: string
  /** Tailwind order classes placing the field in the form's layout. */
  className: string
}) {
  return (
    <label
      className={`flex w-full items-center gap-2 rounded bg-neutral-2/10 px-4 py-1 text-body-m font-semibold text-neutral-1 lg:w-auto ${className}`}
    >
      Position
      <input
        id={id}
        type="number"
        // Whole, non-negative numbers only: a digits-only keypad on phones.
        inputMode="numeric"
        min="0"
        max={MAX_POSITION}
        step="1"
        aria-required="true"
        aria-invalid={describedBy === undefined ? undefined : true}
        aria-describedby={describedBy}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
        }}
        className="w-16 bg-transparent text-body-m font-normal text-neutral-1 aria-invalid:text-primary-4"
      />
    </label>
  )
}
