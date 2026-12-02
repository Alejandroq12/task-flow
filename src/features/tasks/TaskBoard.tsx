import { useId, useState } from 'react'
import { CaretDownIcon } from '@/features/tasks/icons'
import { TaskCard } from '@/features/tasks/TaskCard'
import { pendingScrollTarget } from '@/features/tasks/scroll-request'
import { taskCountLabel, twoDigits } from '@/features/tasks/task-display'
import type { BoardColumn } from '@/features/tasks/types'

function BoardLane({ column: { title, tasks } }: { column: BoardColumn }) {
  const [expanded, setExpanded] = useState(true)
  const contentId = useId()
  // A task just created into a collapsed column would stay hidden: open the
  // column so its card can mount and scroll itself into view.
  const target = pendingScrollTarget()
  if (!expanded && target !== null && tasks.some((task) => task.id === target)) {
    setExpanded(true)
  }
  return (
    <section aria-label={title} className="flex w-85 shrink-0 snap-start flex-col gap-4 lg:w-87">
      <h2 className="text-body-l font-semibold text-neutral-1">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={expanded ? contentId : undefined}
          onClick={() => {
            setExpanded((current) => !current)
          }}
          className="flex items-center gap-2 rounded text-left"
        >
          <CaretDownIcon
            className={`size-6 text-neutral-2 transition-transform ${expanded ? '' : '-rotate-90'}`}
          />
          {title} <span aria-hidden="true">({twoDigits(tasks.length)})</span>
          <span className="sr-only">, {taskCountLabel(tasks.length)}</span>
        </button>
      </h2>
      {expanded &&
        (tasks.length === 0 ? (
          <p
            id={contentId}
            className="rounded-lg border border-dashed border-neutral-3 p-4 text-center text-body-m text-neutral-2"
          >
            No tasks
          </p>
        ) : (
          // role="list" restores list semantics Safari drops when list-style is none.
          <ul id={contentId} role="list" className="flex min-h-0 flex-col gap-4 overflow-y-auto">
            {tasks.map((task) => (
              <li key={task.id}>
                <TaskCard task={task} />
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}

export function TaskBoard({ columns }: { columns: BoardColumn[] }) {
  return (
    <div className="flex min-h-0 flex-1 snap-x snap-mandatory gap-4 overflow-x-auto lg:snap-none lg:gap-8">
      {columns.map((column) => (
        <BoardLane key={column.status} column={column} />
      ))}
    </div>
  )
}
