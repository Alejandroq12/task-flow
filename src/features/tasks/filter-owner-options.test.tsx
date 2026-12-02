import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useQuery } from '@tanstack/react-query'
import { FilterOwnerOptions } from '@/features/tasks/filter-owner-options'
import { createQueryWrapper } from '@/test/query'
import type { UsersQuery } from '@/graphql/generated/graphql'

const USERS: UsersQuery['users'] = [
  { id: 'user-1', fullName: 'Jane Doe', avatar: null },
  { id: 'user-2', fullName: 'Sam Lee', avatar: 'https://example.com/sam.png' },
]

/** Runs a real users query so the component sees genuine query states. */
function Harness({
  queryFn,
  selected,
  onSelect,
}: {
  queryFn: () => Promise<UsersQuery>
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  const users = useQuery({ queryKey: ['users'], queryFn })
  return <FilterOwnerOptions users={users} selected={selected} onSelect={onSelect} />
}

function renderOptions({
  queryFn = () => Promise.resolve({ users: USERS }),
  selected = null,
}: {
  queryFn?: () => Promise<UsersQuery>
  selected?: string | null
} = {}) {
  const onSelect = vi.fn<(id: string | null) => void>()
  const { wrapper: Wrapper } = createQueryWrapper()
  render(
    <Wrapper>
      <Harness queryFn={queryFn} selected={selected} onSelect={onSelect} />
    </Wrapper>,
  )
  return { onSelect, user: userEvent.setup() }
}

describe('FilterOwnerOptions', () => {
  it('announces loading until the users arrive', async () => {
    renderOptions()
    expect(screen.getByRole('status')).toHaveTextContent('Loading users…')
    expect(await screen.findByRole('button', { name: 'Jane Doe' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows each user with their avatar, or the placeholder without one', async () => {
    renderOptions()
    const sam = await screen.findByRole('button', { name: 'Sam Lee' })
    expect(sam.querySelector('img')).toHaveAttribute('src', 'https://example.com/sam.png')
    const jane = screen.getByRole('button', { name: 'Jane Doe' })
    expect(jane.querySelector('img')?.getAttribute('src')).not.toBe('')
  })

  it('falls back to the placeholder when an avatar fails to load', async () => {
    renderOptions()
    const avatar = (await screen.findByRole('button', { name: 'Sam Lee' })).querySelector('img')
    if (avatar === null) throw new Error('expected an avatar')
    fireEvent.error(avatar)
    expect(avatar.getAttribute('src')).not.toBe('https://example.com/sam.png')
    expect(avatar.getAttribute('src')).toBe(
      screen.getByRole('button', { name: 'Jane Doe' }).querySelector('img')?.getAttribute('src'),
    )
  })

  it('marks the selected user as pressed', async () => {
    renderOptions({ selected: 'user-2' })
    expect(await screen.findByRole('button', { name: 'Sam Lee' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Jane Doe' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('picks a user, and clears the choice when the selected one is picked again', async () => {
    const { onSelect, user } = renderOptions({ selected: 'user-2' })
    await user.click(await screen.findByRole('button', { name: 'Jane Doe' }))
    await user.click(screen.getByRole('button', { name: 'Sam Lee' }))
    expect(onSelect.mock.calls).toEqual([['user-1'], [null]])
  })

  it('says so when there are no users', async () => {
    renderOptions({ queryFn: () => Promise.resolve({ users: [] }) })
    expect(await screen.findByText('No users found.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('reports a failed load and retries on request', async () => {
    const queryFn = vi
      .fn<() => Promise<UsersQuery>>()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue({ users: USERS })
    const { user } = renderOptions({ queryFn })
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load users.')

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('button', { name: 'Jane Doe' })).toBeInTheDocument()
    expect(queryFn).toHaveBeenCalledTimes(2)
  })

  it('shows the retry as under way until the users arrive', async () => {
    let resolve: (data: UsersQuery) => void = () => undefined
    const queryFn = vi
      .fn<() => Promise<UsersQuery>>()
      .mockRejectedValueOnce(new Error('network down'))
      .mockImplementationOnce(
        () =>
          new Promise<UsersQuery>((settle) => {
            resolve = settle
          }),
      )
    const { user } = renderOptions({ queryFn })
    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    const retrying = await screen.findByRole('button', { name: 'Retrying…' })
    expect(retrying).toHaveAttribute('aria-disabled', 'true')
    expect(retrying).toHaveFocus()
    await user.click(retrying)
    expect(queryFn).toHaveBeenCalledTimes(2)

    act(() => {
      resolve({ users: USERS })
    })
    expect(await screen.findByRole('button', { name: 'Jane Doe' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
