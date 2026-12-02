import { useEffect, useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { NotificationsProvider } from '@/components/ui/notifications'
import { useNotifications, useNotify } from '@/components/ui/notifications-context'

function Trigger() {
  const notify = useNotify()
  const { notifications } = useNotifications()
  const sent = useRef(0)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          sent.current += 1
          notify(`Saved #${String(sent.current)}.`, 'success')
        }}
      >
        succeed again
      </button>
      <button
        type="button"
        onClick={() => {
          notify('Saved.', 'success')
        }}
      >
        succeed
      </button>
      <button
        type="button"
        onClick={() => {
          notify('Failed.', 'error')
        }}
      >
        fail
      </button>
      <output data-testid="history">{notifications.map((item) => item.message).join('|')}</output>
    </>
  )
}

function renderProvider() {
  return render(
    <NotificationsProvider>
      <Trigger />
    </NotificationsProvider>,
  )
}

function liveRegion() {
  const region = document.querySelector('[aria-live="polite"]')
  if (!(region instanceof HTMLElement)) throw new Error('live region not rendered')
  return region
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('NotificationsProvider toasts', () => {
  it('mounts an empty polite live region up front', () => {
    renderProvider()
    expect(liveRegion()).toBeEmptyDOMElement()
  })

  it('shows a success toast and records it in the history', () => {
    renderProvider()
    fireEvent.click(screen.getByRole('button', { name: 'succeed' }))
    expect(liveRegion()).toHaveTextContent('Saved.')
    expect(screen.getByTestId('history')).toHaveTextContent('Saved.')
  })

  it('hides the toast after its timeout but keeps the history', () => {
    renderProvider()
    fireEvent.click(screen.getByRole('button', { name: 'succeed' }))
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(liveRegion()).toBeEmptyDOMElement()
    expect(screen.getByTestId('history')).toHaveTextContent('Saved.')
  })

  it('holds toasts while hovered and resumes on leave', () => {
    renderProvider()
    fireEvent.click(screen.getByRole('button', { name: 'succeed' }))
    const toast = screen.getByText('Saved.', { selector: '[aria-live] p' })
    fireEvent.pointerEnter(toast)
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(liveRegion()).toHaveTextContent('Saved.')
    fireEvent.pointerLeave(toast)
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(liveRegion()).toBeEmptyDOMElement()
  })

  it('dismisses a toast from its close button', () => {
    renderProvider()
    fireEvent.click(screen.getByRole('button', { name: 'succeed' }))
    fireEvent.click(screen.getByRole('button', { name: /dismiss notification/i }))
    expect(liveRegion()).toBeEmptyDOMElement()
  })

  it('keeps at most three toasts on screen', () => {
    renderProvider()
    const succeed = screen.getByRole('button', { name: 'succeed again' })
    for (let i = 0; i < 5; i += 1) fireEvent.click(succeed)
    expect(liveRegion().querySelectorAll('p')).toHaveLength(3)
  })

  it('moves focus on when the cap drops the focused toast, keeping the stack held', () => {
    renderProvider()
    const succeed = screen.getByRole('button', { name: 'succeed again' })
    for (let i = 0; i < 3; i += 1) fireEvent.click(succeed)
    const [oldest, next] = screen.getAllByRole('button', { name: /dismiss notification/i })
    act(() => {
      oldest?.focus()
    })
    fireEvent.click(succeed)
    expect(oldest).not.toBeInTheDocument()
    expect(next).toHaveFocus()
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(liveRegion().querySelectorAll('p')).toHaveLength(3)
  })

  it('replaces a toast instead of stacking the same message twice', () => {
    renderProvider()
    const succeed = screen.getByRole('button', { name: 'succeed' })
    fireEvent.click(succeed)
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    fireEvent.click(succeed)
    expect(liveRegion().querySelectorAll('p')).toHaveLength(1)
    expect(screen.getByTestId('history')).toHaveTextContent('Saved.|Saved.')
    // The repeat gets a full four seconds of its own.
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(liveRegion()).toHaveTextContent('Saved.')
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(liveRegion()).toBeEmptyDOMElement()
  })

  it('does not toast errors', () => {
    renderProvider()
    fireEvent.click(screen.getByRole('button', { name: 'fail' }))
    expect(liveRegion()).toBeEmptyDOMElement()
    expect(screen.getByTestId('history')).toHaveTextContent('Failed.')
  })
})

function HistoryProbe() {
  const notify = useNotify()
  const { notifications, markAllRead, clearAll } = useNotifications()
  const sent = useRef(0)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          sent.current += 1
          notify(`Message ${String(sent.current)}`, 'error')
        }}
      >
        add
      </button>
      <button type="button" onClick={markAllRead}>
        read all
      </button>
      <button type="button" onClick={clearAll}>
        clear
      </button>
      <ul aria-label="history">
        {notifications.map((item) => (
          <li key={item.id}>
            {item.message} {item.read ? 'read' : 'unread'}
          </li>
        ))}
      </ul>
    </>
  )
}

describe('NotificationsProvider history', () => {
  const renderHistory = () =>
    render(
      <NotificationsProvider>
        <HistoryProbe />
      </NotificationsProvider>,
    )
  const entries = () => screen.queryAllByRole('listitem').map((item) => item.textContent)
  const add = (times: number) => {
    for (let i = 0; i < times; i += 1) fireEvent.click(screen.getByRole('button', { name: 'add' }))
  }

  it('lists the newest notification first, unread', () => {
    renderHistory()
    add(2)
    expect(entries()).toEqual(['Message 2 unread', 'Message 1 unread'])
  })

  it('keeps only the ten most recent', () => {
    renderHistory()
    add(12)
    const items = entries()
    expect(items).toHaveLength(10)
    expect(items[0]).toBe('Message 12 unread')
    expect(items.at(-1)).toBe('Message 3 unread')
  })

  it('marks every notification read', () => {
    renderHistory()
    add(2)
    fireEvent.click(screen.getByRole('button', { name: 'read all' }))
    expect(entries()).toEqual(['Message 2 read', 'Message 1 read'])
  })

  it('clears the history', () => {
    renderHistory()
    add(2)
    fireEvent.click(screen.getByRole('button', { name: 'clear' }))
    expect(entries()).toEqual([])
  })

  it('records when each notification was created', () => {
    vi.setSystemTime(new Date('2026-03-04T05:06:07Z'))
    function Stamp() {
      const notify = useNotify()
      const { notifications } = useNotifications()
      return (
        <>
          <button
            type="button"
            onClick={() => {
              notify('Saved.', 'success')
            }}
          >
            go
          </button>
          <output>{notifications[0]?.createdAt}</output>
        </>
      )
    }
    render(
      <NotificationsProvider>
        <Stamp />
      </NotificationsProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'go' }))
    expect(screen.getByRole('status')).toHaveTextContent(String(Date.parse('2026-03-04T05:06:07Z')))
  })
})

describe('notification hooks', () => {
  it('throw a helpful error outside a NotificationsProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    function Orphan() {
      useNotify()
      return null
    }
    expect(() => render(<Orphan />)).toThrow(/NotificationsProvider/)
    vi.restoreAllMocks()
  })

  it('hand out the same functions as notifications come in', () => {
    // Callers list them as effect and callback dependencies.
    const seen: unknown[][] = []
    function Probe() {
      const notify = useNotify()
      const { markAllRead, clearAll } = useNotifications()
      useEffect(() => {
        seen.push([notify, markAllRead, clearAll])
      })
      return (
        <button
          type="button"
          onClick={() => {
            notify('Saved.', 'success')
          }}
        >
          send
        </button>
      )
    }
    render(
      <NotificationsProvider>
        <Probe />
      </NotificationsProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'send' }))
    fireEvent.click(screen.getByRole('button', { name: 'send' }))
    expect(seen.length).toBeGreaterThan(1)
    const [first] = seen
    for (const functions of seen) {
      functions.forEach((fn, index) => {
        expect(fn).toBe(first?.[index])
      })
    }
  })
})
