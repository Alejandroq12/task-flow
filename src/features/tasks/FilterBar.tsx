import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import avatarUrl from '@/assets/avatar.png'
import { avatarSrc } from '@/lib/avatar'
import { usersQueryOptions } from '@/features/tasks/queries'
import { MenuPanel } from '@/features/tasks/MenuPanel'
import { FilterChip, FilterOption } from '@/features/tasks/filter-chip'
import { DatePicker, DatePickerDialog } from '@/features/tasks/DatePicker'
import {
  POINT_ESTIMATES,
  pointsLabel,
  STATUS_COLUMNS,
  statusTitle,
  TAG_META,
  TASK_TAGS,
} from '@/features/tasks/task-display'
import {
  FILTER_PARAM_KEYS,
  type FilterParamKey,
  parseDueParam,
  parseEstimateParam,
  parseOwnerParam,
  parseSortParam,
  parseStatusParam,
  parseTagsParam,
} from '@/features/tasks/filter-params'
import { TASK_SORT_LABELS, TASK_SORTS } from '@/features/tasks/sort-tasks'
import { useTaskFilters } from '@/features/tasks/use-task-filters'
import type { TaskTag } from '@/graphql/generated/graphql'

/**
 * Every filter except the header's free-text search has a chip with a panel,
 * and so does the sort order.
 */
type MenuName = Exclude<FilterParamKey, 'q'> | 'sort'

/** Chip label for a YYYY-MM-DD day, e.g. "Aug. 6 2026" (no stray dot after "May"). */
const formatDay = (day: string) => {
  const date = new Date(`${day}T12:00:00`)
  const short = date.toLocaleDateString('en-US', { month: 'short' })
  const long = date.toLocaleDateString('en-US', { month: 'long' })
  const month = short === long ? short : `${short}.`
  return `${month} ${String(date.getDate())} ${String(date.getFullYear())}`
}

/** Sets a filter or sort param, removing it entirely when the value is empty. */
const writeParam = (params: URLSearchParams, key: MenuName | 'q', value: string | null) => {
  if (value === null || value === '') params.delete(key)
  else params.set(key, value)
}

export function FilterBar() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [openMenu, setOpenMenu] = useState<MenuName | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const { filtered } = useTaskFilters()

  // Filters replace the current history entry so Back leaves the page instead
  // of stepping through every chip click.
  const updateParams = (mutate: (params: URLSearchParams) => void) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        mutate(next)
        return next
      },
      { replace: true },
    )
  }

  /**
   * Closes the open panel. Focus is usually inside the panel that is about to
   * unmount, so hand it back to its chip instead of letting it drop to <body>.
   */
  const closeMenu = () => {
    rootRef.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus()
    setOpenMenu(null)
  }

  const setParam = (key: MenuName, value: string | null) => {
    updateParams((params) => {
      writeParam(params, key, value)
    })
    closeMenu()
  }

  const clearFilter = (key: MenuName) => {
    updateParams((params) => {
      params.delete(key)
    })
    setOpenMenu(null)
  }

  const dismissMenu = () => {
    setOpenMenu(null)
  }

  const toggleMenu = (menu: MenuName) => {
    setOpenMenu((current) => (current === menu ? null : menu))
  }

  const status = parseStatusParam(searchParams)
  const estimate = parseEstimateParam(searchParams)
  const selectedTags = parseTagsParam(searchParams)
  const due = parseDueParam(searchParams)
  const owner = parseOwnerParam(searchParams)
  const sort = parseSortParam(searchParams)
  // Users are only needed to name the selected owner or to fill the owner
  // panel, so most page loads skip the request entirely.
  const users = useQuery({
    ...usersQueryOptions,
    enabled: owner !== null || openMenu === 'owner',
  })
  const ownerName = users.data?.users.find((user) => user.id === owner)?.fullName
  let ownerLabel = 'Owner'
  if (owner !== null) {
    if (ownerName !== undefined) ownerLabel = ownerName
    // An owner id from an old link may belong to a user who no longer exists.
    else if (users.isSuccess) ownerLabel = 'Unknown owner'
    // Until users arrive the chip would otherwise read "Owner: Owner".
    else if (users.isPending) ownerLabel = 'Loading…'
  }

  const toggleTag = (tag: TaskTag) => {
    // Read the tags from the params being written so the toggle is applied to
    // exactly what lands in the URL alongside any other param changes.
    updateParams((params) => {
      const selected = new Set(parseTagsParam(params))
      if (selected.has(tag)) selected.delete(tag)
      else selected.add(tag)
      // Canonical order keeps the chip label and the URL stable regardless of
      // the order the tags were clicked in.
      writeParam(params, 'tags', TASK_TAGS.filter((item) => selected.has(item)).join(','))
    })
  }

  const clearAll = () => {
    updateParams((params) => {
      for (const key of FILTER_PARAM_KEYS) params.delete(key)
    })
    setOpenMenu(null)
    // The button removes itself once nothing is filtered; keep keyboard focus
    // in the filter bar instead of letting it fall back to the page.
    rootRef.current?.querySelector<HTMLElement>('button[aria-expanded]')?.focus()
  }

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label="Task filters"
      className="flex flex-wrap items-center gap-2"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || openMenu === null) return
        closeMenu()
      }}
    >
      {openMenu !== null && (
        <button
          type="button"
          aria-label="Close menu"
          tabIndex={-1}
          onClick={closeMenu}
          // Below lg the due-date picker is a centred modal: dim the page behind it
          // like the app's other dialogs and lift the backdrop over the board's
          // positioned elements (z-5 stays under the picker's z-10).
          className={`fixed inset-0 cursor-default ${
            openMenu === 'due' ? 'z-5 bg-neutral-5/75 lg:z-0 lg:bg-transparent' : 'z-0'
          }`}
        />
      )}
      <FilterChip
        name="Status"
        label={status !== null ? statusTitle(status) : 'Status'}
        active={status !== null}
        expanded={openMenu === 'status'}
        onToggle={() => {
          toggleMenu('status')
        }}
        onDismiss={dismissMenu}
        onClear={() => {
          clearFilter('status')
        }}
      >
        <MenuPanel title="Status" className="w-max min-w-40">
          {STATUS_COLUMNS.map((column) => (
            <FilterOption
              key={column.status}
              selected={column.status === status}
              onSelect={() => {
                setParam('status', column.status === status ? null : column.status)
              }}
            >
              {column.title}
            </FilterOption>
          ))}
        </MenuPanel>
      </FilterChip>
      <FilterChip
        name="Estimate"
        label={estimate !== null ? pointsLabel(estimate) : 'Estimate'}
        active={estimate !== null}
        expanded={openMenu === 'estimate'}
        onToggle={() => {
          toggleMenu('estimate')
        }}
        onDismiss={dismissMenu}
        onClear={() => {
          clearFilter('estimate')
        }}
      >
        <MenuPanel title="Estimate" className="w-max min-w-31">
          {POINT_ESTIMATES.map((option) => (
            <FilterOption
              key={option}
              selected={option === estimate}
              onSelect={() => {
                setParam('estimate', option === estimate ? null : option)
              }}
            >
              {pointsLabel(option)}
            </FilterOption>
          ))}
        </MenuPanel>
      </FilterChip>
      <FilterChip
        name="Tags"
        label={
          selectedTags.length > 0
            ? selectedTags.map((tag) => TAG_META[tag].label).join(', ')
            : 'Tags'
        }
        active={selectedTags.length > 0}
        expanded={openMenu === 'tags'}
        onToggle={() => {
          toggleMenu('tags')
        }}
        onDismiss={dismissMenu}
        onClear={() => {
          clearFilter('tags')
        }}
      >
        <MenuPanel title="Tags" className="w-max min-w-40">
          {TASK_TAGS.map((tag) => (
            <FilterOption
              key={tag}
              selected={selectedTags.includes(tag)}
              onSelect={() => {
                toggleTag(tag)
              }}
            >
              {TAG_META[tag].label}
            </FilterOption>
          ))}
        </MenuPanel>
      </FilterChip>
      <FilterChip
        name="Due date"
        label={due !== null ? formatDay(due) : 'Due date'}
        active={due !== null}
        popup="dialog"
        expanded={openMenu === 'due'}
        onToggle={() => {
          toggleMenu('due')
        }}
        onDismiss={dismissMenu}
        onClear={() => {
          clearFilter('due')
        }}
      >
        <div className="absolute top-full left-0 z-10 mt-2 hidden lg:block">
          <DatePicker
            value={due ?? ''}
            onSelect={(iso) => {
              setParam('due', iso === due ? null : iso)
            }}
          />
        </div>
        <div className="fixed inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center px-4 lg:hidden">
          <DatePickerDialog
            value={due ?? ''}
            onCancel={closeMenu}
            onConfirm={(iso) => {
              setParam('due', iso)
            }}
          />
        </div>
      </FilterChip>
      <FilterChip
        name="Owner"
        label={ownerLabel}
        active={owner !== null}
        expanded={openMenu === 'owner'}
        onToggle={() => {
          toggleMenu('owner')
        }}
        onDismiss={dismissMenu}
        onClear={() => {
          clearFilter('owner')
        }}
      >
        <MenuPanel title="Owner" className="max-h-80 w-60 overflow-y-auto">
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
              selected={user.id === owner}
              onSelect={() => {
                setParam('owner', user.id === owner ? null : user.id)
              }}
              className="h-14"
            >
              <img
                className="size-8 rounded-full"
                src={avatarSrc(user.avatar) ?? avatarUrl}
                alt=""
              />
              {user.fullName}
            </FilterOption>
          ))}
        </MenuPanel>
      </FilterChip>
      <FilterChip
        name="Sort"
        label={sort !== null ? TASK_SORT_LABELS[sort] : 'Sort'}
        active={sort !== null}
        expanded={openMenu === 'sort'}
        onToggle={() => {
          toggleMenu('sort')
        }}
        onDismiss={dismissMenu}
        onClear={() => {
          clearFilter('sort')
        }}
        clearLabel="Reset sort order"
      >
        <MenuPanel title="Sort by" className="w-max min-w-40">
          {TASK_SORTS.map((option) => (
            <FilterOption
              key={option}
              selected={option === sort}
              onSelect={() => {
                setParam('sort', option === sort ? null : option)
              }}
            >
              {TASK_SORT_LABELS[option]}
            </FilterOption>
          ))}
        </MenuPanel>
      </FilterChip>
      {filtered && (
        <button
          type="button"
          onClick={clearAll}
          className="rounded px-4 py-1 text-body-m text-primary-3"
        >
          Clear filters
        </button>
      )}
    </div>
  )
}
