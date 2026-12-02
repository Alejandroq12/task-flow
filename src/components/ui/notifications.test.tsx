import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { NotificationsProvider } from '@/components/ui/notifications'
import { useNotifications, useNotify } from '@/components/ui/notifications-context'

function Trigger() {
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
    fireEvent.mouseEnter(toast)
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(liveRegion()).toHaveTextContent('Saved.')
    fireEvent.mouseLeave(toast)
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
    const succeed = screen.getByRole('button', { name: 'succeed' })
    for (let i = 0; i < 5; i += 1) fireEvent.click(succeed)
    expect(liveRegion().querySelectorAll('p')).toHaveLength(3)
  })

  it('does not toast errors', () => {
    renderProvider()
    fireEvent.click(screen.getByRole('button', { name: 'fail' }))
    expect(liveRegion()).toBeEmptyDOMElement()
    expect(screen.getByTestId('history')).toHaveTextContent('Failed.')
  })
})
