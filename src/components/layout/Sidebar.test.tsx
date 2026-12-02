import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { Sidebar } from '@/components/layout/Sidebar'

function renderSidebar(open: boolean, onClose = vi.fn(), path = '/') {
  const onShowShortcuts = vi.fn()
  const ui = (isOpen: boolean) => (
    <MemoryRouter initialEntries={[path]}>
      <button type="button">Opener</button>
      <Sidebar open={isOpen} onClose={onClose} onShowShortcuts={onShowShortcuts} />
    </MemoryRouter>
  )
  const result = render(ui(open))
  return {
    onClose,
    onShowShortcuts,
    setOpen: (isOpen: boolean) => {
      result.rerender(ui(isOpen))
    },
  }
}

describe('Sidebar drawer', () => {
  it('moves focus to the first nav link on open and back to the opener on close', () => {
    const { setOpen } = renderSidebar(false)
    const opener = screen.getByRole('button', { name: 'Opener' })
    opener.focus()

    setOpen(true)
    expect(screen.getByRole('link', { name: /dashboard/i })).toHaveFocus()

    setOpen(false)
    expect(opener).toHaveFocus()
  })

  it('focuses the link for the current page when opened', () => {
    const { setOpen } = renderSidebar(false, vi.fn(), '/my-task')
    setOpen(true)
    expect(screen.getByRole('link', { name: /my task/i })).toHaveFocus()
  })

  it('falls back to the first link on pages outside the nav', () => {
    const { setOpen } = renderSidebar(false, vi.fn(), '/unknown')
    setOpen(true)
    expect(screen.getByRole('link', { name: /dashboard/i })).toHaveFocus()
  })

  it('exposes the open drawer as a modal dialog', () => {
    const { setOpen } = renderSidebar(false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    setOpen(true)
    expect(screen.getByRole('dialog', { name: 'Navigation' })).toHaveAttribute(
      'aria-modal',
      'true',
    )
  })

  it('does not steal focus while closed', () => {
    renderSidebar(false)
    expect(document.body).toHaveFocus()
  })

  it('renders the backdrop only while open and closes from it', async () => {
    const user = userEvent.setup()
    const { onClose, setOpen } = renderSidebar(false)
    expect(screen.queryByTestId('drawer-backdrop')).not.toBeInTheDocument()

    setOpen(true)
    const backdrop = screen.getByTestId('drawer-backdrop')
    // Mouse-only: out of the tab order and the accessibility tree.
    expect(backdrop).toHaveAttribute('tabindex', '-1')
    expect(backdrop).toHaveAttribute('aria-hidden', 'true')
    await user.click(backdrop)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('offers a Close button inside the open drawer', async () => {
    const user = userEvent.setup()
    const { onClose, setOpen } = renderSidebar(false)
    expect(screen.queryByRole('button', { name: /close navigation/i })).not.toBeInTheDocument()

    setOpen(true)
    const close = screen.getByRole('button', { name: 'Close navigation' })
    expect(screen.getByRole('dialog', { name: 'Navigation' })).toContainElement(close)
    await user.click(close)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes when a nav link is followed', async () => {
    const user = userEvent.setup()
    const { onClose } = renderSidebar(true)
    await user.click(screen.getByRole('link', { name: /settings/i }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('Sidebar shortcuts button', () => {
  it('opens the shortcuts dialog and advertises the ? key', async () => {
    const user = userEvent.setup()
    const { onShowShortcuts } = renderSidebar(false)
    const button = screen.getByRole('button', { name: 'Keyboard shortcuts' })
    expect(button).toHaveAttribute('aria-keyshortcuts', '?')

    await user.click(button)
    expect(onShowShortcuts).toHaveBeenCalledOnce()
  })
})
