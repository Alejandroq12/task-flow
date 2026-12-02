import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MenuPanel } from '@/features/tasks/MenuPanel'

function renderPanel() {
  return render(
    <MenuPanel title="Estimate" className="">
      <button type="button">One</button>
      <button type="button" disabled>
        Two
      </button>
      <button type="button">Three</button>
      <button type="button">Four</button>
    </MenuPanel>,
  )
}

describe('MenuPanel', () => {
  it('is a group named by its title', () => {
    renderPanel()
    expect(screen.getByRole('group', { name: 'Estimate' })).toBeInTheDocument()
  })

  it('moves focus with the arrow keys, skipping disabled options and wrapping', async () => {
    const user = userEvent.setup()
    renderPanel()
    screen.getByRole('button', { name: 'One' }).focus()

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'Three' })).toHaveFocus()

    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus()

    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('button', { name: 'Four' })).toHaveFocus()
  })

  it('jumps to the first and last option with Home and End', async () => {
    const user = userEvent.setup()
    renderPanel()
    screen.getByRole('button', { name: 'Three' }).focus()

    await user.keyboard('{End}')
    expect(screen.getByRole('button', { name: 'Four' })).toHaveFocus()

    await user.keyboard('{Home}')
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus()
  })
})
