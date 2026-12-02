import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { Sidebar } from '@/components/layout/Sidebar'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/**
 * Gives every element a box, as a browser would, except the shortcuts button,
 * which is display:none below lg. jsdom lays nothing out.
 */
function stubMobileLayoutBoxes() {
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    const hidden = this.textContent.includes('Keyboard shortcuts')
    return { length: hidden ? 0 : 1 } as DOMRectList
  })
}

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

  it('keeps focus on the page link when the drawer closes at desktop width', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
    const { setOpen } = renderSidebar(false, vi.fn(), '/my-task')
    const opener = screen.getByRole('button', { name: 'Opener' })
    opener.focus()
    setOpen(true)
    screen.getByRole('button', { name: 'Close navigation' }).focus()

    // At desktop width the header trigger is display:none, so focus() does nothing.
    vi.spyOn(opener, 'focus').mockImplementation(() => undefined)
    setOpen(false)
    expect(screen.getByRole('link', { name: /my task/i })).toHaveFocus()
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

describe('Sidebar drawer focus trap', () => {
  it('wraps Tab from the last link to the Close button and back', async () => {
    const user = userEvent.setup()
    stubMobileLayoutBoxes()
    renderSidebar(true)
    const close = screen.getByRole('button', { name: 'Close navigation' })
    const settings = screen.getByRole('link', { name: /settings/i })

    settings.focus()
    await user.tab()
    expect(close).toHaveFocus()

    await user.tab({ shift: true })
    expect(settings).toHaveFocus()
  })

  it('leaves Tab alone while the drawer is closed', async () => {
    const user = userEvent.setup()
    stubMobileLayoutBoxes()
    renderSidebar(false)
    screen.getByRole('link', { name: /settings/i }).focus()
    await user.tab()
    // On to the next control (visible at desktop width), not back to the top.
    expect(screen.getByRole('button', { name: 'Keyboard shortcuts' })).toHaveFocus()
  })
})

describe('Sidebar navigation', () => {
  it('labels the nav and marks only the current page link', () => {
    renderSidebar(false, vi.fn(), '/my-task')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Dashboard', 'My Task', 'Settings'])
    expect(within(nav).getByRole('link', { name: /my task/i })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(nav).getByRole('link', { name: /dashboard/i })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('adds the nav as the only landmark, with no complementary one around it', () => {
    renderSidebar(false)
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('marks no link on a page outside the nav', () => {
    renderSidebar(false, vi.fn(), '/unknown')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const link of within(nav).getAllByRole('link')) {
      expect(link).not.toHaveAttribute('aria-current')
    }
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
