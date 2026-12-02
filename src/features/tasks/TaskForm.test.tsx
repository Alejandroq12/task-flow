import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TaskForm } from '@/features/tasks/TaskForm'
import { UsersDocument } from '@/features/tasks/queries'
import { makeFixtureUsers, tasksRequestMock } from '@/test/fixtures'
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

const emptyValues = {
  name: '',
  estimate: null,
  assigneeId: null,
  tags: [],
  dueDate: '',
  status: 'BACKLOG' as const,
  position: '',
}

type FormProps = Partial<Parameters<typeof TaskForm>[0]>

function renderForm(props: FormProps = {}) {
  const onSubmit = vi.fn()
  const onClose = vi.fn()
  const { wrapper } = createQueryWrapper()
  const form = (overrides: FormProps) => (
    <TaskForm
      ariaLabel="Create task"
      submitLabel="Create"
      pendingLabel="Creating…"
      errorMessage="The task could not be created."
      initialValues={emptyValues}
      isPending={false}
      isError={false}
      onSubmit={onSubmit}
      onClose={onClose}
      {...overrides}
    />
  )
  const { rerender } = render(form(props), { wrapper })
  return {
    onSubmit,
    onClose,
    user: userEvent.setup(),
    /** Re-renders the same form with `next` merged over the first props. */
    rerender: (next: FormProps) => {
      rerender(form({ ...props, ...next }))
    },
  }
}

// The mobile header and the desktop footer each render a submit button.
const submitButton = (label = 'Create') => screen.getAllByRole('button', { name: label })[0]

describe('TaskForm', () => {
  it('lists every missing field instead of submitting', async () => {
    const { onSubmit, user } = renderForm()
    const submit = submitButton()
    if (submit === undefined) throw new Error('submit button missing')

    await user.click(submit)

    const alert = screen.getByRole('alert')
    expect(within(alert).getByText('A task name is required.')).toBeInTheDocument()
    expect(within(alert).getByText('An estimate is required.')).toBeInTheDocument()
    expect(within(alert).getByText('A due date is required.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Task name' })).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('names the title after the text it shows', () => {
    renderForm()
    // Speech-input users say the visible words; they must be in the name.
    expect(screen.getByRole('textbox', { name: 'Task name' })).toBe(
      screen.getByPlaceholderText('Task Name'),
    )
  })

  it('submits the filled-in values', async () => {
    const { onSubmit, user } = renderForm()

    await user.type(screen.getByRole('textbox', { name: 'Task name' }), '  Write tests ')
    await user.click(screen.getByRole('button', { name: 'Estimate' }))
    await user.click(screen.getByRole('button', { name: '4 Points' }))
    await user.click(screen.getByRole('button', { name: 'Due Date' }))
    // Both the desktop picker and the mobile dialog render in jsdom.
    const [desktopDay] = screen.getAllByRole('button', { name: 'Wednesday, August 12, 2026' })
    if (desktopDay === undefined) throw new Error('day button missing')
    await user.click(desktopDay)
    await user.type(screen.getByRole('textbox', { name: 'Task name' }), '{Enter}')

    expect(onSubmit).toHaveBeenCalledWith({
      ...emptyValues,
      name: 'Write tests',
      estimate: 'FOUR',
      dueDate: '2026-08-12',
    })
  })

  it('names filled triggers after their field', async () => {
    const { user } = renderForm()

    await user.click(screen.getByRole('button', { name: 'Label' }))
    await user.click(screen.getByRole('button', { name: 'REACT' }))
    await user.click(screen.getByRole('button', { name: 'IOS' }))

    // Labels follow the menu order, not the order they were picked in.
    expect(screen.getByRole('button', { name: 'Labels: IOS, REACT' })).toBeInTheDocument()
  })

  it('lets an assigned task be unassigned', async () => {
    const { onSubmit, user } = renderForm({
      initialValues: {
        ...emptyValues,
        name: 'Slack',
        estimate: 'TWO',
        dueDate: '2026-08-10',
        assigneeId: 'user-1',
      },
    })

    await user.click(await screen.findByRole('button', { name: 'Assignee: Jane Doe' }))
    await user.click(screen.getByRole('button', { name: 'Unassigned' }))
    const submit = submitButton()
    if (submit === undefined) throw new Error('submit button missing')
    await user.click(submit)

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ assigneeId: null }))
  })

  it('rejects positions a GraphQL Int cannot hold', async () => {
    const { onSubmit, user } = renderForm({
      showPosition: true,
      submitLabel: 'Update',
      initialValues: {
        ...emptyValues,
        name: 'Slack',
        estimate: 'TWO',
        dueDate: '2026-08-10',
        position: '2147483648',
      },
    })
    const submit = submitButton('Update')
    if (submit === undefined) throw new Error('submit button missing')

    await user.click(submit)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Position must be a whole number from 0 to 2,147,483,647.',
    )
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('disables both submit buttons while saving', () => {
    renderForm({ isPending: true })
    const buttons = screen.getAllByRole('button', { name: 'Creating…' })
    expect(buttons).toHaveLength(2)
    for (const button of buttons) expect(button).toBeDisabled()
  })

  it('holds the draft still while saving', async () => {
    const { user } = renderForm({
      isPending: true,
      showPosition: true,
      submitLabel: 'Update',
      pendingLabel: 'Updating…',
      initialValues: { ...emptyValues, name: 'Slack', position: '3' },
    })
    const name = screen.getByRole('textbox', { name: 'Task name' })
    const position = screen.getByRole('spinbutton', { name: 'Position' })
    expect(name).toHaveAttribute('readonly')
    expect(position).toHaveAttribute('readonly')

    const estimate = screen.getByRole('button', { name: 'Estimate' })
    expect(estimate).toHaveAttribute('aria-disabled', 'true')

    await user.type(name, ' draft')
    await user.click(estimate)

    expect(name).toHaveValue('Slack')
    expect(screen.queryByRole('group', { name: 'Estimate' })).not.toBeInTheDocument()
  })

  it('returns focus to the submit button when a save fails', async () => {
    const { rerender, user } = renderForm({
      initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO', dueDate: '2026-08-10' },
    })
    const submit = submitButton()
    if (submit === undefined) throw new Error('submit button missing')

    await user.click(submit)
    // Browsers blur a focused control once it is disabled; jsdom does not,
    // and its blur() ignores a disabled button, so drop focus just before.
    act(() => {
      submit.blur()
    })
    rerender({ isPending: true })
    expect(document.body).toHaveFocus()
    rerender({ isPending: false, isError: true })

    expect(submit).toHaveFocus()
  })

  it('leaves focus alone when a save settles while the user is elsewhere', async () => {
    const { rerender, user } = renderForm({
      initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO', dueDate: '2026-08-10' },
    })
    const name = screen.getByRole('textbox', { name: 'Task name' })

    await user.type(name, '{Enter}')
    rerender({ isPending: true })
    const label = screen.getByRole('button', { name: 'Label' })
    act(() => {
      label.focus()
    })
    rerender({ isPending: false, isError: true })

    expect(label).toHaveFocus()
  })

  it('keeps showing the save error while a field is edited after a failed save', async () => {
    const { user } = renderForm({
      isError: true,
      initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO', dueDate: '2026-08-10' },
    })

    await user.clear(screen.getByRole('textbox', { name: 'Task name' }))

    expect(screen.getByRole('alert')).toHaveTextContent('The task could not be created.')
    expect(screen.queryByText('A task name is required.')).not.toBeInTheDocument()
  })

  it('updates the list as fields are fixed after a blocked submit', async () => {
    const { user } = renderForm()
    const submit = submitButton()
    if (submit === undefined) throw new Error('submit button missing')
    const name = screen.getByRole('textbox', { name: 'Task name' })

    await user.click(submit)
    await user.type(name, 'Slack')

    const alert = screen.getByRole('alert')
    expect(within(alert).queryByText('A task name is required.')).not.toBeInTheDocument()
    expect(within(alert).getByText('An estimate is required.')).toBeInTheDocument()
    expect(name).not.toHaveAttribute('aria-invalid')
  })

  it('shows the save error for a valid form', () => {
    renderForm({
      isError: true,
      initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO', dueDate: '2026-08-10' },
    })

    expect(screen.getByRole('alert')).toHaveTextContent('The task could not be created.')
  })

  it('shows no alert before the first submit', async () => {
    const { user } = renderForm()

    await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Slack')
    await user.clear(screen.getByRole('textbox', { name: 'Task name' }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  describe('focuses the first field to fix on submit', () => {
    it('starts with the title', async () => {
      const { user } = renderForm()
      const name = screen.getByRole('textbox', { name: 'Task name' })
      const submit = submitButton()
      if (submit === undefined) throw new Error('submit button missing')

      await user.click(submit)

      expect(name).toHaveFocus()
    })

    it('moves on to the estimate once the title is filled', async () => {
      const { user } = renderForm({ initialValues: { ...emptyValues, name: 'Slack' } })
      const submit = submitButton()
      if (submit === undefined) throw new Error('submit button missing')

      await user.click(submit)

      expect(screen.getByRole('button', { name: 'Estimate' })).toHaveFocus()
    })

    it('moves on to the due date once the estimate is chosen', async () => {
      const { user } = renderForm({
        initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO' },
      })
      const submit = submitButton()
      if (submit === undefined) throw new Error('submit button missing')

      await user.click(submit)

      expect(screen.getByRole('button', { name: 'Due Date' })).toHaveFocus()
    })

    it('ends with the position, described by its message', async () => {
      const { user } = renderForm({
        showPosition: true,
        submitLabel: 'Update',
        initialValues: {
          ...emptyValues,
          name: 'Slack',
          estimate: 'TWO',
          dueDate: '2026-08-10',
          position: '',
        },
      })
      const submit = submitButton('Update')
      if (submit === undefined) throw new Error('submit button missing')

      await user.click(submit)

      const position = screen.getByRole('spinbutton', { name: 'Position' })
      expect(position).toHaveFocus()
      expect(position).toHaveAttribute('aria-invalid', 'true')
      expect(position).toHaveAccessibleDescription(
        'Position must be a whole number from 0 to 2,147,483,647.',
      )
    })
  })

  it('describes each invalid field by its own message', async () => {
    const { user } = renderForm({ initialValues: { ...emptyValues, name: 'Slack' } })
    const submit = submitButton()
    if (submit === undefined) throw new Error('submit button missing')

    await user.click(submit)

    expect(screen.getByRole('button', { name: 'Estimate' })).toHaveAccessibleDescription(
      'An estimate is required.',
    )
    expect(screen.getByRole('button', { name: 'Due Date' })).toHaveAccessibleDescription(
      'A due date is required.',
    )
    const name = screen.getByRole('textbox', { name: 'Task name' })
    expect(name).not.toHaveAttribute('aria-invalid')
    expect(name).not.toHaveAttribute('aria-describedby')
  })

  it('takes the user to a field from its issue in the list', async () => {
    const { user } = renderForm()
    const submit = submitButton()
    if (submit === undefined) throw new Error('submit button missing')

    await user.click(submit)
    await user.click(
      within(screen.getByRole('alert')).getByRole('button', { name: 'A due date is required.' }),
    )

    expect(screen.getByRole('button', { name: 'Due Date' })).toHaveFocus()
  })

  it('submits with Enter from the position input', async () => {
    const { onSubmit, user } = renderForm({
      showPosition: true,
      submitLabel: 'Update',
      initialValues: {
        ...emptyValues,
        name: 'Slack',
        estimate: 'TWO',
        dueDate: '2026-08-10',
        position: '1',
      },
    })

    const position = screen.getByRole('spinbutton', { name: 'Position' })
    await user.clear(position)
    await user.type(position, '7{Enter}')

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ position: '7' }))
  })

  describe('closing', () => {
    it('closes at once when nothing was changed', async () => {
      const { onClose, user } = renderForm()

      await user.keyboard('{Escape}')

      expect(onClose).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('asks before discarding edits', async () => {
      const { onClose, user } = renderForm()

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Draft')
      await user.keyboard('{Escape}')

      const prompt = screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' })
      expect(within(prompt).getByRole('button', { name: 'Keep editing' })).toHaveFocus()
      expect(onClose).not.toHaveBeenCalled()

      await user.click(within(prompt).getByRole('button', { name: 'Discard' }))

      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('returns to the title when the user keeps editing', async () => {
      const { onClose, user } = renderForm()
      const name = screen.getByRole('textbox', { name: 'Task name' })

      await user.type(name, 'Draft')
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('button', { name: 'Keep editing' }))

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(name).toHaveFocus()
      expect(name).toHaveValue('Draft')
      expect(onClose).not.toHaveBeenCalled()
    })

    it('returns to the control that was focused when the prompt opened', async () => {
      const { user } = renderForm()

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Draft')
      const label = screen.getByRole('button', { name: 'Label' })
      label.focus()
      await user.keyboard('{Escape}')
      await user.click(screen.getByRole('button', { name: 'Keep editing' }))

      expect(label).toHaveFocus()
    })

    it('falls back to the title when the prompt replaced the focused control', async () => {
      const { user } = renderForm()
      const name = screen.getByRole('textbox', { name: 'Task name' })

      await user.type(name, 'Draft')
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await user.click(screen.getByRole('button', { name: 'Keep editing' }))

      expect(name).toHaveFocus()
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    })

    it('brings focus back to the question when close is pressed again', async () => {
      const { onClose, user } = renderForm()
      const [, closeButton] = screen.getAllByRole('button', { name: 'Close dialog' })
      if (closeButton === undefined) throw new Error('close button missing')

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Draft')
      await user.click(closeButton)
      await user.click(closeButton)

      expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus()
      expect(screen.getAllByRole('alertdialog')).toHaveLength(1)
      expect(onClose).not.toHaveBeenCalled()
    })

    it('dismisses the prompt with Escape instead of closing', async () => {
      const { onClose, user } = renderForm()

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Draft')
      await user.keyboard('{Escape}')
      await user.keyboard('{Escape}')

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Task name' })).toHaveFocus()
      expect(onClose).not.toHaveBeenCalled()
    })

    it('compares the draft with the values the form opened with', async () => {
      const { onClose, rerender, user } = renderForm({
        initialValues: { ...emptyValues, name: 'Slack' },
      })

      // E.g. a refetch updates the task behind an open edit form.
      rerender({ initialValues: { ...emptyValues, name: 'Slack v2' } })
      await user.keyboard('{Escape}')

      expect(screen.getByRole('textbox', { name: 'Task name' })).toHaveValue('Slack')
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('ignores whitespace-only edits to the title', async () => {
      const { onClose, user } = renderForm()

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), '   ')
      await user.keyboard('{Escape}')

      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('closes from the backdrop and the close button alike', async () => {
      const { onClose, user } = renderForm()
      // The backdrop (desktop) comes first, then the header button (mobile).
      const [backdrop, closeButton] = screen.getAllByRole('button', { name: 'Close dialog' })
      if (backdrop === undefined || closeButton === undefined) {
        throw new Error('close controls missing')
      }

      await user.click(backdrop)
      await user.click(closeButton)

      expect(onClose).toHaveBeenCalledTimes(2)
    })

    it('asks before a backdrop click throws away edits', async () => {
      const { onClose, user } = renderForm()

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Draft')
      const [backdrop] = screen.getAllByRole('button', { name: 'Close dialog' })
      if (backdrop === undefined) throw new Error('backdrop missing')
      await user.click(backdrop)

      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
      expect(onClose).not.toHaveBeenCalled()
    })

    it('answers the prompt by saving with Ctrl+Enter', async () => {
      const { onClose, onSubmit, user } = renderForm({
        initialValues: { ...emptyValues, estimate: 'TWO', dueDate: '2026-08-10' },
      })

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Draft')
      await user.keyboard('{Escape}')
      await user.keyboard('{Control>}{Enter}{/Control}')

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Task name' })).toHaveFocus()
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Draft' }))
      expect(onClose).not.toHaveBeenCalled()
    })

    it('asks the browser to confirm leaving the page only with edits', async () => {
      const { user } = renderForm()
      const unloadIsBlocked = () => {
        const event = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(event)
        return event.defaultPrevented
      }
      expect(unloadIsBlocked()).toBe(false)

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Draft')

      expect(unloadIsBlocked()).toBe(true)
    })

    it('cannot be closed while saving', async () => {
      const { onClose, user } = renderForm({ isPending: true })

      await user.keyboard('{Escape}')

      expect(onClose).not.toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    })
  })

  describe('assignee picker', () => {
    const neverSettles = () => new Promise<never>(() => undefined)

    function mockUsers(answer: () => Promise<unknown>) {
      tasksRequestMock().mockImplementation((document: unknown) =>
        document === UsersDocument ? answer() : Promise.reject(new Error('unexpected request')),
      )
    }

    it('lists users alphabetically after Unassigned', async () => {
      mockUsers(() =>
        Promise.resolve({
          users: [
            { id: 'user-2', fullName: 'Sam Lee', avatar: null },
            { id: 'user-1', fullName: 'Jane Doe', avatar: null },
          ],
        }),
      )
      const { user } = renderForm()

      await user.click(screen.getByRole('button', { name: 'Assignee' }))
      const menu = screen.getByRole('group', { name: 'Assign To...' })
      await within(menu).findByRole('button', { name: 'Jane Doe' })

      expect(
        within(menu)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['Unassigned', 'Jane Doe', 'Sam Lee'])
    })

    it('does not show an assigned task as unassigned while users load', () => {
      mockUsers(neverSettles)
      renderForm({ initialValues: { ...emptyValues, assigneeId: 'user-1' } })

      expect(screen.getByRole('button', { name: 'Loading assignee…' })).toBeInTheDocument()
    })

    it('marks an assignee missing from the user list as unknown', async () => {
      renderForm({ initialValues: { ...emptyValues, assigneeId: 'user-404' } })

      expect(await screen.findByRole('button', { name: 'Unknown assignee' })).toBeInTheDocument()
    })

    it('tells a failed users request apart from an unknown assignee', async () => {
      mockUsers(() => Promise.reject(new Error('offline')))
      renderForm({ initialValues: { ...emptyValues, assigneeId: 'user-1' } })

      expect(
        await screen.findByRole('button', { name: 'Assignee unavailable' }),
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Unknown assignee' })).not.toBeInTheDocument()
    })

    it('says when there is nobody to assign', async () => {
      mockUsers(() => Promise.resolve({ users: [] }))
      const { user } = renderForm()

      await user.click(screen.getByRole('button', { name: 'Assignee' }))

      expect(await screen.findByText('No users to assign yet.')).toBeInTheDocument()
    })

    it('retries a failed users request', async () => {
      mockUsers(() => Promise.reject(new Error('offline')))
      const { user } = renderForm()

      await user.click(screen.getByRole('button', { name: 'Assignee' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not load users.')

      mockUsers(() => Promise.resolve({ users: makeFixtureUsers() }))
      await user.click(screen.getByRole('button', { name: 'Retry' }))

      expect(await screen.findByRole('button', { name: 'Jane Doe' })).toBeInTheDocument()
      expect(screen.queryByText('Could not load users.')).not.toBeInTheDocument()
    })

    it('keeps focus on Retry while the retry is in flight', async () => {
      mockUsers(() => Promise.reject(new Error('offline')))
      const { user } = renderForm()

      await user.click(screen.getByRole('button', { name: 'Assignee' }))
      const retry = await screen.findByRole('button', { name: 'Retry' })
      mockUsers(neverSettles)
      await user.click(retry)

      const retrying = await screen.findByRole('button', { name: 'Retrying…' })
      expect(retrying).toHaveAttribute('aria-disabled', 'true')
      expect(retrying).toHaveFocus()
    })

    it('assigns the picked user and closes the menu', async () => {
      const { onSubmit, user } = renderForm({
        initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO', dueDate: '2026-08-10' },
      })

      await user.click(screen.getByRole('button', { name: 'Assignee' }))
      await user.click(await screen.findByRole('button', { name: 'Sam Lee' }))

      const trigger = screen.getByRole('button', { name: 'Assignee: Sam Lee' })
      expect(trigger).toHaveFocus()
      expect(trigger).toHaveAttribute('aria-expanded', 'false')

      const submit = submitButton()
      if (submit === undefined) throw new Error('submit button missing')
      await user.click(submit)
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ assigneeId: 'user-2' }))
    })
  })

  describe('pickers', () => {
    // jsdom has no layout, so every element reports no client rects and
    // PopoverField would find no visible option to focus when a menu opens.
    beforeEach(() => {
      vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue({
        length: 1,
      } as unknown as DOMRectList)
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('closes an open menu with Escape before the dialog', async () => {
      const { onClose, user } = renderForm()
      const trigger = screen.getByRole('button', { name: 'Estimate' })

      await user.click(trigger)
      expect(screen.getByRole('group', { name: 'Estimate' })).toBeInTheDocument()
      await user.keyboard('{Escape}')

      expect(screen.queryByRole('group', { name: 'Estimate' })).not.toBeInTheDocument()
      expect(trigger).toHaveFocus()
      expect(onClose).not.toHaveBeenCalled()
    })

    it('peels back a menu, then the discard question, then closes', async () => {
      const { onClose, user } = renderForm()

      await user.type(screen.getByRole('textbox', { name: 'Task name' }), 'Draft')
      await user.keyboard('{Escape}')
      // The question waits inline, so a menu can still be opened meanwhile.
      await user.click(screen.getByRole('button', { name: 'Estimate' }))

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('group', { name: 'Estimate' })).not.toBeInTheDocument()
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

      await user.keyboard('{Escape}')
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Discard' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    })

    it('keeps only one menu open at a time', async () => {
      const { user } = renderForm()

      await user.click(screen.getByRole('button', { name: 'Estimate' }))
      await user.click(screen.getByRole('button', { name: 'Label' }))

      expect(screen.queryByRole('group', { name: 'Estimate' })).not.toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'Tag Title' })).toBeInTheDocument()
    })

    it('focuses the current choice when a menu opens', async () => {
      const { user } = renderForm({ initialValues: { ...emptyValues, estimate: 'FOUR' } })

      await user.click(screen.getByRole('button', { name: 'Estimate: 4 Points' }))

      expect(screen.getByRole('button', { name: '4 Points' })).toHaveFocus()
    })

    it('keeps the label menu open while tags are toggled on and off', async () => {
      const { user } = renderForm()

      await user.click(screen.getByRole('button', { name: 'Label' }))
      const ios = screen.getByRole('button', { name: 'IOS' })
      await user.click(ios)
      expect(ios).toHaveAttribute('aria-pressed', 'true')
      await user.click(ios)

      expect(ios).toHaveAttribute('aria-pressed', 'false')
      expect(screen.getByRole('group', { name: 'Tag Title' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Label' })).toHaveAttribute('aria-expanded', 'true')
    })

    it('changes the status when editing', async () => {
      const { onSubmit, user } = renderForm({
        showStatus: true,
        initialValues: {
          ...emptyValues,
          name: 'Slack',
          estimate: 'TWO',
          dueDate: '2026-08-10',
          status: 'TODO',
        },
      })

      await user.click(screen.getByRole('button', { name: 'Status: To Do' }))
      expect(screen.getByRole('button', { name: 'To Do' })).toHaveFocus()
      await user.click(screen.getByRole('button', { name: 'Done' }))
      const submit = submitButton()
      if (submit === undefined) throw new Error('submit button missing')
      await user.click(submit)

      expect(screen.getByRole('button', { name: 'Status: Done' })).toBeInTheDocument()
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ status: 'DONE' }))
    })

    it('focuses the assigned user once the users finish loading', async () => {
      let answerUsers: (value: unknown) => void = () => undefined
      tasksRequestMock().mockImplementation((document: unknown) =>
        document === UsersDocument
          ? new Promise((resolve) => {
              answerUsers = resolve
            })
          : Promise.reject(new Error('unexpected request')),
      )
      const { user } = renderForm({ initialValues: { ...emptyValues, assigneeId: 'user-1' } })

      await user.click(screen.getByRole('button', { name: 'Loading assignee…' }))
      expect(screen.getByRole('button', { name: 'Unassigned' })).toHaveFocus()
      answerUsers({ users: makeFixtureUsers() })

      const assigned = await screen.findByRole('button', { name: 'Jane Doe' })
      await waitFor(() => {
        expect(assigned).toHaveFocus()
      })
    })

    it('keeps focus in the menu after a successful retry', async () => {
      tasksRequestMock().mockImplementation(() => Promise.reject(new Error('offline')))
      const { user } = renderForm()

      await user.click(screen.getByRole('button', { name: 'Assignee' }))
      const retry = await screen.findByRole('button', { name: 'Retry' })
      tasksRequestMock().mockImplementation((document: unknown) =>
        document === UsersDocument
          ? Promise.resolve({ users: makeFixtureUsers() })
          : Promise.reject(new Error('unexpected request')),
      )
      await user.click(retry)

      await screen.findByRole('button', { name: 'Jane Doe' })
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Unassigned' })).toHaveFocus()
      })
    })

    it('can be used from the keyboard alone', async () => {
      const { user } = renderForm({ initialValues: { ...emptyValues, estimate: 'TWO' } })
      screen.getByRole('button', { name: 'Estimate: 2 Points' }).focus()

      // Down arrow opens the menu on the current choice; End and Enter pick.
      await user.keyboard('{ArrowDown}')
      expect(screen.getByRole('button', { name: '2 Points' })).toHaveFocus()
      await user.keyboard('{End}{Enter}')

      const trigger = screen.getByRole('button', { name: 'Estimate: 8 Points' })
      expect(trigger).toHaveFocus()
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
    })

    it('jumps to an assignee by typing their name', async () => {
      const { user } = renderForm()

      await user.click(screen.getByRole('button', { name: 'Assignee' }))
      await screen.findByRole('button', { name: 'Sam Lee' })
      await user.keyboard('sa')

      expect(screen.getByRole('button', { name: 'Sam Lee' })).toHaveFocus()
    })

    it('closes the open menu when Ctrl+Enter saves from inside it', async () => {
      const { onSubmit, user } = renderForm({
        initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO', dueDate: '2026-08-10' },
      })

      await user.click(screen.getByRole('button', { name: 'Label' }))
      await user.click(screen.getByRole('button', { name: 'IOS' }))
      await user.keyboard('{Control>}{Enter}{/Control}')

      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ tags: ['IOS'] }))
      expect(screen.queryByRole('group', { name: 'Tag Title' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Labels: IOS' })).toHaveFocus()
    })

    it('hides the status picker for new tasks', () => {
      renderForm()
      expect(screen.queryByRole('button', { name: /^Status:/ })).not.toBeInTheDocument()
    })
  })

  it('submits with Ctrl+Enter while a picker trigger has focus', async () => {
    const { onSubmit, user } = renderForm({
      initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO', dueDate: '2026-08-10' },
    })
    screen.getByRole('button', { name: 'Label' }).focus()

    await user.keyboard('{Control>}{Enter}{/Control}')

    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('group', { name: 'Tag Title' })).not.toBeInTheDocument()
  })

  it('submits with Cmd+Enter as well, for macOS', async () => {
    const { onSubmit, user } = renderForm({
      initialValues: { ...emptyValues, name: 'Slack', estimate: 'TWO', dueDate: '2026-08-10' },
    })
    screen.getByRole('button', { name: 'Label' }).focus()

    await user.keyboard('{Meta>}{Enter}{/Meta}')

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('reports problems on Ctrl+Enter just as a click on submit does', async () => {
    const { onSubmit, user } = renderForm({ initialValues: { ...emptyValues, name: 'Slack' } })
    screen.getByRole('button', { name: 'Label' }).focus()

    await user.keyboard('{Control>}{Enter}{/Control}')

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('An estimate is required.')
    expect(screen.getByRole('button', { name: 'Estimate' })).toHaveFocus()
  })
})
