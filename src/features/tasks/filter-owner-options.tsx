import type { UseQueryResult } from '@tanstack/react-query'
import { AssigneeAvatar } from '@/features/tasks/AssigneeAvatar'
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
  // A refetch of a query that failed before returning any data puts it back to
  // pending, so keep showing the error and its retry until the retry settles.
  const failed = users.isError || (users.isPending && users.errorUpdateCount > 0)
  return (
    <>
      {users.isPending && !failed && (
        <p role="status" className="px-4 py-2 text-body-m text-neutral-2">
          Loading users…
        </p>
      )}
      {failed && (
        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <p role="alert" className="text-body-m text-primary-4">
            Could not load users.
          </p>
          {/* Say the retry is under way while it refetches. aria-disabled rather than disabled keeps
              focus on the button instead of dropping it out of the panel. */}
          <button
            type="button"
            aria-disabled={users.isFetching}
            onClick={() => {
              if (!users.isFetching) void users.refetch()
            }}
            className="rounded text-body-m font-semibold text-neutral-1 underline aria-disabled:cursor-wait aria-disabled:no-underline aria-disabled:opacity-60"
          >
            {users.isFetching ? 'Retrying…' : 'Retry'}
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
          {/* Shared with task cards: a broken avatar URL falls back to the placeholder. */}
          <AssigneeAvatar avatar={user.avatar} alt="" />
          {user.fullName}
        </FilterOption>
      ))}
    </>
  )
}
