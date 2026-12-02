import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { Sidebar } from '@/components/layout/Sidebar'

function renderSidebar(open: boolean, onClose = vi.fn(), path = '/') {
  const ui = (isOpen: boolean) => (
    <MemoryRouter initialEntries={[path]}>
      <button type="button">Opener</button>
      <Sidebar open={isOpen} onClose={onClose} />
    </MemoryRouter>
  )
  const result = render(ui(open))
  return {
    onClose,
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
    expect(screen.queryByRole('button', { name: /close navigation/i })).not.toBeInTheDocument()

    setOpen(true)
    await user.click(screen.getByRole('button', { name: /close navigation/i }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes when a nav link is followed', async () => {
    const user = userEvent.setup()
    const { onClose } = renderSidebar(true)
    await user.click(screen.getByRole('link', { name: /settings/i }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})
