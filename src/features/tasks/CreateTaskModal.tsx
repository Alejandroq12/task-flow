import { graphqlClient } from '@/lib/graphql-client'
import { CreateTaskDocument } from '@/features/tasks/queries'
import { dueDateToIso } from '@/features/tasks/task-display'
import { TaskForm } from '@/features/tasks/TaskForm'
import { requestScrollToTask } from '@/features/tasks/scroll-request'
import { saveErrorHint, useTaskMutation } from '@/features/tasks/use-task-mutation'
import type { CreateTaskInput } from '@/graphql/generated/graphql'

export function CreateTaskModal({ onClose }: { onClose: () => void }) {
  const createTask = useTaskMutation({
    mutationFn: (input: CreateTaskInput) => graphqlClient.request(CreateTaskDocument, { input }),
    successMessage: ({ name }) => `Task “${name}” created.`,
    errorMessage: ({ name }) => `The task “${name}” could not be created.`,
    onClose,
    onSuccess: (data) => {
      requestScrollToTask(data.createTask.id)
    },
  })

  return (
    <TaskForm
      ariaLabel="Create task"
      submitLabel="Create"
      // Offline, the mutation waits for the connection instead of failing.
      pendingLabel={createTask.isPaused ? 'Waiting for connection…' : 'Creating…'}
      errorMessage={`The task could not be created. ${saveErrorHint(createTask.error)}`}
      initialValues={{
        name: '',
        estimate: null,
        assigneeId: null,
        tags: [],
        dueDate: '',
        status: 'BACKLOG',
        position: '',
      }}
      isPending={createTask.isPending}
      isError={createTask.isError}
      onSubmit={(values) => {
        createTask.mutate({
          name: values.name.trim(),
          pointEstimate: values.estimate,
          dueDate: dueDateToIso(values.dueDate),
          status: values.status,
          tags: values.tags,
          assigneeId: values.assigneeId,
        })
      }}
      onClose={onClose}
    />
  )
}
