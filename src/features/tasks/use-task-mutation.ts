import { useEffect, useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ClientError } from 'graphql-request'
import { useNotify } from '@/components/ui/notifications-context'
import { taskKeys } from '@/features/tasks/queries'

/**
 * A notification text, or a function building it from the mutation input so
 * the message can name the task (the bell history has no other context).
 */
export type TaskMutationMessage<TInput> = string | ((input: TInput) => string)

export interface TaskMutationOptions<TData, TInput> {
  /** Sends the GraphQL mutation for one task. */
  mutationFn: (input: TInput) => Promise<TData>
  /** Toast shown when the mutation succeeds. */
  successMessage: TaskMutationMessage<TInput>
  /** Bell notification on failure (errors never toast); the caller renders any inline error. */
  errorMessage: TaskMutationMessage<TInput>
  /**
   * Closes the modal or dialog that triggered the mutation. Skipped when the
   * mutation finishes after that dialog is gone (closed while the save was
   * queued offline), so a late success does not move focus around.
   */
  onClose: () => void
  /** Runs after a success, before the form closes. */
  onSuccess?: (data: TData) => void
  /**
   * Shows the change in the cached task lists before the server confirms it,
   * and returns how to undo it, which runs if the save fails. Offline, the
   * change shows while the save waits for the connection.
   */
  optimisticUpdate?: (input: TInput) => () => void
}

/**
 * What to suggest after a failed save, for the inline error. Only a request
 * that got no answer points at the connection; when the server answered with
 * an error, blaming the user's connection would send them looking in the
 * wrong place. A 429 means the proxy's per-minute cap on changes was hit, so
 * retrying straight away would fail the same way. A 403 is the proxy refusing
 * an operation its allowlist lacks, which from this app means the open tab
 * runs a bundle older than the deployed server: only a reload fixes that.
 */
export function saveErrorHint(error: Error | null): string {
  if (!(error instanceof ClientError)) return 'Check your connection and try again.'
  switch (error.response.status) {
    case 429:
      return 'Too many changes were sent in a short time. Wait a minute and try again.'
    case 403:
      return 'The app may be out of date. Reload the page and try again.'
    default:
      return 'The server could not complete it. Try again in a moment.'
  }
}

const messageFor = <TInput>(message: TaskMutationMessage<TInput>, input: TInput) =>
  typeof message === 'function' ? message(input) : message

/**
 * Shared success/error handling for the create, update and delete task
 * mutations: optionally show the change at once, notify the user, close the
 * form on success, undo the early change on failure, and refetch every task
 * list once the mutation settles either way.
 */
export function useTaskMutation<TData, TInput>({
  mutationFn,
  successMessage,
  errorMessage,
  onClose,
  onSuccess,
  optimisticUpdate,
}: TaskMutationOptions<TData, TInput>) {
  const queryClient = useQueryClient()
  const notify = useNotify()
  // A queued mutation outlives the component that started it, and so do these
  // callbacks; the toast and the cache update still apply, closing does not.
  const mountedRef = useRef(false)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  return useMutation({
    mutationFn,
    onMutate: async (input) => {
      if (optimisticUpdate === undefined) return undefined
      // A refetch already in flight would land with the old values and wipe
      // the change out; the refetch after the save brings the lists up to date.
      await queryClient.cancelQueries({ queryKey: taskKeys.all })
      return { rollback: optimisticUpdate(input) }
    },
    onSuccess: (data, input) => {
      onSuccess?.(data)
      notify(messageFor(successMessage, input), 'success')
      if (mountedRef.current) onClose()
    },
    onError: (_error, input, context) => {
      context?.rollback()
      notify(messageFor(errorMessage, input), 'error')
    },
    // Refetch after a failure too: a request that timed out or lost its
    // response may still have been applied, and the board must not hide it.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all })
    },
  })
}
