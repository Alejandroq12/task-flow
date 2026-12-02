import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { ClientError } from 'graphql-request'
import { NotificationsContext } from '@/components/ui/notifications-context'
import { DeleteTaskDialog } from '@/features/tasks/DeleteTaskDialog'
import { DeleteTaskDocument, taskKeys } from '@/features/tasks/queries'
import { makeFixtureTasks, tasksRequestMock } from '@/test/fixtures'
import { createQueryWrapper } from '@/test/query'
import type { ApiTask } from '@/features/tasks/types'
import type { TasksQuery } from '@/graphql/generated/graphql'
import { stubLayoutBoxes } from '@/test/layout'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

function fixtureTask(): ApiTask {
  const [task] = makeFixtureTasks()
  if (task === undefined) throw new Error('fixture task missing')
  return task
}

beforeEach(() => {
  tasksRequestMock().mockReset()
  tasksRequestMock().mockResolvedValue({ deleteTask: { id: 'task-1' } })
})

afterEach(() => {
  onlineManager.setOnline(true)
})

function renderDialog() {
  const { queryClient, wrapper } = createQueryWrapper()
  queryClient.setQueryData<TasksQuery>(taskKeys.list({}), { tasks: makeFixtureTasks() })
  queryClient.setQueryData<TasksQuery>(taskKeys.list({ status: 'BACKLOG' }), {
    tasks: makeFixtureTasks().filter((task) => task.status === 'BACKLOG'),
  })
  const notify = vi.fn()
  const onClose = vi.fn()
  render(
    <NotificationsContext.Provider
      value={{ notify, notifications: [], markAllRead: vi.fn(), clearAll: vi.fn() }}
    >
      <DeleteTaskDialog task={fixtureTask()} onClose={onClose} />
    </NotificationsContext.Provider>,
    { wrapper },
  )
  return { queryClient, notify, onClose, user: userEvent.setup() }
}

/**
 * Renders the dialog the way TaskActions does: closing it unmounts it, and
 * focus can then move elsewhere on the page.
 */
function renderClosableDialog() {
  const { queryClient, wrapper } = createQueryWrapper()
  queryClient.setQueryData<TasksQuery>(taskKeys.list({}), { tasks: makeFixtureTasks() })
  const notify = vi.fn()
  const onClose = vi.fn()
  function Host() {
    const [open, setOpen] = useState(true)
    return open ? (
      <DeleteTaskDialog
        task={fixtureTask()}
        onClose={() => {
          onClose()
          setOpen(false)
        }}
      />
    ) : (
      <button type="button">Elsewhere</button>
    )
  }
  render(
    <NotificationsContext.Provider
      value={{ notify, notifications: [], markAllRead: vi.fn(), clearAll: vi.fn() }}
    >
      <Host />
    </NotificationsContext.Provider>,
    { wrapper },
  )
  return { queryClient, notify, onClose, user: userEvent.setup() }
}

const cachedIds = (queryClient: ReturnType<typeof renderDialog>['queryClient']) =>
  queryClient
    .getQueriesData<TasksQuery>({ queryKey: taskKeys.all })
    .map(([, data]) => data?.tasks.map((task) => task.id))

describe('DeleteTaskDialog', () => {
  it('asks which task to delete, with Go back focused', () => {
    renderDialog()
    const dialog = screen.getByRole('alertdialog', { name: 'Delete task' })
    expect(dialog).toHaveAccessibleDescription(/“Slack” will be removed permanently/)
    // The safe choice gets focus, so a stray Enter does not delete anything.
    expect(screen.getByRole('button', { name: 'Go back' })).toHaveFocus()
  })

  it('closes without deleting when the user goes back', async () => {
    const { onClose, user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Go back' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(tasksRequestMock()).not.toHaveBeenCalled()
  })

  it('closes without deleting on Escape', async () => {
    const { onClose, user } = renderDialog()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
    expect(tasksRequestMock()).not.toHaveBeenCalled()
  })

  it('closes without deleting when the backdrop is clicked', async () => {
    const { onClose, user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Close dialog' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(tasksRequestMock()).not.toHaveBeenCalled()
  })

  it('deletes from the keyboard by tabbing to Delete and pressing Enter', async () => {
    // The focus trap skips controls without boxes, and jsdom lays nothing out.
    stubLayoutBoxes()
    const { onClose, user } = renderDialog()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
    await user.keyboard('{Enter}')

    expect(tasksRequestMock()).toHaveBeenCalledWith(DeleteTaskDocument, {
      input: { id: 'task-1' },
    })
    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce()
    })
  })

  it('deletes the task and drops it from every cached list', async () => {
    const { queryClient, notify, onClose, user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(tasksRequestMock()).toHaveBeenCalledWith(DeleteTaskDocument, {
      input: { id: 'task-1' },
    })
    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce()
    })
    expect(notify).toHaveBeenCalledWith('Task “Slack” deleted.', 'success')
    expect(cachedIds(queryClient)).toEqual([['task-2', 'task-3', 'task-4'], []])
  })

  it('stays open with an inline error when the delete fails', async () => {
    tasksRequestMock().mockRejectedValue(new Error('network down'))
    const { queryClient, notify, onClose, user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be deleted/i)
    expect(notify).toHaveBeenCalledWith('The task “Slack” could not be deleted.', 'error')
    expect(onClose).not.toHaveBeenCalled()
    expect(cachedIds(queryClient)).toEqual([['task-1', 'task-2', 'task-3', 'task-4'], ['task-1']])
  })

  it('blames the connection only when the request got no answer', async () => {
    tasksRequestMock().mockRejectedValue(new Error('network down'))
    const { user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/check your connection/i)

    tasksRequestMock().mockRejectedValue(
      new ClientError(
        { status: 500, headers: new Headers(), body: '' },
        { query: 'mutation DeleteTask { deleteTask { id } }' },
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await vi.waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/server could not complete it/i)
    })
    expect(screen.getByRole('alert')).not.toHaveTextContent(/connection/i)
  })

  it('clears the error and closes when a retry succeeds', async () => {
    tasksRequestMock().mockRejectedValueOnce(new Error('network down'))
    const { notify, onClose, user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce()
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(tasksRequestMock()).toHaveBeenCalledTimes(2)
    expect(notify).toHaveBeenLastCalledWith('Task “Slack” deleted.', 'success')
  })

  it('ignores repeat clicks and dismissal while deleting', async () => {
    tasksRequestMock().mockImplementation(() => new Promise(() => undefined))
    const { onClose, user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(screen.getByRole('alertdialog', { name: 'Delete task' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
    const pending = screen.getByRole('button', { name: 'Deleting…' })
    expect(pending).toHaveAttribute('aria-disabled', 'true')
    // Still focusable, so focus stays inside the dialog.
    expect(pending).toHaveFocus()
    await user.click(pending)
    await user.keyboard('{Escape}')
    const goBack = screen.getByRole('button', { name: 'Go back' })
    expect(goBack).toHaveAttribute('aria-disabled', 'true')
    await user.click(goBack)

    expect(tasksRequestMock()).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('says the delete is waiting for the connection while offline', async () => {
    onlineManager.setOnline(false)
    const { user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(
      await screen.findByRole('button', { name: 'Waiting for connection…' }),
    ).toBeInTheDocument()
    expect(tasksRequestMock()).not.toHaveBeenCalled()
  })

  it('keeps the card on the board while the dialog stays open on a queued delete', async () => {
    onlineManager.setOnline(false)
    const { queryClient, user } = renderDialog()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await screen.findByRole('button', { name: 'Waiting for connection…' })

    expect(cachedIds(queryClient)).toEqual([['task-1', 'task-2', 'task-3', 'task-4'], ['task-1']])
  })

  it('asks before the page unloads only while a delete is waiting', async () => {
    onlineManager.setOnline(false)
    const { user } = renderDialog()
    const beforeDelete = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(beforeDelete)
    expect(beforeDelete.defaultPrevented).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await screen.findByRole('button', { name: 'Waiting for connection…' })
    const whileWaiting = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(whileWaiting)
    expect(whileWaiting.defaultPrevented).toBe(true)
  })

  it('lets the user leave while the delete waits offline and still deletes it later', async () => {
    onlineManager.setOnline(false)
    const { queryClient, notify, onClose, user } = renderClosableDialog()
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      /will be deleted once the connection returns/i,
    )
    // Not busy: the wait has no end in sight, and busy content goes unread.
    expect(screen.getByRole('alertdialog', { name: 'Delete task' })).toHaveAttribute(
      'aria-busy',
      'false',
    )
    const goBack = screen.getByRole('button', { name: 'Go back' })
    expect(goBack).toHaveAttribute('aria-disabled', 'false')
    await user.click(goBack)
    expect(onClose).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    // Off the board already, so it cannot be deleted or edited twice meanwhile.
    expect(cachedIds(queryClient)).toEqual([['task-2', 'task-3', 'task-4']])
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })
    elsewhere.focus()

    act(() => {
      onlineManager.setOnline(true)
    })
    await vi.waitFor(() => {
      expect(notify).toHaveBeenCalledWith('Task “Slack” deleted.', 'success')
    })
    expect(tasksRequestMock()).toHaveBeenCalledWith(DeleteTaskDocument, {
      input: { id: 'task-1' },
    })
    expect(cachedIds(queryClient)).toEqual([['task-2', 'task-3', 'task-4']])
    // The dialog is long gone: closing it again must not pull focus away.
    expect(onClose).toHaveBeenCalledOnce()
    expect(elsewhere).toHaveFocus()
  })
})
