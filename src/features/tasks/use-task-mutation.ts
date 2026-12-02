import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNotify } from '@/components/ui/notifications-context'
import { taskKeys } from '@/features/tasks/queries'

export interface TaskMutationOptions<TData, TInput> {
  /** Sends the GraphQL mutation for one task. */
  mutationFn: (input: TInput) => Promise<TData>
  /** Toast shown when the mutation succeeds. */
  successMessage: string
  /** Bell notification on failure (errors never toast); the caller renders any inline error. */
  errorMessage: string
  /** Closes the modal or dialog that triggered the mutation. */
  onClose: () => void
  /** Runs after a success, before the form closes. */
  onSuccess?: (data: TData) => void
}

/**
 * Shared success/error handling for the create, update and delete task
 * mutations: notify the user, close the form on success, and refetch every
 * task list once the mutation settles either way.
 */
export function useTaskMutation<TData, TInput>({
  mutationFn,
  successMessage,
  errorMessage,
  onClose,
  onSuccess,
}: TaskMutationOptions<TData, TInput>) {
  const queryClient = useQueryClient()
  const notify = useNotify()

  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      onSuccess?.(data)
      notify(successMessage, 'success')
      onClose()
    },
    onError: () => {
      notify(errorMessage, 'error')
    },
    // Refetch after a failure too: a request that timed out or lost its
    // response may still have been applied, and the board must not hide it.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all })
    },
  })
}
