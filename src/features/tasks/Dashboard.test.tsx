import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { NotificationsProvider } from '@/components/ui/notifications'
import { Dashboard } from '@/features/tasks/Dashboard'
import { TasksDocument } from '@/features/tasks/queries'
import { mockApiResponses, tasksRequestMock } from '@/test/fixtures'
import { createTestQueryClient } from '@/test/query'
import type { BoardLayout, ViewLayoutContext } from '@/components/layout/view-layout'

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

function renderAt(path: string, layout: BoardLayout = 'grid') {
  /** Stands in for Layout, which provides the grid/list choice to its routes. */
  function LayoutStub() {
    const context: ViewLayoutContext = { layout, setLayout: vi.fn() }
    return <Outlet context={context} />
  }
  const router = createMemoryRouter(
    [{ element: <LayoutStub />, children: [{ path: '/', element: <Dashboard /> }] }],
    { initialEntries: [path] },
  )
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <NotificationsProvider>
        <RouterProvider router={router} />
      </NotificationsProvider>
    </QueryClientProvider>,
  )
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

describe('Dashboard', () => {
  it('titles the page and shows every task on the board', async () => {
    renderAt('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(await screen.findByText('Slack')).toBeInTheDocument()
    expect(screen.getByText('Tesla')).toBeInTheDocument()
    expect(taskInputs()).toEqual([{}])
  })

  it('queries with the filters from the URL', async () => {
    renderAt('/?status=TODO&tags=REACT')
    await screen.findByText('Slack')
    expect(taskInputs()).toEqual([{ status: 'TODO', tags: ['REACT'] }])
  })

  it('explains an empty result caused by the filters', async () => {
    mockApiResponses({ tasks: [] })
    renderAt('/?q=nothing')
    expect(await screen.findByText('No tasks match your filters')).toBeInTheDocument()
  })

  it('renders the list layout chosen in the shared layout', async () => {
    renderAt('/', 'list')
    const table = await screen.findByRole('table', { name: 'Tasks' })
    expect(within(table).getByText('Slack')).toBeInTheDocument()
  })

  it('applies the sort from the URL inside each column', async () => {
    renderAt('/?sort=name')
    const column = await screen.findByRole('region', { name: 'In Progress' })
    await within(column).findByText('Tesla')
    expect(
      within(column)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['Samsung', 'Tesla'])
  })

  it('warns that the board may be stale while offline', () => {
    onlineManager.setOnline(false)
    renderAt('/')
    expect(screen.getByText('You are offline.')).toBeInTheDocument()
  })
})
