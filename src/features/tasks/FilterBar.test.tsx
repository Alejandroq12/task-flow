import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { FilterBar } from '@/features/tasks/FilterBar'
import { UsersDocument } from '@/features/tasks/queries'
import { holdRequest, makeFixtureUsers, tasksRequestMock } from '@/test/fixtures'
import { createQueryWrapper } from '@/test/query'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-06T12:00:00'))
  tasksRequestMock().mockReset()
  tasksRequestMock().mockImplementation((document: unknown) =>
    document === UsersDocument
      ? Promise.resolve({ users: makeFixtureUsers() })
      : Promise.reject(new Error('unexpected request')),
  )
})

afterEach(() => {
  vi.useRealTimers()
})

/** Shows the router's current query string so tests can assert on the URL. */
function CurrentSearch() {
  const { search } = useLocation()
  return <output aria-label="Current search">{search}</output>
}

function renderBar(url = '/') {
  const { wrapper: QueryWrapper } = createQueryWrapper()
  render(
    <QueryWrapper>
      <MemoryRouter initialEntries={[url]}>
        <FilterBar />
        <CurrentSearch />
      </MemoryRouter>
    </QueryWrapper>,
  )
  return userEvent.setup()
}

const currentParams = () =>
  new URLSearchParams(screen.getByRole('status', { name: 'Current search' }).textContent)

const chip = (name: string | RegExp) => screen.getByRole('button', { name, expanded: false })
const openChip = (name: string | RegExp) => screen.getByRole('button', { name, expanded: true })
const panel = (title: string) => screen.getByRole('group', { name: title })

describe('FilterBar chips', () => {
  it('shows every filter and the sort order as collapsed chips', () => {
    renderBar()
    const bar = screen.getByRole('group', { name: 'Filter and sort tasks' })
    for (const name of ['Status', 'Estimate', 'Tags', 'Due date', 'Owner', 'Sort']) {
      expect(within(bar).getByRole('button', { name, expanded: false })).toBeInTheDocument()
    }
    expect(screen.queryByRole('button', { name: /^Clear filters/ })).not.toBeInTheDocument()
  })

  it('labels active chips with the filter name and the chosen value', () => {
    renderBar('/?status=IN_PROGRESS&estimate=EIGHT&tags=REACT,IOS&due=2026-08-06&sort=name')
    expect(chip('Status: In Progress')).toBeInTheDocument()
    expect(chip('Estimate: 8 Points')).toBeInTheDocument()
    expect(chip('Tags: REACT, IOS')).toBeInTheDocument()
    expect(chip('Due date: Aug. 6 2026')).toBeInTheDocument()
    expect(chip('Sort: Name (A–Z)')).toBeInTheDocument()
  })

  it('treats malformed URL values as unset', () => {
    renderBar('/?status=NOPE&estimate=8&due=2026-02-30&sort=random')
    expect(chip('Status')).toBeInTheDocument()
    expect(chip('Estimate')).toBeInTheDocument()
    expect(chip('Due date')).toBeInTheDocument()
    expect(chip('Sort')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Clear filters/ })).not.toBeInTheDocument()
  })

  it('opens one panel at a time', async () => {
    const user = renderBar()
    await user.click(chip('Status'))
    expect(panel('Status')).toBeInTheDocument()

    await user.click(chip('Estimate'))
    expect(panel('Estimate')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument()
  })

  it('toggles a panel closed from its own chip', async () => {
    const user = renderBar()
    await user.click(chip('Status'))
    await user.click(openChip('Status'))
    expect(screen.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument()
  })
})

describe('FilterBar single-choice filters', () => {
  it('writes the picked status to the URL and closes the panel', async () => {
    const user = renderBar()
    await user.click(chip('Status'))
    await user.click(within(panel('Status')).getByRole('button', { name: 'To Do' }))

    expect(currentParams().get('status')).toBe('TODO')
    expect(screen.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument()
    expect(chip('Status: To Do')).toHaveFocus()
  })

  it('marks the current value as pressed and clears it when picked again', async () => {
    const user = renderBar('/?estimate=TWO')
    await user.click(chip('Estimate: 2 Points'))
    const selected = within(panel('Estimate')).getByRole('button', { name: '2 Points' })
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    expect(within(panel('Estimate')).getByRole('button', { name: '1 Point' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    await user.click(selected)
    expect(currentParams().has('estimate')).toBe(false)
    expect(chip('Estimate')).toHaveFocus()
  })

  it('can be driven entirely from the keyboard', async () => {
    const user = renderBar()
    await user.tab()
    expect(chip('Status')).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.tab()
    expect(within(panel('Status')).getByRole('button', { name: 'Backlog' })).toHaveFocus()

    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(currentParams().get('status')).toBe('IN_PROGRESS')
    expect(chip('Status: In Progress')).toHaveFocus()
  })

  it('opens a panel with ArrowDown straight onto the current value', async () => {
    const user = renderBar('/?estimate=FOUR')
    await user.tab()
    await user.tab()
    expect(chip('Estimate: 4 Points')).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(openChip('Estimate: 4 Points')).toBeInTheDocument()
    expect(within(panel('Estimate')).getByRole('button', { name: '4 Points' })).toHaveFocus()
  })

  it('keeps unrelated params when a filter changes', async () => {
    const user = renderBar('/?q=slack&layout=grid')
    await user.click(chip('Status'))
    await user.click(within(panel('Status')).getByRole('button', { name: 'Done' }))
    const params = currentParams()
    expect(params.get('q')).toBe('slack')
    expect(params.get('layout')).toBe('grid')
    expect(params.get('status')).toBe('DONE')
  })
})

describe('FilterBar tags', () => {
  it('toggles several tags without closing the panel', async () => {
    const user = renderBar()
    await user.click(chip('Tags'))
    await user.click(within(panel('Tags')).getByRole('button', { name: 'RAILS' }))
    await user.click(within(panel('Tags')).getByRole('button', { name: 'IOS' }))

    expect(panel('Tags')).toBeInTheDocument()
    expect(within(panel('Tags')).getByRole('button', { name: 'RAILS' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Stored in canonical order, whatever order they were clicked in.
    expect(currentParams().get('tags')).toBe('IOS,RAILS')
    expect(openChip('Tags: IOS, RAILS')).toBeInTheDocument()
  })

  it('counts the tags once more than two are picked', async () => {
    const user = renderBar('/?tags=IOS,REACT,RAILS')
    await user.click(chip('Tags: 3 tags'))
    for (const name of ['IOS', 'REACT', 'RAILS']) {
      expect(within(panel('Tags')).getByRole('button', { name })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    }
  })

  it('drops the param once the last tag is deselected', async () => {
    const user = renderBar('/?tags=NODE_JS')
    await user.click(chip('Tags: NODE JS'))
    await user.click(within(panel('Tags')).getByRole('button', { name: 'NODE JS' }))
    expect(currentParams().has('tags')).toBe(false)
  })
})

describe('FilterBar due date', () => {
  it('sets the day picked in the desktop calendar', async () => {
    const user = renderBar()
    await user.click(chip('Due date'))
    const [calendar] = screen.getAllByRole('dialog', { name: 'Choose due date' })
    if (calendar === undefined) throw new Error('desktop calendar not rendered')
    await user.click(within(calendar).getByRole('button', { name: /August 20, 2026/ }))

    expect(currentParams().get('due')).toBe('2026-08-20')
    expect(chip('Due date: Aug. 20 2026')).toHaveFocus()
  })

  it('confirms the staged day from the mobile dialog', async () => {
    const user = renderBar()
    await user.click(chip('Due date'))
    const dialogs = screen.getAllByRole('dialog', { name: 'Choose due date' })
    const mobile = dialogs.at(-1)
    if (mobile === undefined) throw new Error('mobile dialog not rendered')
    await user.click(within(mobile).getByRole('button', { name: 'OK' }))

    expect(currentParams().get('due')).toBe('2026-08-06')
    expect(chip('Due date: Aug. 6 2026')).toHaveFocus()
  })

  it('cancels the mobile dialog without touching the URL', async () => {
    const user = renderBar('/?due=2026-08-10')
    await user.click(chip('Due date: Aug. 10 2026'))
    const mobile = screen.getAllByRole('dialog', { name: 'Choose due date' }).at(-1)
    if (mobile === undefined) throw new Error('mobile dialog not rendered')
    await user.click(within(mobile).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(currentParams().get('due')).toBe('2026-08-10')
    expect(chip('Due date: Aug. 10 2026')).toHaveFocus()
  })

  it('moves focus into the calendar on today when nothing is picked', async () => {
    const user = renderBar()
    await user.click(chip('Due date'))
    const [calendar] = screen.getAllByRole('dialog', { name: 'Choose due date' })
    if (calendar === undefined) throw new Error('desktop calendar not rendered')
    expect(within(calendar).getByRole('button', { name: /August 6, 2026/ })).toHaveFocus()
  })

  it('moves focus into the calendar on the picked day', async () => {
    const user = renderBar('/?due=2026-08-20')
    await user.click(chip('Due date: Aug. 20 2026'))
    const [calendar] = screen.getAllByRole('dialog', { name: 'Choose due date' })
    if (calendar === undefined) throw new Error('desktop calendar not rendered')
    expect(within(calendar).getByRole('button', { name: /August 20, 2026/ })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(chip('Due date: Aug. 20 2026')).toHaveFocus()
  })

  it('announces the chip as opening a dialog', () => {
    renderBar()
    expect(chip('Due date')).toHaveAttribute('aria-haspopup', 'dialog')
    expect(chip('Status')).not.toHaveAttribute('aria-haspopup')
  })
})

describe('FilterBar owner', () => {
  it('does not request users until they are needed', () => {
    renderBar()
    expect(tasksRequestMock()).not.toHaveBeenCalled()
  })

  it('starts loading users as soon as the owner chip is hovered', async () => {
    const user = renderBar()
    await user.hover(chip('Owner'))
    expect(tasksRequestMock()).toHaveBeenCalledWith(UsersDocument)

    await user.click(chip('Owner'))
    expect(
      await within(panel('Owner')).findByRole('button', { name: 'Sam Lee' }),
    ).toBeInTheDocument()
    expect(tasksRequestMock()).toHaveBeenCalledTimes(1)
  })

  it('lists users when the panel opens and filters by the picked one', async () => {
    const usersRequest = holdRequest(UsersDocument)
    const user = renderBar()
    await user.click(chip('Owner'))
    expect(within(panel('Owner')).getByRole('status')).toHaveTextContent('Loading users…')
    usersRequest.resolve({ users: makeFixtureUsers() })
    const option = await within(panel('Owner')).findByRole('button', { name: 'Sam Lee' })
    await user.click(option)

    expect(currentParams().get('owner')).toBe('user-2')
    expect(chip('Owner: Sam Lee')).toHaveFocus()
  })

  it('names the owner from a shared link once users load', async () => {
    renderBar('/?owner=user-1')
    expect(chip('Owner: Loading…')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Owner: Jane Doe' })).toBeInTheDocument()
  })

  it('flags an owner id that matches no user', async () => {
    renderBar('/?owner=ghost')
    expect(await screen.findByRole('button', { name: 'Owner: Unknown owner' })).toBeInTheDocument()
  })

  it('does not read "Owner: Owner" when users fail to load', async () => {
    tasksRequestMock().mockRejectedValue(new Error('network down'))
    renderBar('/?owner=user-1')
    expect(await screen.findByRole('button', { name: 'Owner: Unknown owner' })).toBeInTheDocument()
  })

  it('says so when there are no users', async () => {
    tasksRequestMock().mockResolvedValue({ users: [] })
    const user = renderBar()
    await user.click(chip('Owner'))
    expect(await within(panel('Owner')).findByText('No users found.')).toBeInTheDocument()
  })

  it('offers a retry when users fail to load', async () => {
    // Both the hover prefetch and the panel's own fetch fail.
    tasksRequestMock().mockRejectedValue(new Error('network down'))
    const user = renderBar()
    await user.click(chip('Owner'))
    const retry = await within(panel('Owner')).findByRole('button', { name: 'Retry' })
    expect(within(panel('Owner')).getByRole('alert')).toHaveTextContent('Could not load users.')
    tasksRequestMock().mockResolvedValue({ users: makeFixtureUsers() })

    await user.click(retry)
    expect(
      await within(panel('Owner')).findByRole('button', { name: 'Jane Doe' }),
    ).toBeInTheDocument()
  })
})

describe('FilterBar sort', () => {
  it('stores the picked order and resets it when picked again', async () => {
    const user = renderBar()
    await user.click(chip('Sort'))
    await user.click(within(panel('Sort by')).getByRole('button', { name: 'Most points' }))
    expect(currentParams().get('sort')).toBe('points')

    await user.click(chip('Sort: Most points'))
    await user.click(within(panel('Sort by')).getByRole('button', { name: 'Most points' }))
    expect(currentParams().has('sort')).toBe(false)
  })

  it('is not counted as a filter', () => {
    renderBar('/?sort=newest')
    expect(screen.queryByRole('button', { name: /^Clear filters/ })).not.toBeInTheDocument()
  })
})

describe('FilterBar removing filters', () => {
  it('removes a single filter from its chip and keeps focus on the chip', async () => {
    const user = renderBar('/?status=DONE&estimate=ONE')
    await user.click(screen.getByRole('button', { name: 'Remove status filter' }))

    const params = currentParams()
    expect(params.has('status')).toBe(false)
    expect(params.get('estimate')).toBe('ONE')
    expect(chip('Status')).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Remove status filter' })).not.toBeInTheDocument()
  })

  it('only offers remove buttons on active chips', () => {
    renderBar('/?tags=IOS')
    expect(screen.getByRole('button', { name: 'Remove tags filter' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Remove status/ })).not.toBeInTheDocument()
  })

  it('resets the sort order from its chip', async () => {
    const user = renderBar('/?sort=due')
    await user.click(screen.getByRole('button', { name: 'Reset sort order' }))
    expect(currentParams().has('sort')).toBe(false)
    expect(chip('Sort')).toHaveFocus()
  })

  it('clears every filter but keeps the sort order and other params', async () => {
    const user = renderBar(
      '/?q=slack&status=TODO&estimate=TWO&tags=IOS&due=2026-08-06&owner=user-1&sort=name&layout=list',
    )
    await user.click(screen.getByRole('button', { name: 'Clear filters (6)' }))

    expect(currentParams().toString()).toBe('sort=name&layout=list')
    expect(screen.queryByRole('button', { name: /^Clear filters/ })).not.toBeInTheDocument()
    expect(chip('Status')).toHaveFocus()
  })

  it('confirms the clear to screen readers until a filter is set again', async () => {
    const user = renderBar('/?status=TODO&estimate=TWO')
    await user.click(screen.getByRole('button', { name: 'Clear filters (2)' }))
    expect(screen.getByText('Filters cleared')).toBeInTheDocument()

    await user.click(chip('Status'))
    await user.click(within(panel('Status')).getByRole('button', { name: 'Done' }))
    expect(screen.queryByText('Filters cleared')).not.toBeInTheDocument()
  })

  it('confirms each single removal to screen readers', async () => {
    const user = renderBar('/?status=DONE&estimate=ONE')
    await user.click(screen.getByRole('button', { name: 'Remove status filter' }))
    expect(screen.getByText('Status filter removed')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove estimate filter' }))
    expect(screen.getByText('Estimate filter removed')).toBeInTheDocument()
    expect(screen.queryByText('Status filter removed')).not.toBeInTheDocument()
  })

  it('confirms a sort reset, and drops the confirmation once a filter changes', async () => {
    const user = renderBar('/?sort=due')
    await user.click(screen.getByRole('button', { name: 'Reset sort order' }))
    expect(screen.getByText('Sort order reset')).toBeInTheDocument()

    await user.click(chip('Status'))
    await user.click(within(panel('Status')).getByRole('button', { name: 'Done' }))
    expect(screen.queryByText('Sort order reset')).not.toBeInTheDocument()
  })

  it('offers Clear filters for a search alone', () => {
    renderBar('/?q=slack')
    expect(screen.getByRole('button', { name: 'Clear filters (1)' })).toBeInTheDocument()
  })

  it('counts only the filters that narrow the results', () => {
    renderBar('/?status=DONE&tags=IOS,REACT&estimate=NOPE&sort=due')
    expect(screen.getByRole('button', { name: 'Clear filters (2)' })).toBeInTheDocument()
  })
})

describe('FilterBar closing panels', () => {
  it('closes on Escape and returns focus to the chip', async () => {
    const user = renderBar()
    await user.click(chip('Estimate'))
    await user.tab()
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('group', { name: 'Estimate' })).not.toBeInTheDocument()
    expect(chip('Estimate')).toHaveFocus()
  })

  it('marks the Escape that closes a panel as handled, and leaves others alone', async () => {
    const user = renderBar()
    expect(fireEvent.keyDown(chip('Status'), { key: 'Escape' })).toBe(true)

    await user.click(chip('Status'))
    // fireEvent reports false once a handler called preventDefault.
    expect(fireEvent.keyDown(openChip('Status'), { key: 'Escape' })).toBe(false)
    expect(screen.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument()
  })

  it('closes when the backdrop is clicked', async () => {
    const user = renderBar()
    await user.click(chip('Status'))
    await user.click(screen.getByRole('button', { name: 'Close menu' }))

    expect(screen.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close menu' })).not.toBeInTheDocument()
    expect(chip('Status')).toHaveFocus()
  })

  it('returns focus to the chip when the backdrop is clicked from inside the panel', async () => {
    const user = renderBar()
    await user.click(chip('Estimate'))
    await user.tab()
    await user.click(screen.getByRole('button', { name: 'Close menu' }))

    expect(screen.queryByRole('group', { name: 'Estimate' })).not.toBeInTheDocument()
    expect(chip('Estimate')).toHaveFocus()
  })

  it('still closes on Escape after a click on the panel title', async () => {
    const user = renderBar()
    await user.click(chip('Estimate'))
    await user.click(within(panel('Estimate')).getByText('Estimate'))
    expect(panel('Estimate')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('group', { name: 'Estimate' })).not.toBeInTheDocument()
    expect(chip('Estimate')).toHaveFocus()
  })

  it('closes once focus tabs past the last option', async () => {
    const user = renderBar()
    await user.click(chip('Tags'))
    await user.tab()
    await user.keyboard('{End}')
    expect(within(panel('Tags')).getByRole('button', { name: 'RAILS' })).toHaveFocus()

    await user.tab()
    expect(screen.queryByRole('group', { name: 'Tags' })).not.toBeInTheDocument()
    expect(chip('Due date')).toHaveFocus()
  })
})
