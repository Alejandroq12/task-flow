import { afterEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { OfflineBanner } from '@/features/tasks/OfflineBanner'

afterEach(() => {
  onlineManager.setOnline(true)
})

describe('OfflineBanner', () => {
  it('renders nothing while online', () => {
    const { container } = render(<OfflineBanner />)
    expect(container).toBeEmptyDOMElement()
  })

  it('announces when the connection drops and hides once it returns', () => {
    render(<OfflineBanner />)

    act(() => {
      onlineManager.setOnline(false)
    })
    expect(screen.getByRole('status')).toHaveTextContent(/you are offline/i)
    expect(screen.getByRole('status')).toHaveTextContent(/sent once you are back online/i)

    act(() => {
      onlineManager.setOnline(true)
    })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows straight away when mounted offline', () => {
    onlineManager.setOnline(false)
    render(<OfflineBanner />)
    expect(screen.getByRole('status')).toHaveTextContent(/you are offline/i)
  })
})
