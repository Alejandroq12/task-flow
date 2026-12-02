import { useIsMutating, type Mutation } from '@tanstack/react-query'

const isQueued = (mutation: Mutation) => mutation.state.isPaused

/**
 * How many task saves (create, edit, delete) are queued because the app is
 * offline. They are sent on their own once the connection returns, even if
 * the dialog that made them has closed.
 */
export function useQueuedSaveCount(): number {
  return useIsMutating({ predicate: isQueued })
}
