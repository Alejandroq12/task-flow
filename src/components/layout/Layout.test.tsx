import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect } from 'react'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Layout } from '@/components/layout/Layout'
import { useViewLayout } from '@/components/layout/view-layout'
import { NotificationsProvider } from '@/components/ui/notifications'
import { makeFixtureProfile, tasksRequestMock } from '@/test/fixtures'
import { stubMatchMedia } from '@/test/match-media'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  // index.html's title: what the tab says before a page names itself.
  document.title = 'Task Flow'
  tasksRequestMock().mockReset()
  tasksRequestMock().mockResolvedValue({ profile: makeFixtureProfile() })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/** A page that names the tab the way the real pages do. */
function TitledPage({ title }: { title: string }) {
  useEffect(() => {
    document.title = title
  }, [title])
  return <h1>{title}</h1>
}

/** Names the tab once the test calls this, like a lazy page after its code loads. */
let nameLatePage: () => void = () => undefined

/** Shows the shared grid/list choice and switches it to list. */
function LayoutProbe() {
  const { layout, setLayout } = useViewLayout()
  return (
    <button
      type="button"
      onClick={() => {
        setLayout('list')
      }}
    >
      layout: {layout}
    </button>
  )
}

function LateTitledPage() {
  useEffect(() => {
    nameLatePage = () => {
      document.title = 'Late page'
    }
  }, [])
  return null
}

function renderLayout(path = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <Layout />,
        children: [
          { index: true, element: <h1>Page</h1> },
          { path: 'other', element: <TitledPage title="Other page" /> },
          { path: 'other-twin', element: <TitledPage title="Other page" /> },
          { path: 'late', element: <LateTitledPage /> },
          { path: 'probe', element: <LayoutProbe /> },
          { path: 'linking', element: <Link to="/other">To other page</Link> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(
    <QueryClientProvider client={queryClient}>
      <NotificationsProvider>
        <RouterProvider router={router} />
      </NotificationsProvider>
    </QueryClientProvider>,
  )
  return router
}

const trigger = () => screen.getByRole('button', { name: /open navigation/i, hidden: true })

describe('Layout', () => {
  it('makes the page behind the open drawer inert', async () => {
    const user = userEvent.setup()
    renderLayout()
    const main = screen.getByRole('main')
    const column = main.parentElement
    expect(column).not.toHaveAttribute('inert')

    await user.click(trigger())
    expect(column).toHaveAttribute('inert')

    await user.keyboard('{Escape}')
    expect(column).not.toHaveAttribute('inert')
  })

  it('closes the drawer on Escape and returns focus to its trigger', async () => {
    const user = userEvent.setup()
    renderLayout()
    await user.click(trigger())
    expect(screen.getByRole('dialog', { name: 'Navigation' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Navigation' })).not.toBeInTheDocument()
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(trigger()).toHaveFocus()
  })

  it('leaves the drawer open for an Escape a control inside already handled', async () => {
    const user = userEvent.setup()
    renderLayout()
    await user.click(trigger())
    const drawer = screen.getByRole('dialog', { name: 'Navigation' })
    const handleEscape = (event: KeyboardEvent) => {
      event.preventDefault()
    }
    drawer.addEventListener('keydown', handleEscape)
    try {
      await user.keyboard('{Escape}')
      expect(screen.getByRole('dialog', { name: 'Navigation' })).toBeInTheDocument()
    } finally {
      drawer.removeEventListener('keydown', handleEscape)
    }
  })

  it('closes the drawer when a nav link is followed', async () => {
    const user = userEvent.setup()
    renderLayout()
    await user.click(trigger())
    await user.click(screen.getByRole('link', { name: /dashboard/i }))
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
  })

  it('takes the skip link out of reach while the drawer is open', async () => {
    const user = userEvent.setup()
    renderLayout()
    const skipLink = screen.getByRole('link', { name: /skip to main content/i })
    expect(skipLink).not.toHaveAttribute('inert')

    await user.click(trigger())
    expect(skipLink).toHaveAttribute('inert')
  })

  it('moves focus to <main> from the skip link without touching the URL hash', async () => {
    const user = userEvent.setup()
    renderLayout()
    await user.click(screen.getByRole('link', { name: /skip to main content/i }))
    expect(screen.getByRole('main')).toHaveFocus()
    expect(window.location.hash).toBe('')
  })

  it('scrolls the content back to the top on page change but not on query change', async () => {
    const router = renderLayout()
    const main = screen.getByRole('main')

    main.scrollTop = 200
    await act(async () => {
      await router.navigate('/?q=slack')
    })
    expect(main.scrollTop).toBe(200)

    await act(async () => {
      await router.navigate('/other')
    })
    expect(main.scrollTop).toBe(0)
  })

  it('moves focus to <main> when the page change unmounts the focused control', async () => {
    const user = userEvent.setup()
    renderLayout('/linking')
    await user.click(screen.getByRole('link', { name: 'To other page' }))

    expect(screen.getByRole('heading', { name: 'Other page' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('leaves focus on a control that survives the page change', async () => {
    const user = userEvent.setup()
    renderLayout('/other')
    const dashboard = screen.getByRole('link', { name: /dashboard/i })
    await user.click(dashboard)

    expect(screen.getByRole('heading', { name: 'Page' })).toBeInTheDocument()
    expect(dashboard).toHaveFocus()
  })

  it('leaves focus alone on the first render', () => {
    renderLayout()
    expect(document.body).toHaveFocus()
  })

  it('announces the new page title after client-side navigation only', async () => {
    const router = renderLayout()
    const announcer = screen.getByTestId('route-announcer')
    expect(announcer).toBeEmptyDOMElement()

    await act(async () => {
      await router.navigate('/?q=slack')
    })
    expect(announcer).toBeEmptyDOMElement()

    await act(async () => {
      await router.navigate('/other')
    })
    expect(announcer).toHaveTextContent('Other page')
  })

  it('announces a page whose title matches the previous one', async () => {
    const router = renderLayout()
    const announcer = screen.getByTestId('route-announcer')

    await act(async () => {
      await router.navigate('/other')
    })
    const first = announcer.textContent

    await act(async () => {
      await router.navigate('/other-twin')
    })
    // Unchanged text would not be spoken again.
    expect(announcer.textContent).not.toBe(first)
    expect(announcer).toHaveTextContent('Other page')
  })

  it('waits for a page that names itself late before announcing it', async () => {
    const router = renderLayout()
    const announcer = screen.getByTestId('route-announcer')

    await act(async () => {
      await router.navigate('/late')
    })
    // The tab still has the base title: announcing it would name no page.
    expect(announcer).toBeEmptyDOMElement()

    act(() => {
      nameLatePage()
    })
    await waitFor(() => {
      expect(announcer).toHaveTextContent('Late page')
    })
  })

  it('closes the drawer when the viewport grows to the desktop breakpoint', async () => {
    const user = userEvent.setup()
    const media = stubMatchMedia(false)
    renderLayout()
    await user.click(trigger())
    expect(trigger()).toHaveAttribute('aria-expanded', 'true')

    act(() => {
      media.setMatches(true)
    })
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    // The closed drawer stops listening for the breakpoint.
    expect(media.listenerCount()).toBe(0)
  })
})

describe('Layout go-to shortcuts', () => {
  it('jumps to Dashboard on g then d', async () => {
    const user = userEvent.setup()
    const router = renderLayout('/other')
    await user.keyboard('gd')

    expect(router.state.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { name: 'Page' })).toBeInTheDocument()
  })

  it('stays put on g then d while the navigation drawer is open', async () => {
    const user = userEvent.setup()
    const router = renderLayout('/other')
    await user.click(trigger())
    await user.keyboard('gd')

    expect(router.state.location.pathname).toBe('/other')
  })
})

describe('Layout board layout choice', () => {
  it('starts in grid and remembers a switch to list across reloads', async () => {
    const user = userEvent.setup()
    renderLayout('/probe')
    await user.click(screen.getByRole('button', { name: 'layout: grid' }))
    expect(screen.getByRole('button', { name: 'layout: list' })).toBeInTheDocument()

    // A fresh mount, as after a reload.
    cleanup()
    renderLayout('/probe')
    expect(screen.getByRole('button', { name: 'layout: list' })).toBeInTheDocument()
  })
})

describe('Layout shortcuts dialog', () => {
  it('opens on ? and hands focus back when closed', async () => {
    const user = userEvent.setup()
    renderLayout()
    const bell = screen.getByRole('button', { name: /^notifications/i })
    bell.focus()
    await user.keyboard('?')

    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(dialog).toContainElement(document.activeElement as HTMLElement)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument()
    expect(bell).toHaveFocus()
  })

  it('closes on a second ? and hands focus back', async () => {
    const user = userEvent.setup()
    renderLayout()
    const bell = screen.getByRole('button', { name: /^notifications/i })
    bell.focus()
    await user.keyboard('?')
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()

    await user.keyboard('?')
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument()
    expect(bell).toHaveFocus()
  })

  it('opens from the sidebar button and hands focus back to it', async () => {
    const user = userEvent.setup()
    renderLayout()
    const button = screen.getByRole('button', { name: 'Keyboard shortcuts' })
    await user.click(button)
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('stays shut on ? while the navigation drawer is open', async () => {
    const user = userEvent.setup()
    renderLayout()
    await user.click(trigger())
    await user.keyboard('?')

    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Navigation' })).toContainElement(
      document.activeElement as HTMLElement,
    )
  })

  it('lets ? be typed into the search field', async () => {
    const user = userEvent.setup()
    renderLayout()
    await user.type(screen.getByRole('textbox', { name: 'Search tasks' }), 'why?')

    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Search tasks' })).toHaveValue('why?')
  })
})
