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
  return router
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

  it('adds a history entry when it changes page', async () => {
    const user = userEvent.setup()
    const router = renderShell('/my-task')
    await user.keyboard('gd')
    expect(router.state.historyAction).toBe('PUSH')
  })

  it('replaces the entry when already on that page, as a nav link does', async () => {
    const user = userEvent.setup()
    const router = renderShell('/')
    await user.keyboard('gd')
    expect(path().textContent).toBe('/')
    expect(router.state.historyAction).toBe('REPLACE')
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

  it('starts over on a second g, so g g d still goes to Dashboard', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.keyboard('ggd')
    expect(path().textContent).toBe('/')
  })

  it('gives a second g a fresh pause before it times out', async () => {
    vi.useFakeTimers()
    renderShell()
    fireEvent.keyDown(window, { key: 'g' })
    act(() => {
      vi.advanceTimersByTime(GO_TO_TIMEOUT_MS - 1)
    })
    fireEvent.keyDown(window, { key: 'g' })
    act(() => {
      vi.advanceTimersByTime(GO_TO_TIMEOUT_MS - 1)
    })
    // Past the first g's deadline, still inside the second's. Real timers from
    // here so the navigation settles as in the tests above.
    vi.useRealTimers()
    await userEvent.setup().keyboard('s')
    expect(path().textContent).toBe('/settings')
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

  it('leaves letters typed in an open menu to the menu', async () => {
    const user = userEvent.setup()
    renderShell()
    const trigger = document.createElement('button')
    trigger.setAttribute('aria-expanded', 'true')
    trigger.setAttribute('aria-controls', 'menu')
    const menu = document.createElement('div')
    menu.id = 'menu'
    const option = document.createElement('button')
    option.textContent = 'Option'
    menu.append(option)
    document.body.append(trigger, menu)
    try {
      option.focus()
      await user.keyboard('gs')
      expect(path().textContent).toBe('/my-task')
    } finally {
      trigger.remove()
      menu.remove()
    }
  })

  it('treats a keydown with no key, as autofill sends, as some other key', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.keyboard('g')
    // A bare Event, like autofill's: no key, no modifier flags.
    act(() => {
      window.dispatchEvent(new Event('keydown'))
    })
    await user.keyboard('s')
    expect(path().textContent).toBe('/my-task')
  })

  it('ignores the sequence with a modifier held', async () => {
    const user = userEvent.setup()
    renderShell()
    await user.keyboard('{Control>}g{/Control}s')
    expect(path().textContent).toBe('/my-task')
  })
})
