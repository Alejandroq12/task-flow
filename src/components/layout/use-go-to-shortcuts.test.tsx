import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { GO_TO_TIMEOUT_MS, useGoToShortcuts } from '@/components/layout/use-go-to-shortcuts'

afterEach(() => {
  vi.useRealTimers()
})

/** Mounts the hook and shows the current path so tests can see where it went. */
function Shell() {
  useGoToShortcuts()
  const { pathname } = useLocation()
  return (
    <>
      <p data-testid="path">{pathname}</p>
      <input aria-label="Field" />
    </>
  )
}

function renderShell(path = '/my-task') {
  const router = createMemoryRouter([{ path: '*', element: <Shell /> }], {
    initialEntries: [path],
  })
  render(<RouterProvider router={router} />)
}

const path = () => screen.getByTestId('path')

describe('useGoToShortcuts', () => {
  it.each([
    ['d', '/'],
    ['m', '/my-task'],
    ['s', '/settings'],
  ])('goes to the page for g then %s', async (key, expected) => {
    const user = userEvent.setup()
    renderShell('/elsewhere')
    await user.keyboard(`g${key}`)
    expect(path().textContent).toBe(expected)
  })

  it('accepts capitals, typed with Shift or Caps Lock', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.keyboard('{Shift>}G{/Shift}{Shift>}S{/Shift}')
    expect(path().textContent).toBe('/settings')
  })

  it('does nothing for the second key alone', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.keyboard('s')
    expect(path().textContent).toBe('/my-task')
  })

  it('is cancelled by any other key in between', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.keyboard('gxs')
    expect(path().textContent).toBe('/my-task')
  })

  it('is cancelled by a pause after g', async () => {
    vi.useFakeTimers()
    renderShell()
    fireEvent.keyDown(window, { key: 'g' })
    act(() => {
      vi.advanceTimersByTime(GO_TO_TIMEOUT_MS)
    })
    await act(async () => {
      fireEvent.keyDown(window, { key: 's' })
      await Promise.resolve()
    })
    expect(path().textContent).toBe('/my-task')
  })

  it('stands down while typing in a field', async () => {
    const user = userEvent.setup()
    renderShell()
    const field = screen.getByRole('textbox', { name: 'Field' })
    await user.type(field, 'gs')
    expect(field).toHaveValue('gs')
    expect(path().textContent).toBe('/my-task')
  })

  it('ignores the sequence with a modifier held', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.keyboard('{Control>}g{/Control}s')
    expect(path().textContent).toBe('/my-task')
  })
})
