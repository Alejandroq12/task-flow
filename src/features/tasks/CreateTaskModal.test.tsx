import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { ClientError } from 'graphql-request'
import { NotificationsContext } from '@/components/ui/notifications-context'
import { CreateTaskModal } from '@/features/tasks/CreateTaskModal'
import { CreateTaskDocument, taskKeys, UsersDocument } from '@/features/tasks/queries'
import { consumeScrollRequest } from '@/features/tasks/scroll-request'
import { makeFixtureUsers, tasksRequestMock } from '@/test/fixtures'
import { createQueryWrapper } from '@/test/query'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

/** Answers the users query and hands the create mutation to `createTask`. */
function mockRequests(createTask: () => Promise<unknown>) {
  tasksRequestMock().mockImplementation((document: unknown) => {
    if (document === UsersDocument) return Promise.resolve({ users: makeFixtureUsers() })
    if (document === CreateTaskDocument) return createTask()
    return Promise.reject(new Error('unexpected request'))
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-06T12:00:00'))
  tasksRequestMock().mockReset()
  mockRequests(() => Promise.resolve({ createTask: { id: 'task-new' } }))
})

afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
})

function renderModal() {
  const { queryClient, wrapper } = createQueryWrapper()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const notify = vi.fn()
  const onClose = vi.fn()
  render(
    <NotificationsContext.Provider
      value={{ notify, notifications: [], markAllRead: vi.fn(), clearAll: vi.fn() }}
    >
      <CreateTaskModal onClose={onClose} />
    </NotificationsContext.Provider>,
    { wrapper },
  )
  return { invalidate, notify, onClose, user: userEvent.setup() }
}

/** Fills the required fields and submits with Enter from the title. */
async function fillAndSubmit(user: UserEvent) {
  const title = screen.getByRole('textbox', { name: 'Task name' })
  await user.type(title, '  Write tests ')
  await user.click(screen.getByRole('button', { name: 'Estimate' }))
  await user.click(screen.getByRole('button', { name: '4 Points' }))
  await user.click(screen.getByRole('button', { name: 'Due Date' }))
  // Both the desktop picker and the mobile dialog render in jsdom.
  const [day] = screen.getAllByRole('button', { name: 'Wednesday, August 12, 2026' })
  if (day === undefined) throw new Error('day button missing')
  await user.click(day)
  await user.type(title, '{Enter}')
}

describe('CreateTaskModal', () => {
  it('opens as a labelled dialog with the title focused', () => {
    renderModal()
    expect(screen.getByRole('dialog', { name: 'Create task' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Task name' })).toHaveFocus()
  })

  it('creates a backlog task from the trimmed values', async () => {
    const { user } = renderModal()
    await fillAndSubmit(user)

    expect(tasksRequestMock()).toHaveBeenCalledWith(CreateTaskDocument, {
      input: {
        name: 'Write tests',
        pointEstimate: 'FOUR',
        dueDate: '2026-08-12T12:00:00.000Z',
        status: 'BACKLOG',
        tags: [],
        assigneeId: null,
      },
    })
  })

  it('confirms, closes, refreshes the lists and scrolls to the new task', async () => {
    const { invalidate, notify, onClose, user } = renderModal()
    await fillAndSubmit(user)

    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce()
    })
    expect(notify).toHaveBeenCalledWith('Task “Write tests” created.', 'success')
    expect(invalidate).toHaveBeenCalledWith({ queryKey: taskKeys.all })
    expect(consumeScrollRequest('task-new')).toBe(true)
  })

  it('keeps the dialog open with an inline error when saving fails', async () => {
    mockRequests(() => Promise.reject(new Error('network down')))
    const { notify, onClose, user } = renderModal()
    await fillAndSubmit(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The task could not be created. Check your connection and try again.',
    )
    expect(notify).toHaveBeenCalledWith('The task “Write tests” could not be created.', 'error')
    expect(onClose).not.toHaveBeenCalled()
    // The values survive, so the user can simply try again.
    expect(screen.getByRole('textbox', { name: 'Task name' })).toHaveValue('  Write tests ')
  })

  it('does not blame the connection when the server rejects the task', async () => {
    mockRequests(() =>
      Promise.reject(
        new ClientError(
          { status: 200, headers: new Headers(), body: '' },
          { query: 'mutation CreateTask { createTask { id } }' },
        ),
      ),
    )
    const { onClose, user } = renderModal()
    await fillAndSubmit(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The task could not be created. The server could not complete it. Try again in a moment.',
    )
    expect(onClose).not.toHaveBeenCalled()
  })

  it('locks the form while the task is being created', async () => {
    mockRequests(() => new Promise(() => undefined))
    const { onClose, user } = renderModal()
    await fillAndSubmit(user)

    const dialog = screen.getByRole('dialog', { name: 'Create task' })
    expect(dialog).toHaveAttribute('aria-busy', 'true')
    for (const button of within(dialog).getAllByRole('button', { name: 'Creating…' })) {
      expect(button).toBeDisabled()
    }
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('says the task is waiting for the connection while offline', async () => {
    onlineManager.setOnline(false)
    mockRequests(() => new Promise(() => undefined))
    const { user } = renderModal()
    await fillAndSubmit(user)

    expect(
      (await screen.findAllByRole('button', { name: 'Waiting for connection…' })).length,
    ).toBeGreaterThan(0)
    expect(tasksRequestMock()).not.toHaveBeenCalledWith(CreateTaskDocument, expect.anything())
  })

  it('closes without saving on Escape', async () => {
    const { onClose, user } = renderModal()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
    expect(tasksRequestMock()).not.toHaveBeenCalledWith(CreateTaskDocument, expect.anything())
  })
})
