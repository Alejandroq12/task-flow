import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { useClearTaskFilters } from '@/features/tasks/use-clear-task-filters'

function ClearButton() {
  const clearFilters = useClearTaskFilters()
  return (
    <button type="button" onClick={clearFilters}>
      Clear
    </button>
  )
}

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <ClearButton /> },
      { path: '/other', element: <p>Other page</p> },
    ],
    { initialEntries: ['/other', url], initialIndex: 1 },
  )
  render(<RouterProvider router={router} />)
  return { router, user: userEvent.setup() }
}

describe('useClearTaskFilters', () => {
  it('removes every filter but keeps the sort and unrelated params', async () => {
    const { router, user } = renderAt(
      '/?q=slack&status=TODO&estimate=TWO&tags=IOS&due=2026-08-12&owner=user-1&sort=name&view=x',
    )
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(router.state.location.search).toBe('?sort=name&view=x')
  })

  it('replaces the history entry so Back does not restore the filters', async () => {
    const { router, user } = renderAt('/?status=TODO')
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(router.state.historyAction).toBe('REPLACE')

    await router.navigate(-1)
    expect(await screen.findByText('Other page')).toBeInTheDocument()
  })
})
