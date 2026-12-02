import { afterEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { OfflineBanner } from '@/features/tasks/OfflineBanner'

afterEach(() => {
  onlineManager.setOnline(true)
})

describe('OfflineBanner', () => {
  it('shows nothing while online', () => {
    const { container } = render(<OfflineBanner />)
    expect(container.textContent).toBe('')
  })

  it('announces in a region that stays mounted when the connection drops', () => {
    const { container } = render(<OfflineBanner />)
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
    const { container } = render(<OfflineBanner />)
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

  it('shows straight away when mounted offline', () => {
    onlineManager.setOnline(false)
    render(<OfflineBanner />)
    expect(screen.getByText('You are offline.')).toBeInTheDocument()
  })

  it('does not add a second status to the page', () => {
    onlineManager.setOnline(false)
    render(<OfflineBanner />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
