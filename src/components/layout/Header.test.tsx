import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import avatarUrl from '@/assets/avatar.png'
import { Header } from '@/components/layout/Header'
import { NotificationsProvider } from '@/components/ui/notifications'
import { makeFixtureProfile, tasksRequestMock } from '@/test/fixtures'
import { stubMatchMedia } from '@/test/match-media'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

beforeEach(() => {
  tasksRequestMock().mockReset()
  tasksRequestMock().mockResolvedValue({ profile: makeFixtureProfile() })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function LocationProbe() {
  return <output data-testid="search">{useLocation().search}</output>
}

function renderHeader(path = '/', onOpenSidebar = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  // Header lives in a layout route, as in the app, so it survives navigation.
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <>
            <Header sidebarOpen={false} onOpenSidebar={onOpenSidebar} />
            <LocationProbe />
            <Outlet />
          </>
        ),
        children: [{ index: true }, { path: 'my-task' }, { path: 'other' }, { path: 'settings' }],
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

const searchField = () => screen.getByRole('textbox', { name: 'Search tasks' })
const urlSearch = () => screen.getByTestId('search').textContent

describe('Header search', () => {
  it('opens the collapsed mobile field from the toggle and focuses it', async () => {
    const user = userEvent.setup()
    renderHeader()
    const toggle = screen.getByRole('button', { name: /open search/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(searchField()).toHaveClass('hidden')

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(searchField()).not.toHaveClass('hidden')
    expect(searchField()).toHaveFocus()
  })

  it('collapses on Escape and returns focus to the toggle', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: /open search/i }))
    await user.keyboard('{Escape}')

    const toggle = screen.getByRole('button', { name: /open search/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
  })

  it('leaves focus in the always-visible field on Escape at desktop width', async () => {
    const user = userEvent.setup()
    // Every media query matches, as on a desktop-width viewport.
    stubMatchMedia(true)
    renderHeader('/?q=slack')
    searchField().focus()
    await user.keyboard('{Escape}')

    expect(searchField()).toHaveFocus()
    expect(searchField()).toHaveValue('slack')
  })

  it('starts expanded with the current query when ?q= is set', () => {
    renderHeader('/?q=slack')
    expect(searchField()).toHaveValue('slack')
    expect(screen.getByRole('button', { name: /close search/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('writes the trimmed query to the URL after typing pauses', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.type(searchField(), '  slack ')
    await waitFor(() => {
      expect(urlSearch()).toBe('?q=slack')
    })
    expect(searchField()).toHaveValue('  slack ')
  })

  it('applies the query immediately on Enter', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.type(searchField(), 'slack{Enter}')
    expect(urlSearch()).toBe('?q=slack')
  })

  it('clears the field and the URL from the clear button', async () => {
    const user = userEvent.setup()
    renderHeader('/?q=slack&status=TODO')
    await user.click(screen.getByRole('button', { name: /clear search/i }))
    expect(searchField()).toHaveValue('')
    expect(searchField()).toHaveFocus()
    expect(urlSearch()).toBe('?status=TODO')
    expect(screen.queryByRole('button', { name: /clear search/i })).not.toBeInTheDocument()
  })

  it('adopts external URL changes to ?q=', async () => {
    const router = renderHeader('/?q=slack')
    await act(async () => {
      await router.navigate('/?q=twitter')
    })
    expect(searchField()).toHaveValue('twitter')
  })

  it('drops a pending draft when the page changes before it is written', async () => {
    const user = userEvent.setup()
    const router = renderHeader()
    await user.type(searchField(), 'slack')
    await act(async () => {
      await router.navigate('/other')
    })

    expect(searchField()).toHaveValue('')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400))
    })
    expect(router.state.location.pathname).toBe('/other')
    expect(urlSearch()).toBe('')
  })

  it('opens the Dashboard with the search from a page without a board', async () => {
    const user = userEvent.setup()
    const router = renderHeader('/settings')
    await user.type(searchField(), 'slack')
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/')
    })
    expect(urlSearch()).toBe('?q=slack')
    expect(searchField()).toHaveValue('slack')
    expect(searchField()).toHaveFocus()

    // A new entry, so Back returns to the page the search started from.
    await act(async () => {
      await router.navigate(-1)
    })
    expect(router.state.location.pathname).toBe('/settings')
  })

  it('filters a board page in place however its path is spelled', async () => {
    const user = userEvent.setup()
    const router = renderHeader('/My-Task/')
    await user.type(searchField(), 'slack')
    await waitFor(() => {
      expect(urlSearch()).toBe('?q=slack')
    })
    expect(router.state.location.pathname).toBe('/My-Task/')
  })

  it('opens the Dashboard at once on Enter from a page without a board', async () => {
    const user = userEvent.setup()
    const router = renderHeader('/settings')
    await user.type(searchField(), ' slack {Enter}')
    // A timeout inside the debounce, so only Enter can have navigated.
    await waitFor(
      () => {
        expect(router.state.location.pathname).toBe('/')
      },
      { timeout: 200 },
    )
    expect(urlSearch()).toBe('?q=slack')
  })

  it('collapses the mobile field on a page change that leaves no search', async () => {
    const router = renderHeader('/?q=slack')
    expect(screen.getByRole('button', { name: 'Close search' })).toBeInTheDocument()

    await act(async () => {
      await router.navigate('/other')
    })
    const toggle = screen.getByRole('button', { name: 'Open search' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(searchField()).toHaveClass('hidden')
  })

  it('keeps the mobile field open across a page change while it has focus', async () => {
    const user = userEvent.setup()
    const router = renderHeader()
    await user.click(screen.getByRole('button', { name: 'Open search' }))
    expect(searchField()).toHaveFocus()

    await act(async () => {
      await router.navigate('/other')
    })
    expect(screen.getByRole('button', { name: 'Close search' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(searchField()).toHaveFocus()
  })

  it('flags an active filter on the collapsed toggle', async () => {
    const user = userEvent.setup()
    renderHeader('/?q=slack')
    await user.click(screen.getByRole('button', { name: /close search/i }))
    expect(screen.getByRole('button', { name: /open search/i })).toHaveAccessibleName(
      'Open search (filtering by “slack”)',
    )
  })
})

describe('Header search shortcut', () => {
  it('opens and focuses the search field on /', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.keyboard('/')

    expect(searchField()).toHaveFocus()
    expect(searchField()).not.toHaveClass('hidden')
    expect(searchField()).toHaveValue('')
  })

  it('selects the current query so typing replaces it', async () => {
    const user = userEvent.setup()
    renderHeader('/?q=slack')
    await user.keyboard('/')
    await user.keyboard('twitter')
    expect(searchField()).toHaveValue('twitter')
  })

  it('types a slash when the field already has focus', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.type(searchField(), 'a/b')
    expect(searchField()).toHaveValue('a/b')
  })

  it('stands down while a modal dialog is open', async () => {
    const user = userEvent.setup()
    renderHeader()
    const modal = document.createElement('div')
    modal.setAttribute('aria-modal', 'true')
    document.body.append(modal)
    try {
      await user.keyboard('/')
      expect(searchField()).not.toHaveFocus()
    } finally {
      modal.remove()
    }
  })

  it('ignores / pressed with a modifier', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.keyboard('{Control>}/{/Control}')
    expect(searchField()).not.toHaveFocus()
  })
})

describe('Header navigation and avatar', () => {
  const settingsLink = () => screen.getByRole('link', { name: 'Settings' })
  const avatarIn = (element: HTMLElement) => element.querySelector('img')

  it('opens the navigation drawer from the avatar button', async () => {
    const user = userEvent.setup()
    const onOpenSidebar = vi.fn()
    renderHeader('/', onOpenSidebar)
    const trigger = screen.getByRole('button', { name: 'Open navigation' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveAttribute('aria-controls', 'app-sidebar')

    await user.click(trigger)
    expect(onOpenSidebar).toHaveBeenCalledOnce()
  })

  it('marks the settings avatar link as the current page on /settings', () => {
    renderHeader('/settings')
    expect(settingsLink()).toHaveAttribute('aria-current', 'page')
  })

  it('does not mark the settings avatar link elsewhere', () => {
    renderHeader('/')
    expect(settingsLink()).not.toHaveAttribute('aria-current')
  })

  it('shows the placeholder until the profile avatar loads, then the avatar', async () => {
    tasksRequestMock().mockResolvedValue({
      profile: { ...makeFixtureProfile(), avatar: 'https://example.com/me.png' },
    })
    renderHeader()
    expect(avatarIn(settingsLink())).toHaveAttribute('src', avatarUrl)
    await waitFor(() => {
      expect(avatarIn(settingsLink())).toHaveAttribute('src', 'https://example.com/me.png')
    })
  })

  it('falls back to the placeholder when the avatar fails to load', async () => {
    tasksRequestMock().mockResolvedValue({
      profile: { ...makeFixtureProfile(), avatar: 'https://example.com/broken.png' },
    })
    renderHeader()
    await waitFor(() => {
      expect(avatarIn(settingsLink())).toHaveAttribute('src', 'https://example.com/broken.png')
    })
    const avatar = avatarIn(settingsLink())
    if (avatar === null) throw new Error('avatar image missing')
    fireEvent.error(avatar)
    expect(avatar).toHaveAttribute('src', avatarUrl)
  })
})
