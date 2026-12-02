import { useQueryClient } from '@tanstack/react-query'
import { graphqlClient } from '@/lib/graphql-client'
import { useFragment as readFragment } from '@/graphql/generated'
import {
  TaskFieldsFragment,
  UpdateTaskDocument,
  updateCachedTasks,
} from '@/features/tasks/queries'
import { dueDateToIso } from '@/features/tasks/task-display'
import { TaskForm } from '@/features/tasks/TaskForm'
import { useTaskMutation } from '@/features/tasks/use-task-mutation'
import type { ApiTask } from '@/features/tasks/types'
import type { UpdateTaskInput } from '@/graphql/generated/graphql'

/**
 * The stored due date as the form's YYYY-MM-DD day. Due dates are saved at
 * noon UTC (see `dueDateToIso`), so the UTC day is the one the user picked.
 * A malformed timestamp yields '' so the form asks for a date instead of
 * starting from a broken one.
 */
function calendarDayOf(iso: string): string {
  const time = Date.parse(iso)
  return Number.isNaN(time) ? '' : new Date(time).toISOString().slice(0, 10)
}

export function EditTaskModal({ task, onClose }: { task: ApiTask; onClose: () => void }) {
  const queryClient = useQueryClient()
  const updateTask = useTaskMutation({
    mutationFn: (input: UpdateTaskInput) => graphqlClient.request(UpdateTaskDocument, { input }),
    // Named after the title being saved, which may differ from the old one.
    successMessage: ({ name }) => `Task “${name ?? task.name}” updated.`,
    errorMessage: ({ name }) => `The task “${name ?? task.name}” could not be updated.`,
    onClose,
    // Show the saved values right away; otherwise the card keeps its old
    // values for a moment after the dialog closes, as if the edit was lost.
    // The refetch that follows still re-applies the filters.
    onSuccess: ({ updateTask: saved }) => {
      const fields = readFragment(TaskFieldsFragment, saved)
      updateCachedTasks(queryClient, (tasks) =>
        tasks.map((t) => (t.id === fields.id ? { ...t, ...fields } : t)),
      )
    },
  })

  const initialDueDate = calendarDayOf(task.dueDate)

  return (
    <TaskForm
      ariaLabel="Edit task"
      submitLabel="Update"
      // Offline, the mutation waits for the connection instead of failing.
      pendingLabel={updateTask.isPaused ? 'Waiting for connection…' : 'Updating…'}
      errorMessage="The task could not be updated. Check your connection and try again."
      showStatus
      showPosition
      initialValues={{
        name: task.name,
        estimate: task.pointEstimate,
        assigneeId: task.assignee?.id ?? null,
        tags: [...task.tags],
        dueDate: initialDueDate,
        status: task.status,
        position: String(task.position),
      }}
      isPending={updateTask.isPending}
      isError={updateTask.isError}
      onSubmit={(values) => {
        const name = values.name.trim()
        const position = Number(values.position)
        const unchanged =
          name === task.name &&
          values.estimate === task.pointEstimate &&
          values.assigneeId === (task.assignee?.id ?? null) &&
          values.dueDate === initialDueDate &&
          values.status === task.status &&
          position === task.position &&
          values.tags.length === task.tags.length &&
          values.tags.every((tag) => task.tags.includes(tag))
        // Nothing to save: close without a request or a misleading "updated" toast.
        if (unchanged) {
          onClose()
          return
        }
        updateTask.mutate({
          id: task.id,
          name,
          pointEstimate: values.estimate,
          dueDate: dueDateToIso(values.dueDate),
          status: values.status,
          tags: values.tags,
          assigneeId: values.assigneeId,
          position,
        })
      }}
      onClose={onClose}
    />
  )
}
