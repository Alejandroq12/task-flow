import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { Toolbar } from '@/features/tasks/Toolbar'
import type { BoardLayout } from '@/components/layout/view-layout'

// The real modal needs the API, the query client and notifications; the
// toolbar only decides when it is open, so a stand-in dialog is enough here.
vi.mock('@/features/tasks/CreateTaskModal', () => ({
  CreateTaskModal: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog" aria-modal="true" aria-label="Create task">
      <button type="button" onClick={onClose}>
        Cancel
      </button>
    </div>
  ),
}))

function renderToolbar(layout: BoardLayout = 'grid', extra: ReactNode = null) {
  const onLayoutChange = vi.fn<(layout: BoardLayout) => void>()
  render(
    <>
      <Toolbar layout={layout} onLayoutChange={onLayoutChange} />
      {extra}
    </>,
  )
  return { onLayoutChange, user: userEvent.setup() }
}

// jsdom applies no Tailwind, so both the mobile and the desktop controls render.
const layoutGroups = () => screen.getAllByRole('group', { name: 'Layout' })

describe('Toolbar layout switch', () => {
  it('marks the current layout as pressed on the mobile tabs', () => {
    renderToolbar('list')
    const [mobile] = layoutGroups()
    if (mobile === undefined) throw new Error('mobile layout tabs not rendered')
    expect(within(mobile).getByRole('button', { name: 'Task' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(mobile).getByRole('button', { name: 'Dashboard' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('marks the current layout as pressed on the desktop toggles', () => {
    renderToolbar('grid')
    expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('reports the layout picked on either control', async () => {
    const { onLayoutChange, user } = renderToolbar('grid')
    await user.click(screen.getByRole('button', { name: 'List view' }))
    await user.click(screen.getByRole('button', { name: 'Dashboard' }))
    expect(onLayoutChange.mock.calls).toEqual([['list'], ['grid']])
  })
})

describe('Toolbar add task', () => {
  it('opens and closes the create dialog from the add buttons', async () => {
    const { user } = renderToolbar()
    const addButtons = screen.getAllByRole('button', { name: 'Add task' })
    expect(addButtons).toHaveLength(2)

    for (const button of addButtons) {
      expect(button).toHaveAttribute('aria-haspopup', 'dialog')
      await user.click(button)
      const dialog = screen.getByRole('dialog', { name: 'Create task' })
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    }
  })

  it('advertises the N shortcut on the add buttons', () => {
    renderToolbar()
    for (const button of screen.getAllByRole('button', { name: 'Add task' })) {
      expect(button).toHaveAttribute('aria-keyshortcuts', 'N')
    }
  })

  it('opens the create dialog when N is pressed', async () => {
    const { user } = renderToolbar()
    await user.keyboard('n')
    expect(screen.getByRole('dialog', { name: 'Create task' })).toBeInTheDocument()
  })

  it('accepts an upper-case N', async () => {
    const { user } = renderToolbar()
    await user.keyboard('N')
    expect(screen.getByRole('dialog', { name: 'Create task' })).toBeInTheDocument()
  })

  it('ignores N while typing in a field', async () => {
    const { user } = renderToolbar('grid', <input aria-label="Notes" />)
    await user.type(screen.getByRole('textbox', { name: 'Notes' }), 'n')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveValue('n')
  })

  it('ignores N combined with a modifier key', async () => {
    const { user } = renderToolbar()
    await user.keyboard('{Control>}n{/Control}')
    await user.keyboard('{Meta>}n{/Meta}')
    await user.keyboard('{Alt>}n{/Alt}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ignores the repeats of a held-down N', () => {
    renderToolbar()
    fireEvent.keyDown(document.body, { key: 'n', repeat: true })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('survives the key-less keydown events that browser autofill sends', () => {
    renderToolbar()
    const onError = vi.fn()
    window.addEventListener('error', onError)
    const event = new KeyboardEvent('keydown', { bubbles: true })
    Object.defineProperty(event, 'key', { value: undefined })
    document.body.dispatchEvent(event)
    window.removeEventListener('error', onError)

    // jsdom reports a listener's exception as an error event on the window.
    expect(onError).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stops handling N once unmounted', () => {
    const { unmount } = render(<Toolbar layout="grid" onLayoutChange={vi.fn()} />)
    // A handled shortcut is default-prevented, so dispatch reports false.
    expect(fireEvent.keyDown(document.body, { key: 'n' })).toBe(false)
    unmount()
    expect(fireEvent.keyDown(document.body, { key: 'n' })).toBe(true)
  })

  it('ignores N while another modal dialog is open', async () => {
    const { user } = renderToolbar(
      'grid',
      <div role="dialog" aria-modal="true" aria-label="Edit task" />,
    )
    await user.keyboard('n')
    expect(screen.queryByRole('dialog', { name: 'Create task' })).not.toBeInTheDocument()
  })

  it('ignores an N press another control already handled', async () => {
    const { user } = renderToolbar(
      'grid',
      <button
        type="button"
        onKeyDown={(event) => {
          event.preventDefault()
        }}
      >
        Menu option
      </button>,
    )
    await user.click(screen.getByRole('button', { name: 'Menu option' }))
    await user.keyboard('n')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ignores N while focus is inside an open filter panel', async () => {
    const { user } = renderToolbar(
      'grid',
      <div>
        <button type="button" aria-expanded="true" aria-controls="owner-panel">
          Owner
        </button>
        <div id="owner-panel">
          <button type="button">Zoe Park</button>
        </div>
      </div>,
    )
    await user.click(screen.getByRole('button', { name: 'Zoe Park' }))
    await user.keyboard('n')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('still opens the dialog from a control beside an expanded button', async () => {
    const { user } = renderToolbar(
      'grid',
      <div>
        <button type="button" aria-expanded="true" aria-controls="search-field">
          Close search
        </button>
        <input id="search-field" aria-label="Search" />
        <button type="button">Notifications</button>
      </div>,
    )
    await user.click(screen.getByRole('button', { name: 'Notifications' }))
    await user.keyboard('n')
    expect(screen.getByRole('dialog', { name: 'Create task' })).toBeInTheDocument()
  })

  it('still opens the dialog from a chip whose panel is open', async () => {
    const { user } = renderToolbar(
      'grid',
      <div>
        <button type="button" aria-expanded="true" aria-controls="owner-panel">
          Owner
        </button>
        <div id="owner-panel">
          <button type="button">Zoe Park</button>
        </div>
      </div>,
    )
    await user.click(screen.getByRole('button', { name: 'Owner' }))
    await user.keyboard('n')
    expect(screen.getByRole('dialog', { name: 'Create task' })).toBeInTheDocument()
  })
})
