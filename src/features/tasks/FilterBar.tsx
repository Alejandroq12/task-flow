import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usersQueryOptions } from '@/features/tasks/queries'
import { MenuPanel } from '@/features/tasks/MenuPanel'
import { FilterChip, FilterOption } from '@/features/tasks/filter-chip'
import { FilterChoiceOptions } from '@/features/tasks/filter-choice-options'
import { FilterOwnerOptions } from '@/features/tasks/filter-owner-options'
import { dueChipLabel, ownerChipLabel, tagsChipLabel } from '@/features/tasks/filter-labels'
import { FilterDuePicker } from '@/features/tasks/filter-due-picker'
import { useClearTaskFilters } from '@/features/tasks/use-clear-task-filters'
import {
  POINT_ESTIMATES,
  pointsLabel,
  STATUS_COLUMNS,
  statusTitle,
  TAG_META,
  TASK_TAGS,
} from '@/features/tasks/task-display'
import {
  countActiveFilters,
  type FilterParamKey,
  parseDueParam,
  parseEstimateParam,
  parseOwnerParam,
  parseSortParam,
  parseStatusParam,
  parseTagsParam,
} from '@/features/tasks/filter-params'
import { TASK_SORT_LABELS, TASK_SORTS } from '@/features/tasks/sort-tasks'
import type { TaskTag } from '@/graphql/generated/graphql'

/**
 * Every filter except the header's free-text search has a chip with a panel,
 * and so does the sort order.
 */
type MenuName = Exclude<FilterParamKey, 'q'> | 'sort'

/** Each chip's visible name, also used to word what its × button did. */
const MENU_NAMES: Record<MenuName, string> = {
  status: 'Status',
  estimate: 'Estimate',
  tags: 'Tags',
  due: 'Due date',
  owner: 'Owner',
  sort: 'Sort',
}

/**
 * A spoken confirmation for a button that vanishes as it acts ("Clear
 * filters", a chip's ×), so focus alone would not tell what happened.
 */
interface Announcement {
  text: string
  /** The filter count it describes; once the count differs it is stale. */
  filters: number
}

/** Status filter choices, in board column order. */
const STATUSES = STATUS_COLUMNS.map((column) => column.status)

/** Sets a filter or sort param, removing it entirely when the value is empty. */
const writeParam = (params: URLSearchParams, key: MenuName, value: string | null) => {
  if (value === null || value === '') params.delete(key)
  else params.set(key, value)
}

export function FilterBar() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [openMenu, setOpenMenu] = useState<MenuName | null>(null)
  const [announcement, setAnnouncement] = useState<Announcement | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const clearFilters = useClearTaskFilters()
  const queryClient = useQueryClient()

  const status = parseStatusParam(searchParams)
  const estimate = parseEstimateParam(searchParams)
  const selectedTags = parseTagsParam(searchParams)
  const due = parseDueParam(searchParams)
  const owner = parseOwnerParam(searchParams)
  const sort = parseSortParam(searchParams)
  const activeFilters = countActiveFilters(searchParams)
  // Users are only needed to name the selected owner or to fill the owner
  // panel, so most page loads skip the request entirely.
  const users = useQuery({
    ...usersQueryOptions,
    enabled: owner !== null || openMenu === 'owner',
  })
  const ownerLabel = ownerChipLabel(owner, users.data?.users, users.isError)

  // Filters replace the current history entry so Back leaves the page instead
  // of stepping through every chip click.
  const updateParams = (mutate: (params: URLSearchParams) => void) => {
    // Any later change makes the last confirmation stale.
    setAnnouncement(null)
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
    // Focus stays on the chip, whose new label is not re-read on its own.
    setAnnouncement(
      key === 'sort'
        ? { text: 'Sort order reset', filters: activeFilters }
        : { text: `${MENU_NAMES[key]} filter removed`, filters: activeFilters - 1 },
    )
  }

  /** The open/close and remove wiring every chip shares, keyed by its param. */
  const menuProps = (menu: MenuName) => ({
    name: MENU_NAMES[menu],
    expanded: openMenu === menu,
    onToggle: () => {
      setOpenMenu((current) => (current === menu ? null : menu))
    },
    onDismiss: () => {
      setOpenMenu(null)
    },
    onClear: () => {
      clearFilter(menu)
    },
  })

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
    clearFilters()
    setOpenMenu(null)
    setAnnouncement({ text: 'Filters cleared', filters: 0 })
    // The button removes itself once nothing is filtered; keep keyboard focus
    // in the filter bar instead of letting it fall back to the page.
    rootRef.current?.querySelector<HTMLElement>('button[aria-expanded]')?.focus()
  }

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label="Filter and sort tasks"
      className="flex flex-wrap items-center gap-2"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || openMenu === null) return
        // Mark it handled: this Escape closed a panel, so page-level listeners
        // (a dialog this bar sits in, say) must not act on it too.
        event.preventDefault()
        closeMenu()
      }}
    >
      {openMenu !== null && (
        <button
          type="button"
          aria-label="Close menu"
          tabIndex={-1}
          // Taking focus on mouse-down would blur the open chip, which dismisses
          // the panel and unmounts this button before its click lands, dropping
          // focus to the page. Leave focus where it is and let the click close.
          onMouseDown={(event) => {
            event.preventDefault()
          }}
          onClick={closeMenu}
          // Below lg the due-date picker is a centred modal: dim the page behind it
          // like the app's other dialogs and lift the backdrop over the board and
          // the floating Add task button (z-20), which could otherwise cover the
          // picker's OK button on a short screen. z-25 stays under the picker's
          // z-30 (see FilterDuePicker).
          className={`fixed inset-0 cursor-default ${
            openMenu === 'due' ? 'z-25 bg-neutral-5/75 lg:z-0 lg:bg-transparent' : 'z-0'
          }`}
        />
      )}
      <FilterChip
        label={status !== null ? statusTitle(status) : 'Status'}
        active={status !== null}
        {...menuProps('status')}
      >
        <MenuPanel title="Status" className="w-max min-w-40">
          <FilterChoiceOptions
            options={STATUSES}
            selected={status}
            labelOf={statusTitle}
            onSelect={(value) => {
              setParam('status', value)
            }}
          />
        </MenuPanel>
      </FilterChip>
      <FilterChip
        label={estimate !== null ? pointsLabel(estimate) : 'Estimate'}
        active={estimate !== null}
        {...menuProps('estimate')}
      >
        <MenuPanel title="Estimate" className="w-max min-w-31">
          <FilterChoiceOptions
            options={POINT_ESTIMATES}
            selected={estimate}
            labelOf={pointsLabel}
            onSelect={(value) => {
              setParam('estimate', value)
            }}
          />
        </MenuPanel>
      </FilterChip>
      <FilterChip
        label={tagsChipLabel(selectedTags)}
        active={selectedTags.length > 0}
        {...menuProps('tags')}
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
        label={due !== null ? dueChipLabel(due) : 'Due date'}
        active={due !== null}
        popup="dialog"
        {...menuProps('due')}
      >
        <FilterDuePicker
          value={due}
          onChange={(day) => {
            setParam('due', day)
          }}
          onCancel={closeMenu}
        />
      </FilterChip>
      <FilterChip
        label={ownerLabel}
        active={owner !== null}
        {...menuProps('owner')}
        // Start loading on hover or focus so the panel usually opens filled
        // rather than on "Loading users…"; a fresh cached list is not refetched.
        onIntent={() => {
          void queryClient.prefetchQuery(usersQueryOptions)
        }}
      >
        <MenuPanel title="Owner" className="max-h-80 w-60 overflow-y-auto">
          <FilterOwnerOptions
            users={users}
            selected={owner}
            onSelect={(id) => {
              setParam('owner', id)
            }}
          />
        </MenuPanel>
      </FilterChip>
      <FilterChip
        label={sort !== null ? TASK_SORT_LABELS[sort] : 'Sort'}
        active={sort !== null}
        {...menuProps('sort')}
        clearLabel="Reset sort order"
      >
        <MenuPanel title="Sort by" className="w-max min-w-40">
          <FilterChoiceOptions
            options={TASK_SORTS}
            selected={sort}
            labelOf={(option) => TASK_SORT_LABELS[option]}
            onSelect={(value) => {
              setParam('sort', value)
            }}
          />
        </MenuPanel>
      </FilterChip>
      {activeFilters > 0 && (
        <button
          type="button"
          onClick={clearAll}
          className="rounded px-4 py-1 text-body-m text-primary-3 hover:underline"
        >
          {/* The count includes the header search, which has no chip here. */}
          Clear filters ({activeFilters})
        </button>
      )}
      {/* Emptied once the filters change again, including from the header
          search, which bypasses updateParams, so a repeat is announced anew. */}
      <p aria-live="polite" className="sr-only">
        {announcement?.filters === activeFilters ? announcement.text : ''}
      </p>
    </div>
  )
}
