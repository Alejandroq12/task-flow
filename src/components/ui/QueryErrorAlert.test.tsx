import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryErrorAlert } from '@/components/ui/QueryErrorAlert'

describe('QueryErrorAlert', () => {
  it('renders the message as an alert and retries on click', () => {
    const onRetry = vi.fn()
    render(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Loading failed.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('disables the button while a retry is in flight', () => {
    render(<QueryErrorAlert message="Loading failed." onRetry={vi.fn()} retrying />)
    expect(screen.getByRole('button', { name: 'Retrying…' })).toBeDisabled()
  })
})
