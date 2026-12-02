import { describe, expect, it, vi } from 'vitest'
import { useEffect, useState } from 'react'
import { screen } from '@testing-library/react'
import { useLocation, useParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useNotify } from '@/components/ui/notifications-context'
import { useViewLayout } from '@/components/layout/view-layout'
import { renderWithProviders } from '@/test/render'
import { createTestQueryClient } from '@/test/query'

function Location() {
  const { pathname, search } = useLocation()
  return <p>{pathname + search}</p>
}

function TaskId() {
  const { id } = useParams()
  return <p>Task {id}</p>
}

function LayoutSwitch() {
  const { layout, setLayout } = useViewLayout()
  return (
    <button
      type="button"
      onClick={() => {
        setLayout('list')
      }}
    >
      Showing {layout}
    </button>
  )
}

function SaveButton() {
  const notify = useNotify()
  return (
    <button
      type="button"
      onClick={() => {
        notify('Task saved', 'success')
      }}
    >
      Save
    </button>
  )
}

function CachedGreeting() {
  const greeting = useQueryClient().getQueryData<string>(['greeting'])
  return <p>{greeting}</p>
}

/** Counts its own clicks, so a test can tell a rerender from a remount. */
function Counter({ label }: { label: string }) {
  const [count, setCount] = useState(0)
  return (
    <button
      type="button"
      onClick={() => {
        setCount((previous) => previous + 1)
      }}
    >
      {label}: {count}
    </button>
  )
}

/** Reports each run and cleanup of its effect. */
function EffectLog({ onEvent }: { onEvent: (event: 'mount' | 'cleanup') => void }) {
  useEffect(() => {
    onEvent('mount')
    return () => {
      onEvent('cleanup')
    }
  }, [onEvent])
  return null
}

function Broken(): never {
  throw new Error('Broken on purpose')
}

describe('renderWithProviders', () => {
  it('starts the router at the given URL', () => {
    renderWithProviders(<Location />, { route: '/my-task?q=Slack' })
    expect(screen.getByText('/my-task?q=Slack')).toBeInTheDocument()
  })

  it('starts at the root by default', () => {
    const { router } = renderWithProviders(<Location />)
    expect(screen.getByText('/')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('mounts the view at a route pattern so it can read params', () => {
    renderWithProviders(<TaskId />, { route: '/tasks/42', path: '/tasks/:id' })
    expect(screen.getByText('Task 42')).toBeInTheDocument()
  })

  it('provides the grid/list choice like Layout does', async () => {
    const setLayout = vi.fn()
    const { user } = renderWithProviders(<LayoutSwitch />, {
      viewLayout: { layout: 'grid', setLayout },
    })
    await user.click(screen.getByRole('button', { name: 'Showing grid' }))
    expect(setLayout).toHaveBeenCalledExactlyOnceWith('list')
  })

  it('mounts the notifications provider with its toasts', async () => {
    const { user } = renderWithProviders(<SaveButton />)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Task saved')).toBeInTheDocument()
  })

  it('renders with the query client it was given and returns it', () => {
    const queryClient = createTestQueryClient()
    queryClient.setQueryData(['greeting'], 'Hello from the cache')
    const result = renderWithProviders(<CachedGreeting />, { queryClient })
    expect(screen.getByText('Hello from the cache')).toBeInTheDocument()
    expect(result.queryClient).toBe(queryClient)
  })

  it('renders under StrictMode, replaying effects like the dev build', () => {
    const onEvent = vi.fn()
    renderWithProviders(<EffectLog onEvent={onEvent} />)
    expect(onEvent.mock.calls).toEqual([['mount'], ['cleanup'], ['mount']])
  })

  it('passes user-event options through, so clicks work under fake timers', async () => {
    vi.useFakeTimers()
    // RTL's asyncWrapper ends each user-event call on a setTimeout(0) and only
    // advances it itself when it sees Jest's fake timers; point it at Vitest's.
    vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) })
    const { user } = renderWithProviders(<SaveButton />, {
      userOptions: {
        advanceTimers: (ms) => {
          vi.advanceTimersByTime(ms)
        },
      },
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Task saved')).toBeInTheDocument()
  })

  it('rerenders with new props inside the same providers, keeping state and URL', async () => {
    const { user, router, rerender } = renderWithProviders(<Counter label="Before" />, {
      route: '/my-task?q=Slack',
    })
    await user.click(screen.getByRole('button', { name: 'Before: 0' }))

    rerender(<Counter label="After" />)

    expect(screen.getByRole('button', { name: 'After: 1' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?q=Slack')
  })

  it('rerenders a different element where the first one was', () => {
    const queryClient = createTestQueryClient()
    queryClient.setQueryData(['greeting'], 'Still cached')
    const { rerender } = renderWithProviders(<Counter label="First" />, { queryClient })

    rerender(<CachedGreeting />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Still cached')).toBeInTheDocument()
  })

  it('throws a render error instead of showing the router error page', () => {
    // React and the router both log the caught error; keep the output clean.
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(() => renderWithProviders(<Broken />)).toThrow('Broken on purpose')
  })

  it('throws a render error from inside the layout route too', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(() =>
      renderWithProviders(<Broken />, { viewLayout: { layout: 'grid', setLayout: vi.fn() } }),
    ).toThrow('Broken on purpose')
  })

  it('throws when a rerender breaks the page', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { rerender } = renderWithProviders(<Counter label="Fine" />)
    expect(() => {
      rerender(<Broken />)
    }).toThrow('Broken on purpose')
  })

  it('runs effects once when StrictMode is turned off', () => {
    const onEvent = vi.fn()
    renderWithProviders(<EffectLog onEvent={onEvent} />, { strictMode: false })
    expect(onEvent).toHaveBeenCalledExactlyOnceWith('mount')
  })
})
