import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TasksView } from '@/features/tasks/TasksView'
import { makeFixtureTasks, tasksRequestMock } from '@/test/fixtures'
import type { FilterTaskInput } from '@/graphql/generated/graphql'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  tasksRequestMock().mockReset()
  tasksRequestMock().mockResolvedValue({ tasks: makeFixtureTasks() })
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

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be refreshed/i)
    expect(screen.getByText('Slack')).toBeInTheDocument()
  })
})
