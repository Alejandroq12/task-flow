import type { PointEstimate, Status, TaskTag } from '@/graphql/generated/graphql'
import type { ApiTask, BoardColumn } from '@/features/tasks/types'

type TagTone = 'secondary' | 'tertiary' | 'neutral'

export const STATUS_COLUMNS: readonly { status: Status; title: string }[] = [
  { status: 'BACKLOG', title: 'Backlog' },
  { status: 'TODO', title: 'To Do' },
  { status: 'IN_PROGRESS', title: 'In Progress' },
  { status: 'DONE', title: 'Done' },
  { status: 'CANCELLED', title: 'Cancelled' },
]

const STATUS_TITLES = Object.fromEntries(
  STATUS_COLUMNS.map(({ status, title }) => [status, title]),
) as Record<Status, string>

/** Human-readable column title for a status, e.g. IN_PROGRESS → "In Progress". */
export const statusTitle = (status: Status) => STATUS_TITLES[status]

/**
 * Splits tasks into one column per status, in board order, sorting each column
 * by its stored position and then by creation time to keep ties stable.
 */
export function groupTasksByStatus(tasks: readonly ApiTask[]): BoardColumn[] {
  return STATUS_COLUMNS.map(({ status, title }) => ({
    status,
    title,
    tasks: tasks
      .filter((task) => task.status === status)
      .toSorted((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt)),
  }))
}

/** Zero-pads a count to two digits, as the design shows column totals and row numbers. */
export const twoDigits = (count: number) => String(count).padStart(2, '0')

/** Spoken form of a task count, e.g. for screen readers next to a padded total. */
export const taskCountLabel = (count: number) =>
  `${String(count)} ${count === 1 ? 'task' : 'tasks'}`

export const POINTS: Record<PointEstimate, number> = {
  ZERO: 0,
  ONE: 1,
  TWO: 2,
  FOUR: 4,
  EIGHT: 8,
}

/** Point estimates in ascending order, for pickers and URL validation. */
export const POINT_ESTIMATES = Object.keys(POINTS) as readonly PointEstimate[]

export function pointsLabel(estimate: PointEstimate): string {
  const points = POINTS[estimate]
  return `${String(points)} ${points === 1 ? 'Point' : 'Points'}`
}

export const TAG_META: Record<TaskTag, { label: string; tone: TagTone }> = {
  IOS: { label: 'IOS', tone: 'secondary' },
  ANDROID: { label: 'ANDROID', tone: 'tertiary' },
  REACT: { label: 'REACT', tone: 'secondary' },
  NODE_JS: { label: 'NODE JS', tone: 'tertiary' },
  RAILS: { label: 'RAILS', tone: 'neutral' },
}

/** Every task tag in display order, for pickers and URL validation. */
export const TASK_TAGS = Object.keys(TAG_META) as readonly TaskTag[]

export type DueTone = 'primary' | 'tertiary' | 'secondary'

export interface DueInfo {
  /** Upper-case display label: TODAY, YESTERDAY or e.g. "6 AUGUST, 2026". */
  label: string
  overdue: boolean
  /** primary = overdue, tertiary = due within two days, secondary = later. */
  tone: DueTone
}

const MS_PER_DAY = 86_400_000

// Built once: toLocaleString with options sets up a new formatter on every
// call, and every card and list row formats its due date on each render.
const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' })

const startOfLocalDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

/**
 * Describes a due date relative to `now` (defaults to the current time), which
 * callers can pass to compare many tasks against the same instant.
 */
export function dueInfo(dueDate: string, now: Date = new Date()): DueInfo {
  const due = new Date(dueDate)
  // A malformed timestamp would otherwise render as "NaN INVALID DATE, NaN".
  if (Number.isNaN(due.getTime())) {
    return { label: 'NO DUE DATE', overdue: false, tone: 'secondary' }
  }
  // Rounding absorbs the 23h/25h days around daylight-saving switches.
  const dayDiff = Math.round((startOfLocalDay(due) - startOfLocalDay(now)) / MS_PER_DAY)
  const overdue = dayDiff < 0
  const tone: DueTone = overdue ? 'primary' : dayDiff <= 2 ? 'tertiary' : 'secondary'
  if (dayDiff === 0) return { label: 'TODAY', overdue, tone }
  if (dayDiff === -1) return { label: 'YESTERDAY', overdue, tone }
  const month = monthName.format(due).toUpperCase()
  return {
    label: `${String(due.getDate())} ${month}, ${String(due.getFullYear())}`,
    overdue,
    tone,
  }
}

/** Statuses whose tasks are finished, so their due date needs no attention. */
const SETTLED_STATUSES: ReadonlySet<Status> = new Set<Status>(['DONE', 'CANCELLED'])

/**
 * `dueInfo` for a task. A done or cancelled task keeps its date label but is
 * never flagged as overdue or due soon: nothing is left to do before it.
 */
export function taskDueInfo(task: Pick<ApiTask, 'dueDate' | 'status'>, now?: Date): DueInfo {
  const info = dueInfo(task.dueDate, now)
  return SETTLED_STATUSES.has(task.status) ? { ...info, overdue: false, tone: 'secondary' } : info
}

/**
 * Words a screen reader should hear after the due label, since the tone is only
 * conveyed by colour: "overdue", "due soon" (within two days), or null.
 */
export const dueHint = ({ overdue, tone }: DueInfo): string | null =>
  overdue ? 'overdue' : tone === 'tertiary' ? 'due soon' : null

export const tagToneClasses: Record<TagTone, string> = {
  secondary: 'bg-secondary-4/10 text-secondary-4',
  tertiary: 'bg-tertiary-4/10 text-tertiary-4',
  neutral: 'bg-neutral-2/10 text-neutral-1',
}

/**
 * Converts a YYYY-MM-DD calendar day to the ISO timestamp the API stores.
 * Noon UTC keeps the same calendar day for every timezone from UTC-12 to UTC+11,
 * so a day picked in one place does not render as the day before elsewhere.
 */
export const dueDateToIso = (day: string) => new Date(`${day}T12:00:00Z`).toISOString()
