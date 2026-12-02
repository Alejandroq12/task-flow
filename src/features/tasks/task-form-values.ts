import { formatDueDay, parseIsoDay } from '@/lib/date'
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
    issues.push({ field: 'name', message: 'A task name is required.' })
  }
  if (values.estimate === null) {
    issues.push({ field: 'estimate', message: 'An estimate is required.' })
  }
  if (values.dueDate === '') {
    issues.push({ field: 'dueDate', message: 'A due date is required.' })
  } else if (parseIsoDay(values.dueDate) === null) {
    // The picker only yields real days, but a caller's initial value is not
    // checked, and turning a malformed day into an ISO date would throw.
    issues.push({ field: 'dueDate', message: 'Choose a valid due date.' })
  }
  if (checkPosition && !isValidPosition(values.position)) {
    issues.push({
      field: 'position',
      message: `Position must be a whole number from ${POSITION_RANGE}.`,
    })
  }
  return issues
}

/**
 * A YYYY-MM-DD day as the due date trigger shows it, e.g. "Jan. 5 2026" or
 * "May 5 2026". A malformed day is returned unchanged rather than as "Invalid Date".
 */
export function formatDue(iso: string): string {
  const date = parseIsoDay(iso)
  return date === null ? iso : formatDueDay(date)
}

/** Whether two position inputs hold the same number, e.g. "7" and "07". */
function samePosition(a: string, b: string): boolean {
  if (a.trim() === b.trim()) return true
  // Number('') is 0, so a blank input never equals a real position.
  return a.trim() !== '' && b.trim() !== '' && Number(a) === Number(b)
}

/**
 * Whether closing the form would throw away edits. Whitespace around the title,
 * the order of tags and how a position is written ("07" for 7) do not count as
 * changes, matching what a save would send.
 */
export function hasUnsavedChanges(initial: TaskFormValues, current: TaskFormValues): boolean {
  return (
    current.name.trim() !== initial.name.trim() ||
    current.estimate !== initial.estimate ||
    current.assigneeId !== initial.assigneeId ||
    current.dueDate !== initial.dueDate ||
    current.status !== initial.status ||
    !samePosition(current.position, initial.position) ||
    current.tags.length !== initial.tags.length ||
    current.tags.some((tag) => !initial.tags.includes(tag))
  )
}
