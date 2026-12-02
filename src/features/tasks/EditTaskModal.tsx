import { graphqlClient } from '@/lib/graphql-client'
import { UpdateTaskDocument } from '@/features/tasks/queries'
import { dueDateToIso } from '@/features/tasks/task-display'
import { TaskForm } from '@/features/tasks/TaskForm'
import { useTaskMutation } from '@/features/tasks/use-task-mutation'
import type { ApiTask } from '@/features/tasks/types'
import type { UpdateTaskInput } from '@/graphql/generated/graphql'

export function EditTaskModal({ task, onClose }: { task: ApiTask; onClose: () => void }) {
  const updateTask = useTaskMutation({
    mutationFn: (input: UpdateTaskInput) => graphqlClient.request(UpdateTaskDocument, { input }),
    successMessage: 'Task updated.',
    errorMessage: 'The task could not be updated.',
    onClose,
  })

  const initialDueDate = task.dueDate.slice(0, 10)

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
