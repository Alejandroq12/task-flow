import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNotify } from '@/components/ui/notifications-context'
import { taskKeys } from '@/features/tasks/queries'

export interface TaskMutationOptions<TData, TInput> {
  /** Sends the GraphQL mutation for one task. */
  mutationFn: (input: TInput) => Promise<TData>
  /** Toast shown when the mutation succeeds. */
  successMessage: string
  /** Toast shown when the mutation fails; the caller renders any inline error. */
  errorMessage: string
  /** Closes the modal or dialog that triggered the mutation. */
  onClose: () => void
  /** Runs once every task list has refetched after a success. */
  onRefetched?: (data: TData) => void
}

/**
 * Shared success/error handling for the create, update and delete task
 * mutations: notify the user, close the form, and refetch every task list.
 */
export function useTaskMutation<TData, TInput>({
  mutationFn,
  successMessage,
  errorMessage,
  onClose,
  onRefetched,
}: TaskMutationOptions<TData, TInput>) {
  const queryClient = useQueryClient()
  const notify = useNotify()

  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      notify(successMessage, 'success')
      onClose()
      void queryClient.invalidateQueries({ queryKey: taskKeys.all }).then(() => {
        onRefetched?.(data)
      })
    },
    onError: () => {
      notify(errorMessage, 'error')
    },
  })
}
