import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NotificationsBell } from '@/components/layout/NotificationsBell'
import { NotificationsProvider } from '@/components/ui/notifications'
import { useNotify } from '@/components/ui/notifications-context'

function Notifier() {
  const notify = useNotify()
  return (
    <button
      type="button"
      onClick={() => {
        notify('Task deleted.', 'success')
        notify('The task could not be updated.', 'error')
      }}
    >
      emit
    </button>
  )
}

function renderBell() {
  render(
    <NotificationsProvider>
      <Notifier />
      <NotificationsBell />
      <button type="button">After</button>
    </NotificationsProvider>,
  )
  return screen.getByRole('button', { name: /^notifications/i })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('NotificationsBell', () => {
  it('shows an empty state', () => {
    fireEvent.click(renderBell())
    expect(screen.getByText('No notifications yet.')).toBeInTheDocument()
  })

  it('offers Clear all only while there is something to clear', () => {
    const bell = renderBell()
    fireEvent.click(bell)
    expect(screen.queryByRole('button', { name: 'Clear all' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument()
  })

  it('counts notifications that arrive after the panel closes as unread again', () => {
    const bell = renderBell()
    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    fireEvent.click(bell)
    fireEvent.click(bell)
    expect(bell).toHaveAccessibleName('Notifications')

    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    expect(bell).toHaveAccessibleName('Notifications, 2 unread')
  })

  it('announces the unread count and clears it on open', () => {
    const bell = renderBell()
    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    expect(bell).toHaveAccessibleName('Notifications, 2 unread')
    fireEvent.click(bell)
    expect(bell).toHaveAccessibleName('Notifications')
    expect(bell).toHaveAttribute('aria-expanded', 'true')
  })

  it('lists the history newest first with tone text', () => {
    const bell = renderBell()
    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    fireEvent.click(bell)
    const region = screen.getByRole('region', { name: 'Notifications' })
    const items = region.querySelectorAll('li')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Error: The task could not be updated.')
    expect(items[1]).toHaveTextContent('Success: Task deleted.')
  })

  it('clears the history and keeps focus on the bell', () => {
    const bell = renderBell()
    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    fireEvent.click(bell)
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(screen.getByText('No notifications yet.')).toBeInTheDocument()
    expect(bell).toHaveFocus()
  })

  it('closes on Escape and refocuses the bell', () => {
    const bell = renderBell()
    fireEvent.click(bell)
    fireEvent.keyDown(screen.getByRole('region', { name: 'Notifications' }), { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument()
    expect(bell).toHaveAttribute('aria-expanded', 'false')
    expect(bell).toHaveFocus()
  })

  it('stamps each item with the time it arrived', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const arrived = new Date(2026, 11, 1, 9, 5)
    vi.setSystemTime(arrived)
    const bell = renderBell()
    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    fireEvent.click(bell)

    const times = screen.getByRole('region', { name: 'Notifications' }).querySelectorAll('time')
    expect(times).toHaveLength(2)
    const shown = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
    for (const time of times) {
      // Machine-readable for assistive tech, short local time for the eye.
      expect(time).toHaveAttribute('datetime', arrived.toISOString())
      // Exact: the formatted time may hold a narrow no-break space, which
      // toHaveTextContent would normalise on one side only.
      expect(time.textContent).toBe(shown.format(arrived))
    }
  })

  it('flags items that were unread when the panel opened until it closes', () => {
    const bell = renderBell()
    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    fireEvent.click(bell)
    const items = screen.getByRole('region', { name: 'Notifications' }).querySelectorAll('li')
    expect(items[0]).toHaveTextContent(/New$/)
    expect(items[1]).toHaveTextContent(/New$/)

    fireEvent.click(bell)
    fireEvent.click(bell)
    expect(screen.queryByText('New')).not.toBeInTheDocument()
  })

  it('flags items that arrive while the panel is open', () => {
    const bell = renderBell()
    fireEvent.click(bell)
    fireEvent.click(screen.getByRole('button', { name: 'emit' }))
    expect(screen.getAllByText('New')).toHaveLength(2)
    expect(bell).toHaveAccessibleName('Notifications')
  })
})

describe('NotificationsBell panel dismissal', () => {
  const panel = () => screen.queryByRole('region', { name: 'Notifications' })

  it('controls the panel only while it is open', async () => {
    const user = userEvent.setup()
    const bell = renderBell()
    expect(bell).not.toHaveAttribute('aria-controls')

    await user.click(bell)
    expect(bell).toHaveAttribute('aria-controls', panel()?.id)

    await user.click(bell)
    expect(panel()).not.toBeInTheDocument()
    expect(bell).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens from the keyboard', async () => {
    const user = userEvent.setup()
    const bell = renderBell()
    bell.focus()
    await user.keyboard('{Enter}')
    expect(panel()).toBeInTheDocument()
  })

  it('closes when focus moves past the bell', async () => {
    const user = userEvent.setup()
    const bell = renderBell()
    await user.click(bell)
    await user.tab()

    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus()
    expect(panel()).not.toBeInTheDocument()
  })

  it('stays open while focus moves within the panel', async () => {
    const user = userEvent.setup()
    const bell = renderBell()
    await user.click(screen.getByRole('button', { name: 'emit' }))
    await user.click(bell)
    await user.tab()

    expect(screen.getByRole('button', { name: 'Clear all' })).toHaveFocus()
    expect(panel()).toBeInTheDocument()
  })

  it('stays open when text inside the panel is clicked', async () => {
    const user = userEvent.setup()
    const bell = renderBell()
    await user.click(screen.getByRole('button', { name: 'emit' }))
    await user.click(bell)
    // The toast shows the same text; click the copy inside the panel.
    const openPanel = panel()
    if (!openPanel) throw new Error('panel did not open')
    await user.click(within(openPanel).getByText('Task deleted.'))

    expect(panel()).toBeInTheDocument()
    expect(bell).toHaveAttribute('aria-expanded', 'true')
  })

  it('closes from the backdrop and keeps focus on the bell', async () => {
    const user = userEvent.setup()
    const bell = renderBell()
    await user.click(bell)
    await user.click(screen.getByRole('button', { name: 'Close notifications' }))
    expect(panel()).not.toBeInTheDocument()
    expect(bell).toHaveFocus()
  })
})
