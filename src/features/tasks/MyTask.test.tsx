import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { NotificationsProvider } from '@/components/ui/notifications'
import { MyTask } from '@/features/tasks/MyTask'
import { TasksDocument } from '@/features/tasks/queries'
import { ProfileDocument } from '@/lib/profile'
import { mockApiResponses, tasksRequestMock } from '@/test/fixtures'
import { createTestQueryClient } from '@/test/query'
import type { ViewLayoutContext } from '@/components/layout/view-layout'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-06T12:00:00Z'))
  tasksRequestMock().mockReset()
  mockApiResponses()
})

afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
})

/** Stands in for Layout, which provides the grid/list choice to its routes. */
function LayoutStub() {
  const context: ViewLayoutContext = { layout: 'grid', setLayout: vi.fn() }
  return <Outlet context={context} />
}

function renderAt(path: string) {
  const queryClient = createTestQueryClient()
  const router = createMemoryRouter(
    [{ element: <LayoutStub />, children: [{ path: '/my-task', element: <MyTask /> }] }],
    { initialEntries: [path] },
  )
  render(
    <QueryClientProvider client={queryClient}>
      <NotificationsProvider>
        <RouterProvider router={router} />
      </NotificationsProvider>
    </QueryClientProvider>,
  )
  return { queryClient }
}

/** Inputs of every Tasks query sent so far. */
const taskInputs = () =>
  tasksRequestMock()
    .mock.calls.map(([request]) => request)
    .filter(
      (request): request is { document: unknown; variables: { input: unknown } } =>
        typeof request === 'object' &&
        request !== null &&
        'document' in request &&
        request.document === TasksDocument,
    )
    .map((request) => request.variables.input)

describe('MyTask', () => {
  it('shows the tasks assigned to the signed-in user', async () => {
    renderAt('/my-task')
    expect(screen.getByRole('heading', { level: 1, name: 'My Task' })).toBeInTheDocument()
    expect(await screen.findByText('Slack')).toBeInTheDocument()
    expect(taskInputs()).toEqual([{ assigneeId: 'user-9' }])
  })

  it('combines the URL filters with the assignee', async () => {
    renderAt('/my-task?status=TODO&q=%20twit%20')
    await screen.findByText('Slack')
    expect(taskInputs()).toEqual([{ name: 'twit', status: 'TODO', assigneeId: 'user-9' }])
  })

  it('says no tasks are assigned when the user has none', async () => {
    mockApiResponses({ tasks: [] })
    renderAt('/my-task')
    const empty = await screen.findByText('No tasks assigned to you')
    expect(empty.closest('[role="status"]')).toHaveTextContent(/once they are assigned to you/i)
    expect(screen.queryByText(/create a task/i)).not.toBeInTheDocument()
  })

  it('blames the filters, and offers to clear them, when they match nothing', async () => {
    mockApiResponses({ tasks: [] })
    renderAt('/my-task?status=DONE')
    const empty = await screen.findByText('No tasks match your filters')
    expect(screen.queryByText('No tasks assigned to you')).not.toBeInTheDocument()

    await userEvent.setup().click(
      within(empty.closest<HTMLElement>('[role="status"]') ?? document.body).getByRole('button', {
        name: 'Clear filters',
      }),
    )
    expect(await screen.findByText('No tasks assigned to you')).toBeInTheDocument()
    expect(taskInputs().at(-1)).toEqual({ assigneeId: 'user-9' })
  })

  it('shows the task skeleton and sends no task query until the profile loads', () => {
    tasksRequestMock().mockImplementation((document: unknown) =>
      document === ProfileDocument
        ? new Promise(() => undefined)
        : Promise.resolve({ users: [], tasks: [] }),
    )
    renderAt('/my-task')
    expect(screen.getByText('Loading tasks…')).toBeInTheDocument()
    expect(taskInputs()).toEqual([])
  })

  it('says the board is waiting for a connection when offline before the profile loads', async () => {
    onlineManager.setOnline(false)
    renderAt('/my-task')
    expect(screen.getByText('Waiting for a connection to load tasks…')).toBeInTheDocument()
    expect(tasksRequestMock()).not.toHaveBeenCalled()

    act(() => {
      onlineManager.setOnline(true)
    })
    expect(await screen.findByText('Slack')).toBeInTheDocument()
  })

  it('offers a retry when the profile fails to load', async () => {
    tasksRequestMock().mockImplementation((document: unknown) =>
      document === ProfileDocument
        ? Promise.reject(new Error('network down'))
        : Promise.resolve({ users: [], tasks: [] }),
    )
    renderAt('/my-task')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong while loading your profile. Check your connection and try again.',
    )
    expect(taskInputs()).toEqual([])

    mockApiResponses()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Slack')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the board without an error when a profile refresh fails', async () => {
    const { queryClient } = renderAt('/my-task')
    expect(await screen.findByText('Slack')).toBeInTheDocument()

    tasksRequestMock().mockImplementation((document: unknown) =>
      document === ProfileDocument
        ? Promise.reject(new Error('network down'))
        : Promise.resolve({ users: [], tasks: [] }),
    )
    await act(() => queryClient.refetchQueries({ queryKey: ['profile'] }))

    expect(screen.queryByText(/loading your profile/i)).not.toBeInTheDocument()
    expect(screen.getByText('Slack')).toBeInTheDocument()
  })
})
