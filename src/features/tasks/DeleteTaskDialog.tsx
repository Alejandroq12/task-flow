import { useId } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { graphqlClient } from '@/lib/graphql-client'
import { DeleteTaskDocument, updateCachedTasks } from '@/features/tasks/queries'
import { saveErrorHint, useTaskMutation } from '@/features/tasks/use-task-mutation'
import { useDialogFocus } from '@/components/ui/use-dialog-focus'
import { useUnloadGuard } from '@/features/tasks/task-form-unload-guard'
import type { ApiTask } from '@/features/tasks/types'
import type { DeleteTaskInput } from '@/graphql/generated/graphql'

export function DeleteTaskDialog({ task, onClose }: { task: ApiTask; onClose: () => void }) {
  const queryClient = useQueryClient()
  const deleteTask = useTaskMutation({
    mutationFn: (input: DeleteTaskInput) => graphqlClient.request(DeleteTaskDocument, { input }),
    successMessage: `Task “${task.name}” deleted.`,
    errorMessage: `The task “${task.name}” could not be deleted.`,
    onClose,
    // Drop the card from every cached list right away instead of leaving it
    // on the board until the refetch lands.
    onSuccess: ({ deleteTask: { id } }) => {
      updateCachedTasks(queryClient, (tasks) => tasks.filter((t) => t.id !== id))
    },
  })

  const isPending = deleteTask.isPending
  // A delete waiting for the connection lives only in this tab; reloading or
  // closing it would silently drop the delete the user asked for.
  useUnloadGuard(isPending)

  const dismiss = () => {
    if (!isPending) onClose()
  }

  const { containerRef, trapFocus } = useDialogFocus(dismiss)
  const descriptionId = useId()

  return (
    <div
      ref={containerRef}
      onKeyDown={trapFocus}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={dismiss}
        className="absolute inset-0 bg-neutral-5/75"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Delete task"
        aria-describedby={descriptionId}
        aria-busy={isPending}
        className="relative flex w-90 max-w-full flex-col gap-6 bg-neutral-3 p-6 shadow-depth-4"
      >
        <p id={descriptionId} className="w-full text-body-m text-neutral-1">
          Delete Task?
          <span className="sr-only"> “{task.name}” will be removed permanently.</span>
        </p>
        {deleteTask.isError && (
          <div
            role="alert"
            className="w-full rounded bg-primary-4/10 px-4 py-2 text-body-m text-primary-4"
          >
            The task could not be deleted. {saveErrorHint(deleteTask.error)}
          </div>
        )}
        <div className="flex items-center justify-end">
          {/* aria-disabled rather than disabled on both buttons: a disabled
              button drops focus to <body>, outside the dialog and its focus trap. */}
          <button
            autoFocus
            type="button"
            aria-disabled={isPending}
            onClick={dismiss}
            className="rounded-full px-4 py-2 text-body-s leading-5 font-bold text-neutral-1 aria-disabled:text-neutral-2"
          >
            Go back
          </button>
          <button
            type="button"
            aria-disabled={isPending}
            onClick={() => {
              if (!isPending) deleteTask.mutate({ id: task.id })
            }}
            className="rounded-full px-4 py-2 text-body-s leading-5 font-bold text-neutral-1 aria-disabled:text-neutral-2"
          >
            {/* Offline, the mutation waits for the connection instead of failing. */}
            {deleteTask.isPaused ? 'Waiting for connection…' : isPending ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  )
}
