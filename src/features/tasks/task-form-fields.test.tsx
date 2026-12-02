import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  AssigneeField,
  DueDateField,
  EstimateField,
  LabelField,
  StatusField,
} from '@/features/tasks/task-form-fields'
import { usersQueryOptions } from '@/features/tasks/queries'
import { makeFixtureUsers, tasksRequestMock } from '@/test/fixtures'
import { createQueryWrapper } from '@/test/query'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  tasksRequestMock().mockReset()
})

/** Open-state props for a field rendered open, with spies for its callbacks. */
function menuProps() {
  return { className: '', isOpen: true, onToggle: vi.fn(), onClose: vi.fn() }
}

describe('EstimateField', () => {
  it('offers every estimate, marking the current one', () => {
    render(<EstimateField {...menuProps()} triggerId="estimate" value="ONE" onChange={vi.fn()} />)

    const menu = screen.getByRole('group', { name: 'Estimate' })
    expect(
      within(menu)
        .getAllByRole('button')
        .map((option) => option.textContent),
    ).toEqual(['0 Points', '1 Point', '2 Points', '4 Points', '8 Points'])
    expect(within(menu).getByRole('button', { name: '1 Point' })).toHaveAttribute(
      'aria-current',
      'true',
    )
  })

  it('reports the picked estimate and closes', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<EstimateField {...props} triggerId="estimate" value={null} onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: '8 Points' }))

    expect(onChange).toHaveBeenCalledWith('EIGHT')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('describes the trigger by its validation message', () => {
    render(
      <>
        <EstimateField
          {...menuProps()}
          isOpen={false}
          triggerId="estimate"
          describedBy="estimate-message"
          value={null}
          onChange={vi.fn()}
        />
        <p id="estimate-message">An estimate is required.</p>
      </>,
    )

    const trigger = screen.getByRole('button', { name: 'Estimate' })
    expect(trigger).toHaveAttribute('id', 'estimate')
    expect(trigger).toHaveAccessibleDescription('An estimate is required.')
    expect(trigger).toHaveClass('ring-primary-4')
  })

  it('is not outlined while it has no message', () => {
    render(
      <EstimateField
        {...menuProps()}
        isOpen={false}
        triggerId="estimate"
        value={null}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: 'Estimate' })).not.toHaveClass('ring-primary-4')
  })
})

describe('LabelField', () => {
  it('keeps picked tags in menu order, whatever order they were clicked in', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<LabelField {...menuProps()} value={['RAILS']} onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'IOS' }))

    expect(onChange).toHaveBeenCalledWith(['IOS', 'RAILS'])
  })

  it('removes a tag that is picked again, staying open', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<LabelField {...props} value={['IOS', 'REACT']} onChange={onChange} />)

    const ios = screen.getByRole('button', { name: 'IOS', pressed: true })
    await user.click(ios)

    expect(onChange).toHaveBeenCalledWith(['REACT'])
    expect(props.onClose).not.toHaveBeenCalled()
  })

  it('names the trigger after the tags it shows', () => {
    render(
      <LabelField {...menuProps()} isOpen={false} value={['IOS', 'NODE_JS']} onChange={vi.fn()} />,
    )

    expect(screen.getByRole('button', { name: 'Labels: IOS, NODE JS' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })
})

describe('StatusField', () => {
  it('offers every status, marking the current one', () => {
    render(<StatusField {...menuProps()} value="IN_PROGRESS" onChange={vi.fn()} />)

    const menu = screen.getByRole('group', { name: 'Status' })
    expect(
      within(menu)
        .getAllByRole('button')
        .map((option) => option.textContent),
    ).toEqual(['Backlog', 'To Do', 'In Progress', 'Done', 'Cancelled'])
    expect(within(menu).getByRole('button', { name: 'In Progress' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Status: In Progress' })).toBeInTheDocument()
  })

  it('reports the picked status and closes', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<StatusField {...props} value="TODO" onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: 'Cancelled' }))

    expect(onChange).toHaveBeenCalledWith('CANCELLED')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })
})

describe('AssigneeField', () => {
  it('keeps listing loaded users when a later refetch fails', async () => {
    const { queryClient, wrapper } = createQueryWrapper()
    queryClient.setQueryData(usersQueryOptions.queryKey, { users: makeFixtureUsers() })
    tasksRequestMock().mockRejectedValue(new Error('offline'))
    render(<AssigneeField {...menuProps()} value={null} onChange={vi.fn()} />, { wrapper })

    await act(() => queryClient.refetchQueries({ queryKey: usersQueryOptions.queryKey }))

    expect(queryClient.getQueryState(usersQueryOptions.queryKey)?.status).toBe('error')
    expect(screen.getByRole('button', { name: 'Jane Doe' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument()
  })

  it('still says nobody can be assigned when a refetch of an empty list fails', async () => {
    const { queryClient, wrapper } = createQueryWrapper()
    queryClient.setQueryData(usersQueryOptions.queryKey, { users: [] })
    tasksRequestMock().mockRejectedValue(new Error('offline'))
    render(<AssigneeField {...menuProps()} value={null} onChange={vi.fn()} />, { wrapper })

    await act(() => queryClient.refetchQueries({ queryKey: usersQueryOptions.queryKey }))

    expect(screen.getByText('No users to assign yet.')).toBeInTheDocument()
  })
})

/** The desktop calendar and the mobile dialog; jsdom renders both. */
function dueDatePickers() {
  const [desktop, mobile] = screen.getAllByRole('dialog', { name: 'Choose due date' })
  if (desktop === undefined || mobile === undefined) throw new Error('date pickers missing')
  return { desktop, mobile }
}

describe('DueDateField', () => {
  it('names a filled trigger after the field and shows the short date', () => {
    render(
      <DueDateField
        {...menuProps()}
        isOpen={false}
        triggerId="due"
        value="2026-08-10"
        onChange={vi.fn()}
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Due date: Aug. 10 2026' })
    expect(trigger).toHaveTextContent('Aug. 10 2026')
    expect(trigger).toHaveAttribute('aria-haspopup', 'dialog')
    expect(trigger).not.toHaveClass('ring-primary-4')
  })

  it('is outlined and described by its validation message', () => {
    render(
      <>
        <DueDateField
          {...menuProps()}
          isOpen={false}
          triggerId="due"
          describedBy="due-message"
          value=""
          onChange={vi.fn()}
        />
        <p id="due-message">A due date is required.</p>
      </>,
    )

    const trigger = screen.getByRole('button', { name: 'Due Date' })
    expect(trigger).toHaveAccessibleDescription('A due date is required.')
    expect(trigger).toHaveClass('ring-primary-4')
  })

  it('picks a day from the desktop calendar at once', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<DueDateField {...props} triggerId="due" value="2026-08-10" onChange={onChange} />)
    const { desktop } = dueDatePickers()

    await user.click(within(desktop).getByRole('button', { name: 'Wednesday, August 12, 2026' }))

    expect(onChange).toHaveBeenCalledWith('2026-08-12')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('picks a day from the mobile dialog only once it is confirmed', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<DueDateField {...props} triggerId="due" value="2026-08-10" onChange={onChange} />)
    const { mobile: dialog } = dueDatePickers()

    await user.click(within(dialog).getByRole('button', { name: 'Wednesday, August 12, 2026' }))
    expect(onChange).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'OK' }))

    expect(onChange).toHaveBeenCalledWith('2026-08-12')
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('leaves the date alone when the mobile dialog is cancelled', async () => {
    const user = userEvent.setup()
    const props = menuProps()
    const onChange = vi.fn()
    render(<DueDateField {...props} triggerId="due" value="2026-08-10" onChange={onChange} />)
    const { mobile: dialog } = dueDatePickers()

    await user.click(within(dialog).getByRole('button', { name: 'Wednesday, August 12, 2026' }))
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(onChange).not.toHaveBeenCalled()
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })
})

describe('while the form saves', () => {
  it('marks every trigger unavailable and keeps it shut', async () => {
    const user = userEvent.setup()
    const { queryClient, wrapper } = createQueryWrapper()
    queryClient.setQueryData(usersQueryOptions.queryKey, { users: makeFixtureUsers() })
    const props = { ...menuProps(), isOpen: false, disabled: true }
    render(
      <>
        <EstimateField {...props} triggerId="estimate" value={null} onChange={vi.fn()} />
        <LabelField {...props} value={[]} onChange={vi.fn()} />
        <AssigneeField {...props} value={null} onChange={vi.fn()} />
        <DueDateField {...props} triggerId="due" value="" onChange={vi.fn()} />
        <StatusField {...props} value="TODO" onChange={vi.fn()} />
      </>,
      { wrapper },
    )
    const triggers = ['Estimate', 'Label', 'Assignee', 'Due Date', 'Status: To Do'].map((name) =>
      screen.getByRole('button', { name }),
    )

    for (const trigger of triggers) {
      expect(trigger).toHaveAttribute('aria-disabled', 'true')
      await user.click(trigger)
    }

    expect(props.onToggle).not.toHaveBeenCalled()
  })
})
