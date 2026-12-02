import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { graphqlClient } from '@/lib/graphql-client'
import { useFragment as readFragment } from '@/graphql/generated'
import {
  patchCachedTask,
  TaskFieldsFragment,
  UpdateTaskDocument,
  updateCachedTasks,
  usersQueryOptions,
} from '@/features/tasks/queries'
import { dueDateToIso } from '@/features/tasks/task-display'
import { TaskForm } from '@/features/tasks/TaskForm'
import { saveErrorHint, useTaskMutation } from '@/features/tasks/use-task-mutation'
import type { ApiTask } from '@/features/tasks/types'
import type { TaskFormSubmitValues } from '@/features/tasks/task-form-values'
import type { UpdateTaskInput, UsersQuery } from '@/graphql/generated/graphql'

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

type TaskChanges = Omit<UpdateTaskInput, 'id'>

/** Whether two tag lists hold the same tags, in any order. */
function sameTags(a: readonly string[], b: readonly string[]): boolean {
  const tags = new Set(b)
  return a.length === b.length && a.every((tag) => tags.has(tag))
}

/**
 * The fields the user changed, compared with the task as the dialog opened.
 * Untouched fields are left out of the update, so a change someone else made
 * to them meanwhile is not overwritten with the values the form started from.
 */
function changedFields(task: ApiTask, values: TaskFormSubmitValues): TaskChanges {
  const changes: TaskChanges = {}
  const name = values.name.trim()
  if (name !== task.name) changes.name = name
  if (values.estimate !== task.pointEstimate) changes.pointEstimate = values.estimate
  if (values.assigneeId !== (task.assignee?.id ?? null)) changes.assigneeId = values.assigneeId
  if (values.dueDate !== calendarDayOf(task.dueDate)) {
    changes.dueDate = dueDateToIso(values.dueDate)
  }
  if (values.status !== task.status) changes.status = values.status
  const position = Number(values.position)
  if (position !== task.position) changes.position = position
  if (!sameTags(values.tags, task.tags)) changes.tags = values.tags
  return changes
}

/**
 * The cached task fields an update stands for, to show before the server
 * answers. The new assignee's name and avatar come from the cached user list
 * (the assignee picker loaded it); an assignee missing from it is left as is
 * until the server's answer fills it in.
 */
function previewOf(changes: TaskChanges, users: UsersQuery['users'] | undefined): Partial<ApiTask> {
  const preview: Partial<ApiTask> = {}
  if (changes.name != null) preview.name = changes.name
  if (changes.pointEstimate != null) preview.pointEstimate = changes.pointEstimate
  if (changes.dueDate != null) preview.dueDate = changes.dueDate
  if (changes.status != null) preview.status = changes.status
  if (changes.position != null) preview.position = changes.position
  if (changes.tags != null) preview.tags = changes.tags
  if (changes.assigneeId === null) preview.assignee = null
  else if (changes.assigneeId !== undefined) {
    const assignee = users?.find((user) => user.id === changes.assigneeId)
    if (assignee !== undefined) preview.assignee = assignee
  }
  return preview
}

export function EditTaskModal({ task, onClose }: { task: ApiTask; onClose: () => void }) {
  // TaskForm keeps the values it opened with even if a refetch changes the
  // task behind it, so changes are worked out against the same snapshot.
  const [openedTask] = useState(task)
  const queryClient = useQueryClient()
  const updateTask = useTaskMutation({
    mutationFn: (input: UpdateTaskInput) => graphqlClient.request(UpdateTaskDocument, { input }),
    // Named after the title being saved, which may differ from the old one.
    successMessage: ({ name }) => `Task “${name ?? task.name}” updated.`,
    errorMessage: ({ name }) => `The task “${name ?? task.name}” could not be updated.`,
    onClose,
    // The card shows the edit while it saves (or waits for the connection);
    // a failed save puts the replaced values back.
    optimisticUpdate: ({ id, ...changes }) => {
      const users = queryClient.getQueryData(usersQueryOptions.queryKey)?.users
      const replaced = patchCachedTask(queryClient, id, previewOf(changes, users))
      return () => {
        patchCachedTask(queryClient, id, replaced)
      }
    },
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

  return (
    <TaskForm
      ariaLabel="Edit task"
      submitLabel="Update"
      // Offline, the mutation waits for the connection instead of failing.
      pendingLabel={updateTask.isPaused ? 'Waiting for connection…' : 'Updating…'}
      errorMessage={`The task could not be updated. ${saveErrorHint(updateTask.error)}`}
      showStatus
      showPosition
      initialValues={{
        name: openedTask.name,
        estimate: openedTask.pointEstimate,
        assigneeId: openedTask.assignee?.id ?? null,
        tags: [...openedTask.tags],
        dueDate: calendarDayOf(openedTask.dueDate),
        status: openedTask.status,
        position: String(openedTask.position),
      }}
      isPending={updateTask.isPending}
      isError={updateTask.isError}
      onSubmit={(values) => {
        const changes = changedFields(openedTask, values)
        // Nothing to save: close without a request or a misleading "updated" toast.
        if (Object.keys(changes).length === 0) {
          onClose()
          return
        }
        updateTask.mutate({ id: openedTask.id, ...changes })
      }}
      onClose={onClose}
    />
  )
}
