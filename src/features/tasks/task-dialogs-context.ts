import { createContext, useContext } from 'react'
import type { ApiTask } from '@/features/tasks/types'

export type TaskDialogName = 'edit' | 'delete'

export type OpenTaskDialog = (which: TaskDialogName, task: ApiTask) => void

/** Set by TaskDialogsProvider (see TaskDialogs.tsx). */
export const TaskDialogsContext = createContext<OpenTaskDialog | null>(null)

/** Opens a task dialog in the nearest TaskDialogsProvider; null outside one. */
export const useOpenTaskDialog = () => useContext(TaskDialogsContext)
