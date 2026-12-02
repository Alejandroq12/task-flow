import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { EditTaskModal } from '@/features/tasks/EditTaskModal'
import { DeleteTaskDialog } from '@/features/tasks/DeleteTaskDialog'
import {
  TaskDialogsContext,
  type OpenTaskDialog,
  type TaskDialogName,
} from '@/features/tasks/task-dialogs-context'
import type { ApiTask } from '@/features/tasks/types'

/** Every task options button on the page, in document order (see TaskActions). */
const optionButtons = () => [...document.querySelectorAll<HTMLElement>('[data-task-options]')]

interface OpenDialog {
  which: TaskDialogName
  task: ApiTask
}

interface FocusReturn {
  id: string
  /** Task ids of the options buttons, in page order, as the dialog opened. */
  order: string[]
}

/**
 * Hosts the edit and delete dialogs of the task cards or rows inside it.
 *
 * A dialog rendered by its card would unmount with it: a refetch that moves
 * the task to another column (someone else changed its status) or saving a
 * new status would close the dialog, and with it the user's unsaved edits.
 * Hosted here, the dialog stays open while its card moves or disappears.
 *
 * When the dialog closes, focus goes back to the task's options button
 * wherever it now is, or, if the task is gone (deleted), to the options of
 * the task that followed it (the one before it for the last task).
 */
export function TaskDialogsProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<OpenDialog | null>(null)
  const focusReturnRef = useRef<FocusReturn | null>(null)

  const openDialog = useCallback<OpenTaskDialog>((which, task) => {
    focusReturnRef.current = {
      id: task.id,
      order: optionButtons().map((button) => button.dataset.taskOptions ?? ''),
    }
    setOpen({ which, task })
  }, [])

  const close = useCallback(() => {
    setOpen(null)
  }, [])

  // Runs after the closed dialog's own cleanup, which returns focus to the
  // button it opened from; that button may have unmounted with a moved card.
  useEffect(() => {
    const target = focusReturnRef.current
    if (open !== null || target === null) return
    focusReturnRef.current = null
    const active = document.activeElement
    if (active !== null && active !== document.body) return
    const buttons = new Map(optionButtons().map((button) => [button.dataset.taskOptions, button]))
    const index = target.order.indexOf(target.id)
    const candidates =
      index === -1
        ? [target.id]
        : [target.id, ...target.order.slice(index + 1), ...target.order.slice(0, index).reverse()]
    for (const id of candidates) {
      const button = buttons.get(id)
      if (button !== undefined) {
        button.focus()
        return
      }
    }
  }, [open])

  return (
    <TaskDialogsContext.Provider value={openDialog}>
      {children}
      {/* Portalled to <body> so the modal is not announced as part of a card
          or a list-view table cell, and no ancestor's transform or overflow
          can clip its fixed overlay. */}
      {open !== null &&
        createPortal(
          open.which === 'edit' ? (
            <EditTaskModal task={open.task} onClose={close} />
          ) : (
            <DeleteTaskDialog task={open.task} onClose={close} />
          ),
          document.body,
        )}
    </TaskDialogsContext.Provider>
  )
}
