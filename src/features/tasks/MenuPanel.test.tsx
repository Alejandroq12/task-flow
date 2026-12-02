import { afterEach, describe, expect, it, vi } from 'vitest'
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

  it('jumps to the next option starting with a typed letter', async () => {
    const user = userEvent.setup()
    render(
      <MenuPanel title="Assign To..." className="">
        <button type="button">Ana</button>
        <button type="button">Bob</button>
        <button type="button">Alex</button>
      </MenuPanel>,
    )
    screen.getByRole('button', { name: 'Ana' }).focus()

    await user.keyboard('a')
    expect(screen.getByRole('button', { name: 'Alex' })).toHaveFocus()

    await user.keyboard('A')
    expect(screen.getByRole('button', { name: 'Ana' })).toHaveFocus()

    await user.keyboard('b')
    expect(screen.getByRole('button', { name: 'Bob' })).toHaveFocus()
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

  it('enters the options from either end when none is focused yet', async () => {
    const user = userEvent.setup()
    renderPanel()
    const group = screen.getByRole('group', { name: 'Estimate' })
    group.tabIndex = -1
    group.focus()

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus()

    group.focus()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('button', { name: 'Four' })).toHaveFocus()
  })

  it('leaves other keys to the browser', () => {
    renderPanel()
    const one = screen.getByRole('button', { name: 'One' })
    one.focus()

    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    one.dispatchEvent(tab)

    expect(tab.defaultPrevented).toBe(false)
    expect(one).toHaveFocus()
  })

  it('leaves arrow, Home and End chords with a modifier key alone', async () => {
    const user = userEvent.setup()
    renderPanel()
    const one = screen.getByRole('button', { name: 'One' })
    one.focus()

    await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
    await user.keyboard('{Control>}{End}{/Control}')
    await user.keyboard('{Meta>}{ArrowUp}{/Meta}')

    expect(one).toHaveFocus()
  })

  describe('type-ahead', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    function renderPeople() {
      render(
        <MenuPanel title="Assign To..." className="">
          <button type="button">Sam Lee</button>
          <button type="button">Sara Kim</button>
          <button type="button">Ned</button>
          <button type="button">Nora</button>
        </MenuPanel>,
      )
    }

    it('matches every letter typed in quick succession', async () => {
      const user = userEvent.setup()
      renderPeople()
      screen.getByRole('button', { name: 'Ned' }).focus()

      await user.keyboard('s')
      expect(screen.getByRole('button', { name: 'Sam Lee' })).toHaveFocus()

      // "sa" still matches the focused option, so focus stays put.
      await user.keyboard('a')
      expect(screen.getByRole('button', { name: 'Sam Lee' })).toHaveFocus()

      await user.keyboard('r')
      expect(screen.getByRole('button', { name: 'Sara Kim' })).toHaveFocus()
    })

    it('starts a new search after a pause', async () => {
      vi.useFakeTimers({ toFake: ['performance'] })
      const user = userEvent.setup()
      renderPeople()
      screen.getByRole('button', { name: 'Sam Lee' }).focus()

      await user.keyboard('n')
      expect(screen.getByRole('button', { name: 'Ned' })).toHaveFocus()

      vi.advanceTimersByTime(600)
      // Alone, "o" matches nothing, so focus does not move to "Nora".
      await user.keyboard('o')
      expect(screen.getByRole('button', { name: 'Ned' })).toHaveFocus()
    })

    it('matches digits, as in the estimate menu', async () => {
      const user = userEvent.setup()
      render(
        <MenuPanel title="Estimate" className="">
          <button type="button">0 Points</button>
          <button type="button">1 Point</button>
          <button type="button">2 Points</button>
          <button type="button">4 Points</button>
        </MenuPanel>,
      )
      screen.getByRole('button', { name: '0 Points' }).focus()

      await user.keyboard('4')

      expect(screen.getByRole('button', { name: '4 Points' })).toHaveFocus()
    })

    it('ignores accents on either side', async () => {
      const user = userEvent.setup()
      render(
        <MenuPanel title="Assign To..." className="">
          <button type="button">Ana</button>
          <button type="button">Émile</button>
          <button type="button">Eva</button>
        </MenuPanel>,
      )
      screen.getByRole('button', { name: 'Ana' }).focus()

      await user.keyboard('e')
      expect(screen.getByRole('button', { name: 'Émile' })).toHaveFocus()

      await user.keyboard('{ArrowUp}')
      await user.keyboard('é')
      expect(screen.getByRole('button', { name: 'Émile' })).toHaveFocus()

      await user.keyboard('é')
      expect(screen.getByRole('button', { name: 'Eva' })).toHaveFocus()
    })

    it('wraps around to find a match above the focused option', async () => {
      const user = userEvent.setup()
      renderPeople()
      screen.getByRole('button', { name: 'Nora' }).focus()

      await user.keyboard('s')

      expect(screen.getByRole('button', { name: 'Sam Lee' })).toHaveFocus()
    })

    it('stays put when no option matches', async () => {
      const user = userEvent.setup()
      renderPeople()
      screen.getByRole('button', { name: 'Ned' }).focus()

      await user.keyboard('z')

      expect(screen.getByRole('button', { name: 'Ned' })).toHaveFocus()
    })

    it('takes a space typed mid-search as part of it', async () => {
      const user = userEvent.setup()
      const pick = vi.fn()
      render(
        <MenuPanel title="Assign To..." className="">
          <button type="button" onClick={pick}>
            Sam Lee
          </button>
          <button type="button" onClick={pick}>
            Sam Long
          </button>
          <button type="button">Ned</button>
        </MenuPanel>,
      )
      screen.getByRole('button', { name: 'Ned' }).focus()

      await user.keyboard('sam lo')

      expect(screen.getByRole('button', { name: 'Sam Long' })).toHaveFocus()
      expect(pick).not.toHaveBeenCalled()
    })

    it('still presses the focused option with a space outside a search', async () => {
      const user = userEvent.setup()
      const pick = vi.fn()
      render(
        <MenuPanel title="Assign To..." className="">
          <button type="button" onClick={pick}>
            Sam Lee
          </button>
        </MenuPanel>,
      )
      screen.getByRole('button', { name: 'Sam Lee' }).focus()

      await user.keyboard(' ')

      expect(pick).toHaveBeenCalledTimes(1)
    })

    it('ends a search when focus moves by arrow key', async () => {
      const user = userEvent.setup()
      const pick = vi.fn()
      render(
        <MenuPanel title="Assign To..." className="">
          <button type="button">Sam Lee</button>
          <button type="button" onClick={pick}>
            Sara Kim
          </button>
        </MenuPanel>,
      )
      screen.getByRole('button', { name: 'Sara Kim' }).focus()

      await user.keyboard('s{ArrowDown} ')

      expect(screen.getByRole('button', { name: 'Sara Kim' })).toHaveFocus()
      expect(pick).toHaveBeenCalledTimes(1)
    })

    it('ignores letters typed with a modifier key', async () => {
      const user = userEvent.setup()
      renderPeople()
      screen.getByRole('button', { name: 'Sam Lee' }).focus()

      await user.keyboard('{Control>}n{/Control}')

      expect(screen.getByRole('button', { name: 'Sam Lee' })).toHaveFocus()
    })
  })
})
