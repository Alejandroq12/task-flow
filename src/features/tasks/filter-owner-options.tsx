import type { UseQueryResult } from '@tanstack/react-query'
import avatarUrl from '@/assets/avatar.png'
import { avatarSrc } from '@/lib/avatar'
import { FilterOption } from '@/features/tasks/filter-chip'
import type { UsersQuery } from '@/graphql/generated/graphql'

interface FilterOwnerOptionsProps {
  /** The users query; its loading, error and empty states are shown in place. */
  users: UseQueryResult<UsersQuery>
  /** Id of the user currently filtered by, or null. */
  selected: string | null
  /** Picks a user, or null when the selected one is picked again. */
  onSelect: (id: string | null) => void
}

/** Contents of the owner filter panel: one option per user, with their avatar. */
export function FilterOwnerOptions({ users, selected, onSelect }: FilterOwnerOptionsProps) {
  return (
    <>
      {users.isPending && (
        <p role="status" className="px-4 py-2 text-body-m text-neutral-2">Loading users…</p>
      )}
      {users.isError && (
        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <p role="alert" className="text-body-m text-primary-4">Could not load users.</p>
          <button
            type="button"
            onClick={() => {
              void users.refetch()
            }}
            className="rounded text-body-m font-semibold text-neutral-1 underline"
          >
            Retry
          </button>
        </div>
      )}
      {users.data?.users.length === 0 && (
        <p className="px-4 py-2 text-body-m text-neutral-2">No users found.</p>
      )}
      {(users.data?.users ?? []).map((user) => (
        <FilterOption
          key={user.id}
          selected={user.id === selected}
          onSelect={() => {
            onSelect(user.id === selected ? null : user.id)
          }}
          className="h-14"
        >
          <img className="size-8 rounded-full" src={avatarSrc(user.avatar) ?? avatarUrl} alt="" />
          {user.fullName}
        </FilterOption>
      ))}
    </>
  )
}
