import { useEffect, useRef, useState } from 'react'
import { CaretDownIcon } from '@/features/tasks/icons'
import { TaskActions } from '@/features/tasks/TaskActions'
import { consumeScrollRequest, pendingScrollTarget } from '@/features/tasks/scroll-request'
import { AssigneeAvatar } from '@/features/tasks/AssigneeAvatar'
import { useToday } from '@/features/tasks/use-today'
import {
  dueHint,
  pointsLabel,
  TAG_META,
  tagToneClasses,
  taskCountLabel,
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

const HEADERS = [
  { label: '# Task Name', className: `${nameWidth} rounded-l px-4` },
  { label: 'Task Tags', className: `${tagsWidth} px-4` },
  { label: 'Estimate', className: `${estimateWidth} px-4` },
  { label: 'Task Assign Name', className: `${assigneeWidth} px-4` },
  { label: 'Due Date', className: `${dueWidth} px-4` },
  { label: 'Actions', className: `${actionsWidth} rounded-r`, hidden: true },
]

const titleCase = (label: string) => label.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())

function TaskRow({ task, index, now }: { task: ApiTask; index: number; now: Date }) {
  const due = taskDueInfo(task, now)
  const hint = dueHint(due)
  const [firstTag, ...otherTags] = task.tags
  const otherTagLabels = otherTags.map((tag) => TAG_META[tag].label).join(', ')
  const rowRef = useRef<HTMLDivElement>(null)

  // Bring a just-created task into view once its row renders, as the board does.
  useEffect(() => {
    if (consumeScrollRequest(task.id)) {
      rowRef.current?.scrollIntoView({ block: 'center', inline: 'nearest' })
    }
  }, [task.id])

  return (
    <div ref={rowRef} role="row" className="flex">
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
}

function TaskGroup({ column, now }: { column: BoardColumn; now: Date }) {
  const [expanded, setExpanded] = useState(true)
  // A task just created into a collapsed group would stay hidden: open the
  // group so its row can mount and scroll itself into view.
  const target = pendingScrollTarget()
  if (!expanded && target !== null && column.tasks.some((task) => task.id === target)) {
    setExpanded(true)
  }
  return (
    <div role="rowgroup" aria-label={column.title} className="flex flex-col">
      <div role="row" className="flex">
        <div
          role="cell"
          aria-colspan={HEADERS.length}
          className="flex h-14 flex-1 items-center gap-2 rounded-t border border-neutral-3 bg-neutral-4 px-4 py-1"
        >
          <h2 className="text-body-l font-semibold text-neutral-1">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => {
                setExpanded((current) => !current)
              }}
              className="flex items-center gap-2 rounded text-left"
            >
              <CaretDownIcon
                className={`size-6 text-neutral-2 transition-transform ${expanded ? '' : '-rotate-90'}`}
              />
              {column.title}
              <span aria-hidden="true" className="text-neutral-2">
                ({twoDigits(column.tasks.length)})
              </span>
              <span className="sr-only">, {taskCountLabel(column.tasks.length)}</span>
            </button>
          </h2>
        </div>
      </div>
      {expanded &&
        column.tasks.map((task, index) => (
          <TaskRow key={task.id} task={task} index={index} now={now} />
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
  const now = new Date(useToday())
  return (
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
              {header.hidden === true ? (
                <span className="sr-only">{header.label}</span>
              ) : (
                header.label
              )}
            </div>
          ))}
        </div>
        {columns.map((column) => (
          <TaskGroup key={column.status} column={column} now={now} />
        ))}
      </div>
    </div>
  )
}
