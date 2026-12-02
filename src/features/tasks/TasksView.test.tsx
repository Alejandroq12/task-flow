import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TasksView } from '@/features/tasks/TasksView'
import { taskKeys } from '@/features/tasks/queries'
import { makeFixtureTasks, tasksRequestMock } from '@/test/fixtures'
import type { TaskSort } from '@/features/tasks/sort-tasks'
import type { FilterTaskInput } from '@/graphql/generated/graphql'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  tasksRequestMock().mockReset()
  tasksRequestMock().mockResolvedValue({ tasks: makeFixtureTasks() })
})

afterEach(() => {
  onlineManager.setOnline(true)
})

function renderView(input: FilterTaskInput) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = (next: FilterTaskInput) => (
    <QueryClientProvider client={queryClient}>
      <TasksView input={next} />
    </QueryClientProvider>
  )
  const result = render(view(input))
  return {
    rerenderWith: (next: FilterTaskInput) => {
      result.rerender(view(next))
    },
  }
}

describe('TasksView', () => {
  it('keeps the previous board, marked busy, while a new filter loads', async () => {
    const { rerenderWith } = renderView({})
    expect(await screen.findByText('Slack')).toBeInTheDocument()

    tasksRequestMock().mockImplementation(() => new Promise(() => undefined))
    rerenderWith({ name: 'tes' })

    expect(screen.queryByText(/loading tasks/i)).not.toBeInTheDocument()
    expect(screen.getByText('Slack').closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true')
  })

  it('keeps the loaded board when a refetch fails', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <TasksView input={{}} />
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Slack')).toBeInTheDocument()

    tasksRequestMock().mockRejectedValue(new Error('network down'))
    await act(() => queryClient.refetchQueries())

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The tasks could not be refreshed. Showing the last loaded results. Check your connection and try again.',
    )
    expect(screen.getByText('Slack')).toBeInTheDocument()
  })

  it('drops the refresh error once a retry succeeds', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <TasksView input={{}} />
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Slack')).toBeInTheDocument()
    tasksRequestMock().mockRejectedValue(new Error('network down'))
    await act(() => queryClient.refetchQueries())
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be refreshed/i)

    tasksRequestMock().mockResolvedValue({
      tasks: makeFixtureTasks().map((task) => ({ ...task, name: `${task.name} v2` })),
    })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Slack v2')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('announces loading while the first request is in flight', () => {
    tasksRequestMock().mockImplementation(() => new Promise(() => undefined))
    renderView({})
    expect(screen.getByRole('status')).toHaveTextContent(/loading tasks/i)
  })

  it('says the first load is waiting for the connection while offline', () => {
    onlineManager.setOnline(false)
    renderView({})
    expect(screen.getByRole('status')).toHaveTextContent(/waiting for a connection/i)
    expect(tasksRequestMock()).not.toHaveBeenCalled()
  })

  it('groups the tasks into one board column per status', async () => {
    renderView({})
    const inProgress = await screen.findByRole('region', { name: 'In Progress' })
    expect(within(inProgress).getByText('Samsung')).toBeInTheDocument()
    expect(within(inProgress).getByText('Tesla')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Done' })).getByText('No tasks')).toBeVisible()
  })

  it('renders a table in the list layout', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <TasksView input={{}} layout="list" />
      </QueryClientProvider>,
    )
    const table = await screen.findByRole('table', { name: 'Tasks' })
    expect(within(table).getByText('Slack')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Backlog' })).not.toBeInTheDocument()
  })

  it('keeps only tasks created by the chosen owner', async () => {
    renderView({ ownerId: 'user-1' })
    expect(await screen.findByText('Slack')).toBeInTheDocument()
    expect(screen.getByText('Samsung')).toBeInTheDocument()
    expect(screen.queryByText('Twitter')).not.toBeInTheDocument()
    expect(screen.queryByText('Tesla')).not.toBeInTheDocument()
  })

  it('suggests creating a task when there are none', async () => {
    tasksRequestMock().mockResolvedValue({ tasks: [] })
    renderView({})
    // The skeleton's own status says "Loading tasks…" until the load settles.
    await vi.waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/no tasks found/i)
    })
    expect(screen.getByRole('status')).toHaveTextContent(/create a task/i)
  })

  it('suggests loosening the filters when they match nothing', async () => {
    tasksRequestMock().mockResolvedValue({ tasks: [] })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <TasksView input={{ name: 'nothing' }} filtered />
      </QueryClientProvider>,
    )
    // The skeleton's own status says "Loading tasks…" until the load settles.
    await vi.waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/no tasks match your filters/i)
    })
  })

  it('offers a retry when the first load fails and recovers on success', async () => {
    tasksRequestMock().mockRejectedValue(new Error('network down'))
    renderView({})
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong while loading tasks. Check your connection and try again.',
    )

    let resolve: (value: unknown) => void = () => undefined
    tasksRequestMock().mockImplementation(
      () =>
        new Promise((settle) => {
          resolve = settle
        }),
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    // The button reports the retry in flight instead of inviting more clicks,
    // and stays focusable (aria-disabled) so keyboard focus is not dropped.
    expect(await screen.findByRole('button', { name: 'Retrying…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )

    act(() => {
      resolve({ tasks: makeFixtureTasks() })
    })
    expect(await screen.findByText('Slack')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a retry made offline as pending until the connection returns', async () => {
    tasksRequestMock().mockRejectedValue(new Error('network down'))
    renderView({})
    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong/i)

    onlineManager.setOnline(false)
    tasksRequestMock().mockResolvedValue({ tasks: makeFixtureTasks() })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('button', { name: 'Retrying…' })).toBeInTheDocument()
    act(() => {
      onlineManager.setOnline(true)
    })
    expect(await screen.findByText('Slack')).toBeInTheDocument()
  })

  it('announces how many tasks match once a new filter has loaded', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const view = (input: FilterTaskInput, filtered: boolean) => (
      <QueryClientProvider client={queryClient}>
        <TasksView input={input} filtered={filtered} />
      </QueryClientProvider>
    )
    const { container, rerender } = render(view({}, false))
    expect(await screen.findByText('Slack')).toBeInTheDocument()
    const announcer = container.querySelector('[aria-live="polite"]')
    expect(announcer).toBeEmptyDOMElement()

    let resolve: (value: unknown) => void = () => undefined
    tasksRequestMock().mockImplementation(
      () =>
        new Promise((settle) => {
          resolve = settle
        }),
    )
    rerender(view({ status: 'IN_PROGRESS' }, true))
    // The old board is still standing in for the results.
    expect(announcer).toBeEmptyDOMElement()

    act(() => {
      resolve({ tasks: makeFixtureTasks().filter((task) => task.status === 'IN_PROGRESS') })
    })
    await vi.waitFor(() => {
      expect(announcer).toHaveTextContent('2 tasks match your filters.')
    })
  })

  it('announces the count again when another filter matches as many tasks', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const view = (input: FilterTaskInput) => (
      <QueryClientProvider client={queryClient}>
        <TasksView input={input} filtered />
      </QueryClientProvider>
    )
    const { container, rerender } = render(view({ status: 'TODO' }))
    // The announcer is part of the loaded results, not the skeleton.
    const announcer = await vi.waitFor(() => {
      const found = container.querySelector('[aria-live="polite"]')
      expect(found).toHaveTextContent('4 tasks match your filters.')
      return found
    })
    rerender(view({ status: 'DONE' }))
    await vi.waitFor(() => {
      expect(announcer).toHaveTextContent('4 tasks match your filters.')
    })
    const said = announcer?.textContent

    // Back to a filter already in the cache: same count, shown at once.
    rerender(view({ status: 'TODO' }))

    expect(announcer).toHaveTextContent('4 tasks match your filters.')
    expect(announcer?.textContent).not.toBe(said)
  })

  describe('focus when the last task leaves', () => {
    function renderOneTask() {
      const [task] = makeFixtureTasks()
      tasksRequestMock().mockResolvedValue({ tasks: [task] })
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const result = render(
        <QueryClientProvider client={queryClient}>
          <TasksView input={{}} />
        </QueryClientProvider>,
      )
      return { ...result, queryClient }
    }

    it('moves focus to the results instead of dropping it to the page', async () => {
      const { container, queryClient } = renderOneTask()
      ;(await screen.findByRole('button', { name: 'Task options for Slack' })).focus()

      act(() => {
        queryClient.setQueryData(taskKeys.list({}), { tasks: [] })
      })

      expect(await screen.findByText('No tasks found')).toBeInTheDocument()
      expect(document.activeElement).toBe(container.querySelector('[tabindex="-1"]'))
    })

    it('leaves focus alone when it is outside the board', async () => {
      const { queryClient } = renderOneTask()
      await screen.findByText('Slack')
      const outside = document.createElement('button')
      document.body.append(outside)
      outside.focus()

      act(() => {
        queryClient.setQueryData(taskKeys.list({}), { tasks: [] })
      })

      expect(await screen.findByText('No tasks found')).toBeInTheDocument()
      expect(outside).toHaveFocus()
      outside.remove()
    })

    it('does not take focus when the board loads empty', async () => {
      tasksRequestMock().mockResolvedValue({ tasks: [] })
      renderView({})

      expect(await screen.findByText('No tasks found')).toBeInTheDocument()
      expect(document.body).toHaveFocus()
    })
  })

  describe('clear filters', () => {
    function renderEmptyFiltered(onClearFilters?: () => void) {
      tasksRequestMock().mockResolvedValue({ tasks: [] })
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      return render(
        <QueryClientProvider client={queryClient}>
          <TasksView input={{ name: 'nothing' }} filtered onClearFilters={onClearFilters} />
        </QueryClientProvider>,
      )
    }

    it('clears the filters and keeps focus on the results', async () => {
      const onClearFilters = vi.fn()
      const { container } = renderEmptyFiltered(onClearFilters)
      const user = userEvent.setup()
      await user.click(await screen.findByRole('button', { name: 'Clear filters' }))

      expect(onClearFilters).toHaveBeenCalledOnce()
      // The button goes away with the empty state; focus must not fall to <body>.
      expect(document.activeElement).toBe(container.querySelector('[tabindex="-1"]'))
    })

    it('offers no button when the page cannot clear the filters', async () => {
      renderEmptyFiltered()
      expect(await screen.findByText('No tasks match your filters')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument()
    })
  })

  describe('sort order', () => {
    function renderSorted(sort: TaskSort | null) {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      render(
        <QueryClientProvider client={queryClient}>
          <TasksView input={{}} sort={sort} />
        </QueryClientProvider>,
      )
    }

    /** Names of the in-progress cards, top to bottom. */
    const inProgressNames = async () => {
      const column = await screen.findByRole('region', { name: 'In Progress' })
      await within(column).findByText('Tesla')
      return within(column)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
    }

    it('keeps the board position order without a sort', async () => {
      renderSorted(null)
      // Tesla sits at position 1, Samsung at position 2.
      expect(await inProgressNames()).toEqual(['Tesla', 'Samsung'])
    })

    it('reorders every column by the chosen sort', async () => {
      renderSorted('name')
      expect(await inProgressNames()).toEqual(['Samsung', 'Tesla'])
    })
  })
})
