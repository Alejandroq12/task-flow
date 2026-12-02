import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { BACK_ONLINE_MESSAGE_MS, OfflineBanner } from '@/features/tasks/OfflineBanner'
import { createQueryWrapper } from '@/test/query'

/** Renders the banner inside a query client, which counts the queued saves. */
function renderBanner() {
  const { queryClient, wrapper } = createQueryWrapper()
  return { ...render(<OfflineBanner />, { wrapper }), queryClient }
}

afterEach(() => {
  onlineManager.setOnline(true)
  vi.useRealTimers()
})

describe('OfflineBanner', () => {
  it('shows nothing while online', () => {
    const { container } = renderBanner()
    expect(container.textContent).toBe('')
  })

  it('announces in a region that stays mounted when the connection drops', () => {
    const { container } = renderBanner()
    const region = container.querySelector('[aria-live="polite"]')
    expect(region).toBeEmptyDOMElement()

    act(() => {
      onlineManager.setOnline(false)
    })
    // Same element: only its content changes, so screen readers announce it.
    expect(screen.getByText('You are offline.').parentElement).toBe(region)
    expect(region).toHaveTextContent(/sent once you are back online/i)

    act(() => {
      onlineManager.setOnline(true)
    })
    expect(screen.queryByText('You are offline.')).not.toBeInTheDocument()
  })

  it('announces when the connection returns', () => {
    const { container } = renderBanner()
    expect(screen.queryByText('You are back online.')).not.toBeInTheDocument()

    act(() => {
      onlineManager.setOnline(false)
    })
    act(() => {
      onlineManager.setOnline(true)
    })
    expect(container.querySelector('[aria-live="polite"]')).toHaveTextContent(
      'You are back online.',
    )
  })

  it('clears the back-online message after a few seconds', () => {
    vi.useFakeTimers()
    const { container } = renderBanner()
    act(() => {
      onlineManager.setOnline(false)
    })
    act(() => {
      onlineManager.setOnline(true)
    })
    act(() => {
      vi.advanceTimersByTime(BACK_ONLINE_MESSAGE_MS - 1)
    })
    expect(screen.getByText('You are back online.')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(container.querySelector('[aria-live="polite"]')).toBeEmptyDOMElement()
  })

  it('keeps the offline notice when the connection drops again before the message clears', () => {
    vi.useFakeTimers()
    renderBanner()
    act(() => {
      onlineManager.setOnline(false)
    })
    act(() => {
      onlineManager.setOnline(true)
    })
    act(() => {
      onlineManager.setOnline(false)
    })
    act(() => {
      vi.advanceTimersByTime(BACK_ONLINE_MESSAGE_MS)
    })
    expect(screen.getByText('You are offline.')).toBeInTheDocument()
  })

  it('shows straight away when mounted offline', () => {
    onlineManager.setOnline(false)
    renderBanner()
    expect(screen.getByText('You are offline.')).toBeInTheDocument()
  })

  it('does not add a second status to the page', () => {
    onlineManager.setOnline(false)
    renderBanner()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('says how many changes are waiting to be sent', async () => {
    const { queryClient } = renderBanner()
    const queueSave = () => {
      void queryClient
        .getMutationCache()
        .build(queryClient, { mutationFn: () => Promise.resolve() })
        .execute(undefined)
    }
    act(() => {
      onlineManager.setOnline(false)
      queueSave()
    })
    expect(await screen.findByText('1 change is waiting to be sent.')).toBeInTheDocument()

    act(() => {
      queueSave()
    })
    expect(await screen.findByText('2 changes are waiting to be sent.')).toBeInTheDocument()
  })
})
