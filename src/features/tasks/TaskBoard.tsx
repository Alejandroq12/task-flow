import { useId } from 'react'
import { SectionToggle } from '@/features/tasks/SectionToggle'
import { TaskCard } from '@/features/tasks/TaskCard'
import { TaskDialogsProvider } from '@/features/tasks/TaskDialogs'
import { useSectionExpanded } from '@/features/tasks/section-collapse'
import type { BoardColumn } from '@/features/tasks/types'

function BoardLane({ column: { status, title, tasks } }: { column: BoardColumn }) {
  const [expanded, toggle] = useSectionExpanded(status, tasks)
  const contentId = useId()
  return (
    // A collapsed column narrows to its heading, giving the others the room.
    <section
      aria-label={title}
      className={`flex shrink-0 snap-start flex-col gap-4 ${expanded ? 'w-85 lg:w-87' : 'w-max'}`}
    >
      <SectionToggle
        title={title}
        count={tasks.length}
        expanded={expanded}
        controls={contentId}
        onToggle={toggle}
      />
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
    <TaskDialogsProvider>
      <div className="flex min-h-0 flex-1 snap-x snap-mandatory gap-4 overflow-x-auto lg:snap-none lg:gap-8">
        {columns.map((column) => (
          <BoardLane key={column.status} column={column} />
        ))}
      </div>
    </TaskDialogsProvider>
  )
}
