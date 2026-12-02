import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryErrorAlert } from '@/components/ui/QueryErrorAlert'

describe('QueryErrorAlert', () => {
  it('renders the message as an alert and retries on click', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    render(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Loading failed.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('retries from the keyboard', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    render(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    await user.tab()
    await user.keyboard('{Enter}')
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('marks the button unavailable while a retry is in flight', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    render(<QueryErrorAlert message="Loading failed." onRetry={onRetry} retrying />)
    const button = screen.getByRole('button', { name: 'Retrying…' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await user.click(button)
    expect(onRetry).not.toHaveBeenCalled()
  })

  it('offers the retry again once the attempt settles', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const { rerender } = render(
      <QueryErrorAlert message="Loading failed." onRetry={onRetry} retrying />,
    )
    rerender(<QueryErrorAlert message="Still failing." onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Still failing.')
    const button = screen.getByRole('button', { name: 'Try again' })
    expect(button).toHaveAttribute('aria-disabled', 'false')
    await user.click(button)
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('says so when a retry fails, even if the message has not changed', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const { rerender } = render(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    expect(screen.getByRole('alert')).not.toHaveTextContent('The retry did not work.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    rerender(<QueryErrorAlert message="Loading failed." onRetry={onRetry} retrying />)
    expect(screen.getByRole('alert')).not.toHaveTextContent('The retry did not work.')
    rerender(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('The retry did not work.')
  })

  it('reports each failed retry as a new message', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const { rerender } = render(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    rerender(<QueryErrorAlert message="Loading failed." onRetry={onRetry} retrying />)
    rerender(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    const first = screen.getByText('The retry did not work.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    rerender(<QueryErrorAlert message="Loading failed." onRetry={onRetry} retrying />)
    rerender(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    // A fresh node, so the alert reads it out again.
    expect(first).not.toBeInTheDocument()
    expect(screen.getByText('The retry did not work.')).toBeInTheDocument()
  })

  it('stays quiet when a refetch nobody asked for here fails', () => {
    const onRetry = vi.fn()
    const { rerender } = render(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    // A background refetch, e.g. on window focus.
    rerender(<QueryErrorAlert message="Loading failed." onRetry={onRetry} retrying />)
    rerender(<QueryErrorAlert message="Loading failed." onRetry={onRetry} />)
    expect(screen.getByRole('alert')).not.toHaveTextContent('The retry did not work.')
  })

  it('hands focus to the surrounding region once a retry succeeds', async () => {
    const user = userEvent.setup()
    function Results({ failed }: { failed: boolean }) {
      return (
        <section aria-label="Results" tabIndex={-1}>
          {failed ? (
            <QueryErrorAlert message="Loading failed." onRetry={vi.fn()} />
          ) : (
            <p>Loaded.</p>
          )}
        </section>
      )
    }
    const { rerender } = render(<Results failed />)
    await user.tab()
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
    rerender(<Results failed={false} />)
    expect(screen.getByRole('region', { name: 'Results' })).toHaveFocus()
  })

  it('keeps focus on the button when a retry starts', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<QueryErrorAlert message="Loading failed." onRetry={vi.fn()} />)
    await user.tab()
    rerender(<QueryErrorAlert message="Loading failed." onRetry={vi.fn()} retrying />)
    expect(screen.getByRole('button', { name: 'Retrying…' })).toHaveFocus()
  })
})
