import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { NotificationsProvider } from '@/components/ui/notifications'
import { Dashboard } from '@/features/tasks/Dashboard'
import {
  CreateTaskDocument,
  DeleteTaskDocument,
  TasksDocument,
  UpdateTaskDocument,
} from '@/features/tasks/queries'
import {
  answerRequest,
  makeFixtureTasks,
  mockApiResponses,
  tasksRequestMock,
} from '@/test/fixtures'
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
  return { router, user: userEvent.setup() }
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

  it('clears the filters from the empty state but keeps the sort', async () => {
    mockApiResponses({ tasks: [] })
    const { router, user } = renderAt('/?q=nothing&status=TODO&sort=name')
    const empty = (await screen.findByText('No tasks match your filters')).closest<HTMLElement>(
      '[role="status"]',
    )
    if (empty === null) throw new Error('empty state missing')
    await user.click(within(empty).getByRole('button', { name: 'Clear filters' }))

    expect(router.state.location.search).toBe('?sort=name')
    const unfiltered = await screen.findByText('No tasks found')
    // The button is gone, so focus moves to the results instead of <body>.
    expect(unfiltered.closest('[tabindex="-1"]')).toHaveFocus()
  })

  it('offers no clear button when nothing is filtered', async () => {
    mockApiResponses({ tasks: [] })
    renderAt('/')
    expect(await screen.findByText('No tasks found')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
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

  describe('task flows', () => {
    // jsdom does not implement scrolling; the new card scrolls itself into view.
    const scrollIntoView = vi.fn()

    beforeEach(() => {
      Element.prototype.scrollIntoView = scrollIntoView
    })

    afterEach(() => {
      scrollIntoView.mockReset()
    })

    /** Serves the task list from a copy the stubbed mutations then change. */
    function serveTasks() {
      const server = { tasks: makeFixtureTasks() }
      answerRequest(TasksDocument, () => ({ tasks: server.tasks }))
      return server
    }

    it('creates a task from the toolbar and shows it on the board', async () => {
      const server = serveTasks()
      answerRequest(CreateTaskDocument, ({ input }) => {
        server.tasks = [
          ...server.tasks,
          {
            id: 'task-new',
            creator: { id: 'user-9' },
            createdAt: '2026-08-06T12:00:00.000Z',
            position: 3,
            assignee: null,
            name: input.name,
            dueDate: input.dueDate,
            pointEstimate: input.pointEstimate,
            status: input.status,
            tags: input.tags,
          },
        ]
        return { createTask: { id: 'task-new' } }
      })
      const { user } = renderAt('/')
      await screen.findByText('Slack')

      const [addTask] = screen.getAllByRole('button', { name: 'Add task' })
      if (addTask === undefined) throw new Error('add button missing')
      await user.click(addTask)
      const dialog = screen.getByRole('dialog', { name: 'Create task' })
      const title = within(dialog).getByRole('textbox', { name: 'Task name' })
      await user.type(title, 'Write tests')
      await user.click(within(dialog).getByRole('button', { name: 'Estimate' }))
      await user.click(within(dialog).getByRole('button', { name: '4 Points' }))
      await user.click(within(dialog).getByRole('button', { name: 'Due Date' }))
      const [day] = screen.getAllByRole('button', { name: 'Wednesday, August 12, 2026' })
      if (day === undefined) throw new Error('day button missing')
      await user.click(day)
      await user.type(title, '{Enter}')

      const backlog = screen.getByRole('region', { name: 'Backlog' })
      expect(
        await within(backlog).findByRole('heading', { level: 3, name: 'Write tests' }),
      ).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'Create task' })).not.toBeInTheDocument()
      expect(screen.getByText('Task “Write tests” created.')).toBeInTheDocument()
      // The board scrolls to the new card so it is easy to find.
      expect(scrollIntoView).toHaveBeenCalledOnce()
    })

    it('renames a task from its card menu and keeps focus on the card', async () => {
      const server = serveTasks()
      answerRequest(UpdateTaskDocument, ({ input }) => {
        server.tasks = server.tasks.map((task) =>
          task.id === input.id ? { ...task, name: input.name ?? task.name } : task,
        )
        const saved = server.tasks.find((task) => task.id === input.id)
        if (saved === undefined) throw new Error(`unknown task ${input.id}`)
        return { updateTask: saved }
      })
      const { user } = renderAt('/')

      await user.click(await screen.findByRole('button', { name: 'Task options for Slack' }))
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
      const title = within(screen.getByRole('dialog', { name: 'Edit task' })).getByRole('textbox', {
        name: 'Task name',
      })
      await user.clear(title)
      await user.type(title, 'Slack v2{Enter}')

      // The card shows the new title while the save is still out, so wait for
      // the confirmation rather than the heading before checking the dialog.
      expect(await screen.findByText('Task “Slack v2” updated.')).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'Edit task' })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 3, name: 'Slack v2' })).toBeInTheDocument()
      // Back on the options button of the same card, not on <body>.
      expect(screen.getByRole('button', { name: 'Task options for Slack v2' })).toHaveFocus()
    })

    it('deletes a task from its card menu after confirming', async () => {
      const server = serveTasks()
      answerRequest(DeleteTaskDocument, ({ input }) => {
        server.tasks = server.tasks.filter((task) => task.id !== input.id)
        return { deleteTask: { id: input.id } }
      })
      const { user } = renderAt('/')

      await user.click(await screen.findByRole('button', { name: 'Task options for Slack' }))
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
      const dialog = screen.getByRole('alertdialog', { name: 'Delete task' })
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

      expect(await screen.findByText('Task “Slack” deleted.')).toBeInTheDocument()
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { level: 3, name: 'Slack' })).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 3, name: 'Twitter' })).toBeInTheDocument()
    })
  })
})
