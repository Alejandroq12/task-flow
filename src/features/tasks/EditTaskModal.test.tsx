import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { NotificationsContext } from '@/components/ui/notifications-context'
import { EditTaskModal } from '@/features/tasks/EditTaskModal'
import {
  patchCachedTask,
  taskKeys,
  UpdateTaskDocument,
  UsersDocument,
} from '@/features/tasks/queries'
import { makeFixtureTasks, makeFixtureUsers, tasksRequestMock } from '@/test/fixtures'
import { createQueryWrapper } from '@/test/query'
import type { ApiTask } from '@/features/tasks/types'
import type { TasksQuery, UpdateTaskInput } from '@/graphql/generated/graphql'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

/** Answers the users query and hands the update mutation to `updateTask`. */
function mockRequests(updateTask: (input: UpdateTaskInput) => Promise<unknown>) {
  tasksRequestMock().mockImplementation((document: unknown, variables?: unknown) => {
    if (document === UsersDocument) return Promise.resolve({ users: makeFixtureUsers() })
    if (document === UpdateTaskDocument) {
      return updateTask((variables as { input: UpdateTaskInput }).input)
    }
    return Promise.reject(new Error('unexpected request'))
  })
}

/** Echoes the input back the way the API returns the saved task. */
function echoUpdate(task: ApiTask) {
  return (input: UpdateTaskInput) =>
    Promise.resolve({
      updateTask: {
        id: task.id,
        name: input.name ?? task.name,
        dueDate: input.dueDate ?? task.dueDate,
        pointEstimate: input.pointEstimate ?? task.pointEstimate,
        position: input.position ?? task.position,
        status: input.status ?? task.status,
        tags: input.tags ?? task.tags,
        assignee: task.assignee,
      },
    })
}

function fixtureTask(): ApiTask {
  const [task] = makeFixtureTasks()
  if (task === undefined) throw new Error('fixture task missing')
  return task
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-06T12:00:00'))
  tasksRequestMock().mockReset()
  mockRequests(echoUpdate(fixtureTask()))
})

afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
})

function renderModal(task = fixtureTask()) {
  const { queryClient, wrapper } = createQueryWrapper()
  queryClient.setQueryData<TasksQuery>(taskKeys.list({}), { tasks: makeFixtureTasks() })
  const notify = vi.fn()
  const onClose = vi.fn()
  const providers = (ui: ReactElement) => (
    <NotificationsContext.Provider
      value={{ notify, notifications: [], markAllRead: vi.fn(), clearAll: vi.fn() }}
    >
      {ui}
    </NotificationsContext.Provider>
  )
  const result = render(providers(<EditTaskModal task={task} onClose={onClose} />), { wrapper })
  const title = screen.getByRole('textbox', { name: 'Task name' })
  return {
    queryClient,
    notify,
    onClose,
    title,
    user: userEvent.setup(),
    rerender: (ui: ReactElement) => {
      result.rerender(providers(ui))
    },
  }
}

const updateCalls = () =>
  tasksRequestMock().mock.calls.filter(([document]) => document === UpdateTaskDocument)

describe('EditTaskModal', () => {
  it('starts from the task being edited', () => {
    const { title } = renderModal()
    expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeInTheDocument()
    expect(title).toHaveValue('Slack')
    expect(screen.getByRole('button', { name: 'Estimate: 4 Points' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Labels: IOS, ANDROID' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Status: Backlog' })).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Position' })).toHaveValue(1)
  })

  it('asks for a new due date when the stored one is malformed', async () => {
    const { onClose, title, user } = renderModal({ ...fixtureTask(), dueDate: 'not-a-date' })
    expect(screen.getByRole('button', { name: 'Due Date' })).toBeInTheDocument()

    await user.type(title, '{Enter}')

    expect(screen.getByRole('alert')).toHaveTextContent('A due date is required.')
    expect(onClose).not.toHaveBeenCalled()
    expect(updateCalls()).toHaveLength(0)
  })

  it('closes without a request or a toast when nothing changed', async () => {
    const { notify, onClose, title, user } = renderModal()
    await user.type(title, '{Enter}')

    expect(onClose).toHaveBeenCalledOnce()
    expect(updateCalls()).toHaveLength(0)
    expect(notify).not.toHaveBeenCalled()
  })

  it('treats a title that only gained surrounding spaces as unchanged', async () => {
    const { onClose, title, user } = renderModal()
    await user.type(title, '  {Enter}')

    expect(onClose).toHaveBeenCalledOnce()
    expect(updateCalls()).toHaveLength(0)
  })

  it('treats the same labels in another order as unchanged', async () => {
    const { onClose, title, user } = renderModal({ ...fixtureTask(), tags: ['ANDROID', 'IOS'] })
    await user.click(screen.getByRole('button', { name: 'Labels: ANDROID, IOS' }))
    // Toggling rebuilds the list in menu order: IOS, ANDROID.
    const react = screen.getByRole('button', { name: 'REACT' })
    await user.click(react)
    await user.click(react)
    await user.type(title, '{Enter}')

    expect(onClose).toHaveBeenCalledOnce()
    expect(updateCalls()).toHaveLength(0)
  })

  it('sends the new label list when a label is added', async () => {
    const { title, user } = renderModal()
    await user.click(screen.getByRole('button', { name: 'Labels: IOS, ANDROID' }))
    await user.click(screen.getByRole('button', { name: 'REACT' }))
    await user.type(title, '{Enter}')

    expect(updateCalls()[0]?.[1]).toEqual({
      input: { id: 'task-1', tags: ['IOS', 'ANDROID', 'REACT'] },
    })
  })

  it('sends only the fields that changed', async () => {
    const { title, user } = renderModal()
    await user.clear(title)
    await user.type(title, ' Slack v2 {Enter}')

    expect(updateCalls()).toEqual([
      [UpdateTaskDocument, { input: { id: 'task-1', name: 'Slack v2' } }],
    ])
  })

  it('sends a changed due date as noon UTC of the chosen day', async () => {
    const { title, user } = renderModal({ ...fixtureTask(), dueDate: '2026-08-06T12:00:00.000Z' })
    await user.click(screen.getByRole('button', { name: /^due date:/i }))
    const [day] = screen.getAllByRole('button', { name: 'Wednesday, August 12, 2026' })
    if (day === undefined) throw new Error('day button missing')
    await user.click(day)
    await user.type(title, '{Enter}')

    expect(updateCalls()[0]?.[1]).toEqual({
      input: { id: 'task-1', dueDate: '2026-08-12T12:00:00.000Z' },
    })
  })

  it('keeps a change made behind the open form that the user did not touch', async () => {
    const task = fixtureTask()
    const { rerender, title, user } = renderModal(task)
    // A refetch moves the task while the dialog is open.
    rerender(<EditTaskModal task={{ ...task, status: 'TODO', position: 4 }} onClose={vi.fn()} />)
    await user.clear(title)
    await user.type(title, 'Slack v2{Enter}')

    expect(updateCalls()[0]?.[1]).toEqual({ input: { id: 'task-1', name: 'Slack v2' } })
  })

  it('moves the task to another status', async () => {
    const { user } = renderModal()
    await user.click(screen.getByRole('button', { name: 'Status: Backlog' }))
    await user.click(screen.getByRole('button', { name: 'In Progress' }))
    const [submit] = screen.getAllByRole('button', { name: 'Update' })
    if (submit === undefined) throw new Error('submit button missing')
    await user.click(submit)

    expect(updateCalls()[0]?.[1]).toMatchObject({ input: { status: 'IN_PROGRESS' } })
  })

  it('shows the saved values in cached lists as soon as it closes', async () => {
    const { queryClient, notify, onClose, title, user } = renderModal()
    await user.clear(title)
    await user.type(title, 'Slack v2{Enter}')

    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce()
    })
    expect(notify).toHaveBeenCalledWith('Task “Slack v2” updated.', 'success')
    const cached = queryClient.getQueryData<TasksQuery>(taskKeys.list({}))
    const saved = cached?.tasks.find((t) => t.id === 'task-1')
    expect(saved?.name).toBe('Slack v2')
    // Fields the mutation does not return are kept from the cached task.
    expect(saved?.createdAt).toBe(fixtureTask().createdAt)
    expect(saved?.creator).toEqual({ id: 'user-1' })
    expect(cached?.tasks.find((t) => t.id === 'task-2')?.name).toBe('Twitter')
  })

  it('keeps the dialog open with an inline error when saving fails', async () => {
    mockRequests(() => Promise.reject(new Error('network down')))
    const { queryClient, notify, onClose, title, user } = renderModal()
    await user.clear(title)
    await user.type(title, 'Slack v2{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The task could not be updated. Check your connection and try again.',
    )
    expect(notify).toHaveBeenCalledWith('The task “Slack v2” could not be updated.', 'error')
    expect(onClose).not.toHaveBeenCalled()
    const cached = queryClient.getQueryData<TasksQuery>(taskKeys.list({}))
    expect(cached?.tasks.find((t) => t.id === 'task-1')?.name).toBe('Slack')
  })

  it('shows the edit in cached lists while the save is in flight', async () => {
    mockRequests(() => new Promise(() => undefined))
    const { queryClient, onClose, title, user } = renderModal()
    await user.clear(title)
    await user.type(title, 'Slack v2{Enter}')

    await vi.waitFor(() => {
      const cached = queryClient.getQueryData<TasksQuery>(taskKeys.list({}))
      expect(cached?.tasks.find((t) => t.id === 'task-1')?.name).toBe('Slack v2')
    })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows a new assignee from the user list before the server answers', async () => {
    mockRequests(() => new Promise(() => undefined))
    const { queryClient, user } = renderModal()
    await user.click(await screen.findByRole('button', { name: 'Assignee: Jane Doe' }))
    await user.click(await screen.findByRole('button', { name: 'Sam Lee' }))
    const [submit] = screen.getAllByRole('button', { name: 'Update' })
    if (submit === undefined) throw new Error('submit button missing')
    await user.click(submit)

    await vi.waitFor(() => {
      const cached = queryClient.getQueryData<TasksQuery>(taskKeys.list({}))
      expect(cached?.tasks.find((t) => t.id === 'task-1')?.assignee).toEqual({
        id: 'user-2',
        fullName: 'Sam Lee',
        avatar: null,
      })
    })
  })

  it('puts back only the fields it changed when the save fails', async () => {
    let rejectSave: (error: Error) => void = () => undefined
    mockRequests(
      () =>
        new Promise((_resolve, reject) => {
          rejectSave = reject
        }),
    )
    const { queryClient, title, user } = renderModal()
    await user.clear(title)
    await user.type(title, 'Slack v2{Enter}')
    await vi.waitFor(() => {
      expect(updateCalls()).toHaveLength(1)
    })
    // Someone else's change to another field lands while the save is out.
    patchCachedTask(queryClient, 'task-1', { status: 'DONE' })

    rejectSave(new Error('network down'))

    await screen.findByRole('alert')
    const saved = queryClient
      .getQueryData<TasksQuery>(taskKeys.list({}))
      ?.tasks.find((t) => t.id === 'task-1')
    expect(saved?.name).toBe('Slack')
    expect(saved?.status).toBe('DONE')
  })

  it('shows the edit while the save waits for the connection', async () => {
    onlineManager.setOnline(false)
    const { queryClient, title, user } = renderModal()
    await user.clear(title)
    await user.type(title, 'Slack v2{Enter}')

    await screen.findAllByRole('button', { name: 'Waiting for connection…' })
    await vi.waitFor(() => {
      const cached = queryClient.getQueryData<TasksQuery>(taskKeys.list({}))
      expect(cached?.tasks.find((t) => t.id === 'task-1')?.name).toBe('Slack v2')
    })
    expect(updateCalls()).toHaveLength(0)
  })

  it('names the task by its current title when the title is unchanged', async () => {
    const { notify, onClose, user } = renderModal()
    await user.click(screen.getByRole('button', { name: 'Status: Backlog' }))
    await user.click(screen.getByRole('button', { name: 'Done' }))
    const [submit] = screen.getAllByRole('button', { name: 'Update' })
    if (submit === undefined) throw new Error('submit button missing')
    await user.click(submit)

    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce()
    })
    expect(notify).toHaveBeenCalledWith('Task “Slack” updated.', 'success')
  })

  it('says the update is waiting for the connection while offline', async () => {
    onlineManager.setOnline(false)
    const { onClose, title, user } = renderModal()
    await user.type(title, '!{Enter}')

    expect(
      (await screen.findAllByRole('button', { name: 'Waiting for connection…' })).length,
    ).toBeGreaterThan(0)
    expect(updateCalls()).toHaveLength(0)
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('locks the form while the update is in flight', async () => {
    mockRequests(() => new Promise(() => undefined))
    const { onClose, title, user } = renderModal()
    await user.type(title, '!{Enter}')

    expect(screen.getByRole('dialog', { name: 'Edit task' })).toHaveAttribute('aria-busy', 'true')
    for (const button of screen.getAllByRole('button', { name: 'Updating…' })) {
      expect(button).toBeDisabled()
    }
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })
})
