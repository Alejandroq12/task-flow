import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Settings } from '@/features/settings/Settings'
import { makeFixtureProfile, tasksRequestMock } from '@/test/fixtures'
import type { ProfileQuery } from '@/graphql/generated/graphql'

vi.mock('@/lib/graphql-client', () => ({
  graphqlClient: { request: vi.fn() },
}))

// Midday UTC lands on the same calendar day in every test-runner timezone.
const CREATED_AT = '2026-01-15T12:00:00.000Z'
const UPDATED_AT = '2026-03-20T12:00:00.000Z'

function mockProfile(overrides: Partial<ProfileQuery['profile']> = {}) {
  const profile = { ...makeFixtureProfile(), createdAt: CREATED_AT, updatedAt: UPDATED_AT }
  tasksRequestMock().mockResolvedValue({ profile: { ...profile, ...overrides } })
}

function renderSettings() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = render(
    <QueryClientProvider client={queryClient}>
      <Settings />
    </QueryClientProvider>,
  )
  return { ...view, queryClient }
}

beforeEach(() => {
  tasksRequestMock().mockReset()
})

describe('Settings', () => {
  it('announces loading while the profile is fetched', () => {
    tasksRequestMock().mockImplementation(() => new Promise(() => undefined))
    renderSettings()
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/loading your profile/i)
  })

  it('names the page in the tab title', () => {
    tasksRequestMock().mockImplementation(() => new Promise(() => undefined))
    renderSettings()
    expect(document.title).toMatch(/^Settings/)
  })

  it('renders every profile field', async () => {
    mockProfile()
    renderSettings()
    const card = within(await screen.findByRole('region', { name: 'Profile' }))
    expect(card.getByRole('heading', { level: 2, name: 'Julio Quezada' })).toBeInTheDocument()
    expect(card.getAllByText('julio@example.com').length).toBeGreaterThan(0)
    expect(card.getByText('Candidate')).toBeInTheDocument()
    expect(card.getByText('Not provided by the API')).toBeInTheDocument()
    expect(card.getByText('January 15, 2026')).toHaveAttribute('datetime', CREATED_AT)
    expect(card.getByText('March 20, 2026')).toHaveAttribute('datetime', UPDATED_AT)
  })

  it('names the card after the email when the full name is blank', async () => {
    mockProfile({ fullName: '   ' })
    renderSettings()
    const card = within(await screen.findByRole('region', { name: 'Profile' }))
    expect(card.getByRole('heading', { level: 2, name: 'julio@example.com' })).toBeInTheDocument()
    expect(card.getByText('Not set')).toBeInTheDocument()
  })

  it('labels an admin account', async () => {
    mockProfile({ type: 'ADMIN' })
    renderSettings()
    const card = within(await screen.findByRole('region', { name: 'Profile' }))
    expect(card.getByText('Admin')).toBeInTheDocument()
  })

  it('shows the raw value of a user type it does not know yet', async () => {
    // Cast through string: the generated union does not include it (yet).
    mockProfile({ type: 'REVIEWER' as string as ProfileQuery['profile']['type'] })
    renderSettings()
    const card = within(await screen.findByRole('region', { name: 'Profile' }))
    expect(card.getByText('REVIEWER')).toBeInTheDocument()
  })

  it('loads a legacy DiceBear avatar from the current API', async () => {
    mockProfile({ avatar: 'https://avatars.dicebear.com/api/initials/jq.svg' })
    const { container } = renderSettings()
    await screen.findByRole('region', { name: 'Profile' })
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      'https://api.dicebear.com/9.x/initials/svg?seed=jq',
    )
  })

  it('shows the bundled placeholder when the profile has no avatar', async () => {
    mockProfile({ avatar: null })
    const { container } = renderSettings()
    await screen.findByRole('region', { name: 'Profile' })
    expect(container.querySelector('img')?.getAttribute('src')).toMatch(/avatar\.png$/)
  })

  it('shows "Unknown" for a malformed timestamp', async () => {
    mockProfile({ updatedAt: 'not-a-date' })
    renderSettings()
    expect(await screen.findByText('Unknown')).toBeInTheDocument()
    expect(screen.queryByText(/invalid date/i)).not.toBeInTheDocument()
  })

  it('falls back to the placeholder when the avatar fails to load', async () => {
    mockProfile({ avatar: 'https://example.com/broken.png' })
    const { container } = renderSettings()
    await screen.findByRole('region', { name: 'Profile' })
    const avatar = container.querySelector('img')
    if (!avatar) throw new Error('expected the profile avatar to render')
    expect(avatar).toHaveAttribute('src', 'https://example.com/broken.png')
    fireEvent.error(avatar)
    expect(avatar.getAttribute('src')).toMatch(/avatar\.png$/)
  })

  it('keeps the theme picker available while the profile cannot load', async () => {
    tasksRequestMock().mockRejectedValue(new Error('network down'))
    renderSettings()
    await screen.findByRole('alert')
    expect(screen.getByRole('group', { name: 'Theme' })).toBeInTheDocument()
  })

  it('keeps the profile on screen when a background refresh fails', async () => {
    mockProfile()
    const { queryClient } = renderSettings()
    await screen.findByRole('region', { name: 'Profile' })

    tasksRequestMock().mockRejectedValue(new Error('network down'))
    await act(() => queryClient.refetchQueries({ queryKey: ['profile'] }))

    expect(screen.getByRole('region', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reports a failed load and recovers on retry', async () => {
    const user = userEvent.setup()
    mockProfile()
    tasksRequestMock().mockRejectedValueOnce(new Error('network down'))
    renderSettings()
    expect(await screen.findByRole('alert')).toHaveTextContent(/loading your profile/i)
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('region', { name: 'Profile' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
