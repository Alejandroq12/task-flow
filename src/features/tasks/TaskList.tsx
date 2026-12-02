import { memo, useRef } from 'react'
import { SectionToggle } from '@/features/tasks/SectionToggle'
import { TaskActions } from '@/features/tasks/TaskActions'
import { TaskDialogsProvider } from '@/features/tasks/TaskDialogs'
import { revealedOutline, useScrollToRequestedTask } from '@/features/tasks/scroll-request'
import { useSectionExpanded } from '@/features/tasks/section-collapse'
import { AssigneeAvatar } from '@/features/tasks/AssigneeAvatar'
import { useToday } from '@/features/tasks/use-today'
import {
  dueHint,
  pointsLabel,
  TAG_META,
  tagToneClasses,
  taskDueInfo,
  twoDigits,
  type DueTone,
} from '@/features/tasks/task-display'
import type { ApiTask, BoardColumn } from '@/features/tasks/types'

const toneBorder: Record<DueTone, string> = {
  primary: 'border-l-primary-4',
  tertiary: 'border-l-tertiary-4',
  secondary: 'border-l-secondary-4',
}

const toneText: Record<DueTone, string> = {
  primary: 'text-primary-3',
  tertiary: 'text-tertiary-4',
  secondary: 'text-secondary-4',
}

const cellBase = 'flex h-14 items-center border border-neutral-3 bg-neutral-4 py-1'
const nameWidth = 'min-w-60 flex-1'
const tagsWidth = 'w-42 shrink-0'
const estimateWidth = 'w-35 shrink-0'
const assigneeWidth = 'w-42 shrink-0'
const dueWidth = 'w-33 shrink-0'
const actionsWidth = 'w-14 shrink-0'

interface ColumnHeader {
  label: string
  className: string
  /** Visual-only prefix, kept out of the spoken header name. */
  marker?: string
  /** Spoken but not shown. */
  hidden?: boolean
}

const HEADERS: readonly ColumnHeader[] = [
  // The "#" heads the row numbers; read aloud it would only say "number sign".
  { label: 'Task Name', marker: '#', className: `${nameWidth} rounded-l px-4` },
  { label: 'Task Tags', className: `${tagsWidth} px-4` },
  { label: 'Estimate', className: `${estimateWidth} px-4` },
  { label: 'Task Assign Name', className: `${assigneeWidth} px-4` },
  { label: 'Due Date', className: `${dueWidth} px-4` },
  { label: 'Actions', className: `${actionsWidth} rounded-r`, hidden: true },
]

const titleCase = (label: string) => label.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())

interface TaskRowProps {
  task: ApiTask
  index: number
  /** Start of the current local day (see useToday), compared with the due date. */
  today: number
}

// Memoized like TaskCard: the task query shares unchanged task objects between
// refetches, so a change to one task re-renders only its own row.
const TaskRow = memo(function TaskRow({ task, index, today }: TaskRowProps) {
  const due = taskDueInfo(task, new Date(today))
  const hint = dueHint(due)
  const [firstTag, ...otherTags] = task.tags
  const otherTagLabels = otherTags.map((tag) => TAG_META[tag].label).join(', ')
  const rowRef = useRef<HTMLDivElement>(null)

  useScrollToRequestedTask(task.id, rowRef)

  return (
    <div ref={rowRef} role="row" className={`flex ${revealedOutline}`}>
      <div
        role="rowheader"
        className={`${cellBase} ${nameWidth} gap-2 border-l-4 pr-4 pl-9 ${toneBorder[due.tone]}`}
      >
        <span aria-hidden="true" className="text-body-m text-neutral-1">
          {twoDigits(index + 1)}
        </span>
        <span title={task.name} className="min-w-0 flex-1 truncate text-body-m text-neutral-1">
          {task.name}
        </span>
      </div>
      <div role="cell" className={`${cellBase} ${tagsWidth} gap-2 pr-4 pl-2`}>
        {firstTag !== undefined && (
          <span
            className={`rounded px-4 py-1 text-body-m font-semibold whitespace-nowrap ${tagToneClasses[TAG_META[firstTag].tone]}`}
          >
            {TAG_META[firstTag].label}
          </span>
        )}
        {otherTags.length > 0 && (
          <span
            title={otherTagLabels}
            className="rounded bg-neutral-2/10 px-4 py-1 text-body-m font-semibold text-neutral-1"
          >
            +{otherTags.length}
            <span className="sr-only"> more: {otherTagLabels}</span>
          </span>
        )}
      </div>
      <div role="cell" className={`${cellBase} ${estimateWidth} pr-4 pl-2`}>
        <span className="text-body-m text-neutral-1">{pointsLabel(task.pointEstimate)}</span>
      </div>
      <div role="cell" className={`${cellBase} ${assigneeWidth} gap-2 pr-4 pl-2`}>
        <AssigneeAvatar avatar={task.assignee?.avatar} alt="" />
        <span
          title={task.assignee?.fullName}
          className={`truncate text-body-m ${task.assignee === null ? 'text-neutral-2' : 'text-neutral-1'}`}
        >
          {task.assignee?.fullName ?? 'Unassigned'}
        </span>
      </div>
      <div role="cell" className={`${cellBase} ${dueWidth} pr-4 pl-2`}>
        <span className={`text-body-m ${toneText[due.tone]}`}>
          <time dateTime={task.dueDate}>{titleCase(due.label)}</time>
          {hint !== null && <span className="sr-only"> ({hint})</span>}
        </span>
      </div>
      <div role="cell" className={`${cellBase} ${actionsWidth} justify-center`}>
        <TaskActions task={task} />
      </div>
    </div>
  )
})

function TaskGroup({ column, today }: { column: BoardColumn; today: number }) {
  const [expanded, toggle] = useSectionExpanded(column.status, column.tasks)
  return (
    <div role="rowgroup" aria-label={column.title} className="flex flex-col">
      <div role="row" className="flex">
        <div
          role="cell"
          aria-colspan={HEADERS.length}
          className="flex h-14 flex-1 items-center gap-2 rounded-t border border-neutral-3 bg-neutral-4 px-4 py-1"
        >
          <SectionToggle
            title={column.title}
            count={column.tasks.length}
            expanded={expanded}
            countClassName="text-neutral-2"
            onToggle={toggle}
          />
        </div>
      </div>
      {expanded &&
        column.tasks.map((task, index) => (
          <TaskRow key={task.id} task={task} index={index} today={today} />
        ))}
      {expanded && column.tasks.length === 0 && (
        <div role="row" className="flex">
          <div
            role="cell"
            aria-colspan={HEADERS.length}
            className={`${cellBase} flex-1 px-9 text-body-m text-neutral-2`}
          >
            No tasks
          </div>
        </div>
      )}
    </div>
  )
}

export function TaskList({ columns }: { columns: BoardColumn[] }) {
  // One reference day for every row, refreshed when the date changes so a
  // list left open past midnight does not keep yesterday's labels.
  const today = useToday()
  return (
    <TaskDialogsProvider>
      <div className="min-h-0 flex-1 overflow-auto">
        <div role="table" aria-label="Tasks" className="flex min-w-239 flex-col gap-4">
          {/* Sticky so the column names stay in view while scrolling long groups.
              z-10 lifts it over the rows; open option menus (z-20) still overlay it. */}
          <div role="row" className="sticky top-0 z-10 flex">
            {HEADERS.map((header) => (
              <div
                key={header.label}
                role="columnheader"
                className={`${cellBase} ${header.className} text-body-m text-neutral-1`}
              >
                {/* whitespace-pre: the cell is a flex box, which drops a trailing space. */}
                {header.marker !== undefined && (
                  <span aria-hidden="true" className="whitespace-pre">
                    {header.marker}{' '}
                  </span>
                )}
                {header.hidden === true ? (
                  <span className="sr-only">{header.label}</span>
                ) : (
                  header.label
                )}
              </div>
            ))}
          </div>
          {columns.map((column) => (
            <TaskGroup key={column.status} column={column} today={today} />
          ))}
        </div>
      </div>
    </TaskDialogsProvider>
  )
}
