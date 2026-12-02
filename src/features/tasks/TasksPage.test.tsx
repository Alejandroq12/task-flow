import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { NotificationsProvider } from '@/components/ui/notifications'
import { TasksPage } from '@/features/tasks/TasksPage'
import { mockApiResponses, tasksRequestMock } from '@/test/fixtures'
import { createTestQueryClient } from '@/test/query'
import type { BoardLayout, ViewLayoutContext } from '@/components/layout/view-layout'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  tasksRequestMock().mockReset()
  mockApiResponses()
})

afterEach(() => {
  onlineManager.setOnline(true)
})

function renderPage() {
  const setLayout = vi.fn<(layout: BoardLayout) => void>()
  /** Stands in for Layout, which provides the grid/list choice to its routes. */
  function LayoutStub() {
    const context: ViewLayoutContext = { layout: 'grid', setLayout }
    return <Outlet context={context} />
  }
  const router = createMemoryRouter(
    [
      {
        element: <LayoutStub />,
        children: [
          {
            path: '/',
            element: (
              <TasksPage title="Board">
                <p>Page content</p>
              </TasksPage>
            ),
          },
        ],
      },
    ],
    { initialEntries: ['/'] },
  )
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <NotificationsProvider>
        <RouterProvider router={router} />
      </NotificationsProvider>
    </QueryClientProvider>,
  )
  return { setLayout }
}

describe('TasksPage', () => {
  it('names the page in a heading and the browser tab', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Board' })).toBeInTheDocument()
    expect(document.title).toBe('Board · Task Flow')
    expect(screen.getByText('Page content')).toBeInTheDocument()
  })

  it('switches the shared layout from the toolbar', async () => {
    const { setLayout } = renderPage()
    await userEvent.setup().click(screen.getByRole('button', { name: /list view/i }))
    expect(setLayout).toHaveBeenCalledWith('list')
  })

  it('shows the offline notice only while offline', () => {
    renderPage()
    expect(screen.queryByText('You are offline.')).not.toBeInTheDocument()

    act(() => {
      onlineManager.setOnline(false)
    })
    expect(screen.getByText('You are offline.')).toBeInTheDocument()
  })
})
