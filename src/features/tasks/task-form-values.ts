import type { PointEstimate, Status, TaskTag } from '@/graphql/generated/graphql'

/** Largest value a GraphQL Int (signed 32-bit) can carry. */
export const MAX_POSITION = 2_147_483_647
const POSITION_RANGE = `0 to ${MAX_POSITION.toLocaleString('en-US')}`

/** Draft values edited by TaskForm. */
export interface TaskFormValues {
  name: string
  estimate: PointEstimate | null
  assigneeId: string | null
  tags: TaskTag[]
  /** Calendar day as YYYY-MM-DD, or '' when not chosen yet. */
  dueDate: string
  status: Status
  /** Raw text of the position input; only validated when the form shows it. */
  position: string
}

/** Values handed to `onSubmit`: validated, with the title trimmed. */
export interface TaskFormSubmitValues extends Omit<TaskFormValues, 'estimate'> {
  estimate: PointEstimate
}

/** Fields validation can flag, in the order they appear in the form. */
export type TaskFormField = 'name' | 'estimate' | 'dueDate' | 'position'

export interface TaskFormIssue {
  field: TaskFormField
  message: string
}

function isValidPosition(position: string): boolean {
  if (position.trim() === '') return false
  const value = Number(position)
  return Number.isInteger(value) && value >= 0 && value <= MAX_POSITION
}

/**
 * Problems that block a submit, in form order so the first one is the first
 * field to fix. `checkPosition` is set when the form shows the position input.
 */
export function validateTaskForm(
  values: TaskFormValues,
  { checkPosition }: { checkPosition: boolean },
): TaskFormIssue[] {
  const issues: TaskFormIssue[] = []
  if (values.name.trim() === '') {
    issues.push({ field: 'name', message: 'A task title is required.' })
  }
  if (values.estimate === null) {
    issues.push({ field: 'estimate', message: 'An estimate is required.' })
  }
  if (values.dueDate === '') {
    issues.push({ field: 'dueDate', message: 'A due date is required.' })
  }
  if (checkPosition && !isValidPosition(values.position)) {
    issues.push({
      field: 'position',
      message: `Position must be a whole number from ${POSITION_RANGE}.`,
    })
  }
  return issues
}

/** A YYYY-MM-DD day as the due date trigger shows it, e.g. "Jan. 5 2026" or "May 5 2026". */
export function formatDue(iso: string): string {
  // Noon keeps the day stable in every time zone.
  const date = new Date(`${iso}T12:00:00`)
  const short = date.toLocaleDateString('en-US', { month: 'short' })
  const long = date.toLocaleDateString('en-US', { month: 'long' })
  // Only truncated names take a period: "Jan." but "May", not "May.".
  const month = short === long ? short : `${short}.`
  return `${month} ${String(date.getDate())} ${String(date.getFullYear())}`
}

/**
 * Whether closing the form would throw away edits. Whitespace around the title
 * and the order of tags do not count as changes.
 */
export function hasUnsavedChanges(initial: TaskFormValues, current: TaskFormValues): boolean {
  return (
    current.name.trim() !== initial.name.trim() ||
    current.estimate !== initial.estimate ||
    current.assigneeId !== initial.assigneeId ||
    current.dueDate !== initial.dueDate ||
    current.status !== initial.status ||
    current.position !== initial.position ||
    current.tags.length !== initial.tags.length ||
    current.tags.some((tag) => !initial.tags.includes(tag))
  )
}
