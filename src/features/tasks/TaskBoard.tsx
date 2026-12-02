import { TaskCard } from '@/features/tasks/TaskCard'
import { taskCountLabel, twoDigits } from '@/features/tasks/task-display'
import type { BoardColumn } from '@/features/tasks/types'

export function TaskBoard({ columns }: { columns: BoardColumn[] }) {
  return (
    <div className="flex min-h-0 flex-1 snap-x snap-mandatory gap-4 overflow-x-auto lg:snap-none lg:gap-8">
      {columns.map(({ status, title, tasks }) => (
        <section
          key={status}
          aria-label={title}
          className="flex w-85 shrink-0 snap-start flex-col gap-4 lg:w-87"
        >
          <h2 className="text-body-l font-semibold text-neutral-1">
            {title} <span aria-hidden="true">({twoDigits(tasks.length)})</span>
            <span className="sr-only">, {taskCountLabel(tasks.length)}</span>
          </h2>
          {tasks.length === 0 ? (
            <p className="rounded-lg border border-dashed border-neutral-3 p-4 text-center text-body-m text-neutral-2">
              No tasks
            </p>
          ) : (
            // role="list" restores list semantics Safari drops when list-style is none.
            <ul role="list" className="flex min-h-0 flex-col gap-4 overflow-y-auto">
              {tasks.map((task) => (
                <li key={task.id}>
                  <TaskCard task={task} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
