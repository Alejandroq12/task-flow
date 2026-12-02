import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

function Boom(): never {
  throw new Error('boom')
}

beforeEach(() => {
  // React logs every error a boundary catches; keep test output readable.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ErrorBoundary', () => {
  it('renders children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>content</p>
      </ErrorBoundary>,
    )
    expect(screen.getByText('content')).toBeInTheDocument()
  })

  it('shows the default fallback with retry and reload actions', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
  })

  it('names the tab after the failure until the children recover', async () => {
    const user = userEvent.setup()
    document.title = 'Task Flow'
    let shouldThrow = true
    function Flaky() {
      if (shouldThrow) throw new Error('flaky')
      return <p>recovered</p>
    }
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>,
    )
    expect(document.title).toBe('Something went wrong · Task Flow')
    shouldThrow = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(document.title).toBe('Task Flow')
  })

  it('renders the children again on Try again', async () => {
    const user = userEvent.setup()
    let shouldThrow = true
    function Flaky() {
      if (shouldThrow) throw new Error('flaky')
      return <p>recovered</p>
    }
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>,
    )
    shouldThrow = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('recovered')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('hands focus to the surrounding region once Try again works', async () => {
    const user = userEvent.setup()
    let shouldThrow = true
    function Flaky() {
      if (shouldThrow) throw new Error('flaky')
      return <p>recovered</p>
    }
    render(
      <main tabIndex={-1}>
        <ErrorBoundary>
          <Flaky />
        </ErrorBoundary>
      </main>,
    )
    shouldThrow = false
    // Nothing had focus when the first render failed, so Try again took it.
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByText('recovered')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('leaves focus with the children when they take it on recovery', async () => {
    const user = userEvent.setup()
    let shouldThrow = true
    function Flaky() {
      if (shouldThrow) throw new Error('flaky')
      return <input aria-label="Task name" autoFocus />
    }
    render(
      <main tabIndex={-1}>
        <ErrorBoundary>
          <Flaky />
        </ErrorBoundary>
      </main>,
    )
    shouldThrow = false
    await user.keyboard('{Enter}')
    expect(screen.getByRole('textbox', { name: 'Task name' })).toHaveFocus()
  })

  it('shows the fallback again when the retry fails too', async () => {
    const user = userEvent.setup()
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.')
  })

  it('says so each time Try again fails', async () => {
    const user = userEvent.setup()
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).not.toHaveTextContent('Trying again did not work.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    const first = screen.getByText('Trying again did not work.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    // A fresh node, so the alert reads it out again.
    expect(first).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Trying again did not work.')
  })

  it('forgets failed retries once the children recover', async () => {
    const user = userEvent.setup()
    let broken = true
    function Flaky() {
      const [crashed, setCrashed] = useState(false)
      if (broken || crashed) throw new Error('flaky')
      return (
        <button
          type="button"
          onClick={() => {
            setCrashed(true)
          }}
        >
          crash
        </button>
      )
    }
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>,
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Trying again did not work.')
    broken = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    // A new crash, not another failed retry.
    await user.click(screen.getByRole('button', { name: 'crash' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('Trying again did not work.')
  })

  it('moves focus lost in the crash to Try again', async () => {
    const user = userEvent.setup()
    function CrashOnClick() {
      const [crashed, setCrashed] = useState(false)
      if (crashed) throw new Error('crashed')
      return (
        <button
          type="button"
          onClick={() => {
            setCrashed(true)
          }}
        >
          crash
        </button>
      )
    }
    render(
      <ErrorBoundary>
        <CrashOnClick />
      </ErrorBoundary>,
    )
    await user.click(screen.getByRole('button', { name: 'crash' }))
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
  })

  it('leaves focus alone when it is still on the page', () => {
    function MaybeBoom({ crash }: { crash: boolean }) {
      if (crash) throw new Error('boom')
      return <p>content</p>
    }
    const { rerender } = render(
      <>
        <button type="button">outside</button>
        <ErrorBoundary>
          <MaybeBoom crash={false} />
        </ErrorBoundary>
      </>,
    )
    const outside = screen.getByRole('button', { name: 'outside' })
    outside.focus()
    rerender(
      <>
        <button type="button">outside</button>
        <ErrorBoundary>
          <MaybeBoom crash />
        </ErrorBoundary>
      </>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(outside).toHaveFocus()
  })

  it('shows what was thrown in development builds', async () => {
    const user = userEvent.setup()
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    await user.click(screen.getByText('Error details (development only)'))
    expect(screen.getByText(/Error: boom/)).toBeInTheDocument()
  })

  it('shows a thrown value that is not an Error in development builds', async () => {
    const user = userEvent.setup()
    function ThrowsString(): never {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the case under test
      throw 'plain string'
    }
    render(
      <ErrorBoundary>
        <ThrowsString />
      </ErrorBoundary>,
    )
    await user.click(screen.getByText('Error details (development only)'))
    expect(screen.getByText('plain string')).toBeInTheDocument()
  })

  it('still renders the fallback for a thrown value String() cannot convert', () => {
    function ThrowsBareObject(): never {
      // No prototype, so no toString for String() to call.
      const bare: unknown = Object.create(null)
      throw bare
    }
    render(
      <ErrorBoundary>
        <ThrowsBareObject />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong.')
    expect(screen.getByText('[object Object]')).toBeInTheDocument()
  })

  it('keeps what was thrown out of production builds', () => {
    vi.stubEnv('DEV', false)
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText('Error details (development only)')).not.toBeInTheDocument()
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument()
  })

  it('renders a custom fallback when given', () => {
    render(
      <ErrorBoundary fallback={<p>custom fallback</p>}>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByText('custom fallback')).toBeInTheDocument()
  })
})
