import { memo, useEffect, useId, useRef } from 'react'
import { AlarmIcon } from '@/features/tasks/icons'
import {
  dueHint,
  pointsLabel,
  TAG_META,
  tagToneClasses,
  taskDueInfo,
  type DueTone,
} from '@/features/tasks/task-display'
import { TaskActions } from '@/features/tasks/TaskActions'
import { AssigneeAvatar } from '@/features/tasks/AssigneeAvatar'
import { consumeScrollRequest } from '@/features/tasks/scroll-request'
import { useToday } from '@/features/tasks/use-today'
import type { ApiTask } from '@/features/tasks/types'

const toneChip: Record<DueTone, string> = {
  primary: 'bg-primary-4/10 text-primary-4',
  tertiary: 'bg-tertiary-4/10 text-tertiary-4',
  secondary: 'bg-secondary-4/10 text-secondary-4',
}

// Memoized: the task query shares unchanged task objects between refetches,
// so only cards whose task actually changed re-render.
export const TaskCard = memo(function TaskCard({ task }: { task: ApiTask }) {
  // Read through the shared day clock so a card left open past midnight
  // updates its label even though memo skips its other re-renders.
  const today = useToday()
  const due = taskDueInfo(task, new Date(today))
  const hint = dueHint(due)
  const cardRef = useRef<HTMLElement>(null)
  const headingId = useId()

  // Bring a just-created task into view once its card renders.
  useEffect(() => {
    if (consumeScrollRequest(task.id)) {
      cardRef.current?.scrollIntoView({ block: 'center' })
    }
  }, [task.id])

  return (
    // Named by its heading, so moving between articles announces the task.
    <article
      ref={cardRef}
      aria-labelledby={headingId}
      className="flex animate-card-in flex-col gap-4 rounded-lg bg-neutral-4 p-4"
    >
      <div className="flex h-8 items-center gap-2">
        <h3
          id={headingId}
          title={task.name}
          className="min-w-0 flex-1 truncate text-body-l font-semibold text-neutral-1"
        >
          {task.name}
        </h3>
        <TaskActions task={task} />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-body-m font-semibold text-neutral-1">
          {pointsLabel(task.pointEstimate)}
        </span>
        <span
          className={`flex items-center gap-2 rounded px-4 py-1 text-body-m font-semibold ${toneChip[due.tone]}`}
        >
          <AlarmIcon className="size-6" />
          <span className="sr-only">Due </span>
          <time dateTime={task.dueDate}>{due.label}</time>
          {hint !== null && <span className="sr-only"> ({hint})</span>}
        </span>
      </div>
      {task.tags.length > 0 && (
        <ul aria-label="Tags" className="flex flex-wrap gap-2">
          {task.tags.map((tag) => (
            <li
              key={tag}
              className={`rounded px-4 py-1 text-body-m font-semibold whitespace-nowrap ${tagToneClasses[TAG_META[tag].tone]}`}
            >
              {TAG_META[tag].label}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center">
        <AssigneeAvatar
          avatar={task.assignee?.avatar}
          alt={task.assignee ? `Assigned to ${task.assignee.fullName}` : 'Unassigned'}
        />
      </div>
    </article>
  )
})
