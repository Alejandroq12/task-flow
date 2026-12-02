import { useEffect, useMemo, useRef, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { loadErrorHint, tasksQueryOptions } from '@/features/tasks/queries'
import { TaskBoard } from '@/features/tasks/TaskBoard'
import { TaskList } from '@/features/tasks/TaskList'
import { QueryErrorAlert } from '@/components/ui/QueryErrorAlert'
import { groupTasksByStatus, STATUS_COLUMNS } from '@/features/tasks/task-display'
import { sortTasks, type TaskSort } from '@/features/tasks/sort-tasks'
import type { BoardLayout } from '@/components/layout/view-layout'
import type { FilterTaskInput } from '@/graphql/generated/graphql'

interface TasksSkeletonProps {
  layout: BoardLayout
  /** The load is paused until the connection returns (see `fetchStatus`). */
  paused?: boolean
}

/** Placeholder board or list shown while tasks (or what they depend on) load. */
export function TasksSkeleton({ layout, paused = false }: TasksSkeletonProps) {
  return (
    <>
      <p role="status" className="sr-only">
        {paused ? 'Waiting for a connection to load tasks…' : 'Loading tasks…'}
      </p>
      {layout === 'grid' ? (
        <div aria-hidden="true" className="flex min-h-0 flex-1 gap-4 overflow-x-auto lg:gap-8">
          {STATUS_COLUMNS.map(({ status }) => (
            <div key={status} className="flex w-85 shrink-0 flex-col gap-4 lg:w-87">
              <div className="h-8 w-40 animate-pulse rounded bg-neutral-4" />
              <div className="h-44 animate-pulse rounded-lg bg-neutral-4" />
              <div className="h-44 animate-pulse rounded-lg bg-neutral-4" />
            </div>
          ))}
        </div>
      ) : (
        <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
          {Array.from({ length: 3 }, (_, section) => (
            <div key={section} className="flex flex-col gap-px">
              <div className="h-14 animate-pulse rounded-t bg-neutral-4" />
              <div className="h-14 animate-pulse bg-neutral-4" />
              <div className="h-14 animate-pulse bg-neutral-4" />
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** What the empty state says when no filter narrows the results. */
export interface TasksEmptyMessage {
  title: string
  hint: string
}

const BOARD_EMPTY_MESSAGE: TasksEmptyMessage = {
  title: 'No tasks found',
  hint: 'Create a task with the + button to get started.',
}

const FILTERED_EMPTY_MESSAGE: TasksEmptyMessage = {
  title: 'No tasks match your filters',
  hint: 'Try removing or changing some filters to see more results.',
}

const NO_FILTERS: FilterTaskInput = {}

interface TasksViewProps {
  input?: FilterTaskInput
  layout?: BoardLayout
  filtered?: boolean
  /** Empty-state wording for this view when nothing is filtered. */
  emptyMessage?: TasksEmptyMessage
  /** Removes the filters; offered as a button when they match nothing. */
  onClearFilters?: () => void
  /** Order of the tasks inside each status column; null keeps board order. */
  sort?: TaskSort | null
}

export function TasksView({
  input = NO_FILTERS,
  layout = 'grid',
  filtered = false,
  emptyMessage = BOARD_EMPTY_MESSAGE,
  onClearFilters,
  sort = null,
}: TasksViewProps) {
  const resultsRef = useRef<HTMLDivElement>(null)
  // Built once per filter input: a new `select` function on every render
  // makes the query re-run the owner filter and deep-compare its result each
  // time, even when only the fetch status changed.
  const options = useMemo(() => tasksQueryOptions(input), [input])
  // Counts filter changes so the match count below is re-announced even when
  // a new filter (answered from the cache) matches as many tasks as the last:
  // a live region whose text is unchanged says nothing.
  const [countedInput, setCountedInput] = useState(input)
  const [filterChanges, setFilterChanges] = useState(0)
  if (input !== countedInput) {
    setCountedInput(input)
    setFilterChanges((count) => count + 1)
  }
  const {
    data: tasks,
    error,
    isPending,
    isError,
    isPlaceholderData,
    fetchStatus,
    errorUpdateCount,
    refetch,
  } = useQuery({
    ...options,
    // Keep showing the current board while a new search/filter loads instead
    // of flashing the skeleton on every change.
    placeholderData: keepPreviousData,
  })

  // Structural sharing keeps `tasks` referentially stable across refetches
  // that change nothing, so the columns are regrouped and re-sorted only when
  // the tasks or the sort really change, not on every fetch-status re-render.
  // Sorting is stable, so ties keep their board position order.
  const columns = useMemo(
    () =>
      tasks === undefined
        ? []
        : groupTasksByStatus(tasks).map((column) => ({
            ...column,
            tasks: sortTasks(column.tasks, sort),
          })),
    [tasks, sort],
  )

  // When the last task goes (deleted from its own dialog, or gone in a
  // refetch), the board unmounts with whatever had focus inside it, dialog
  // included. Keep keyboard focus on the results instead of <body>. Only on
  // that change: a board that loads empty must not grab focus.
  const isEmpty = tasks?.length === 0
  const hasTasks = tasks !== undefined && tasks.length > 0
  // Whether the board showed tasks at the last check; a first load that
  // comes back empty goes from no data to empty, not from tasks to empty.
  const hadTasksRef = useRef(hasTasks)
  useEffect(() => {
    const lostLastTask = isEmpty && hadTasksRef.current
    hadTasksRef.current = hasTasks
    if (!lostLastTask) return
    const active = document.activeElement
    if (active === null || active === document.body) resultsRef.current?.focus()
  }, [isEmpty, hasTasks])

  // A retry of a failed first load puts the query back in pending and clears
  // its error, so remember the last error to keep the alert (and its focused
  // button) up while the retry runs instead of flashing the skeleton.
  const [lastError, setLastError] = useState(error)
  if (error !== null && error !== lastError) setLastError(error)
  const retryingFirstLoad = isPending && errorUpdateCount > 0 && lastError !== null

  if (isPending && !retryingFirstLoad) {
    return <TasksSkeleton layout={layout} paused={fetchStatus === 'paused'} />
  }

  const retry = () => {
    void refetch()
  }
  // A retry made offline pauses rather than fetching; it still counts as in
  // flight, so the button does not look like the click was ignored.
  const retrying = fetchStatus !== 'idle'

  // Not pending and no data means the first load failed. A failed background
  // refetch keeps its last data, which stays on screen below a smaller alert.
  if (tasks === undefined) {
    return (
      <QueryErrorAlert
        message={`Something went wrong while loading tasks. ${loadErrorHint(error ?? lastError)}`}
        onRetry={retry}
        retrying={retrying}
      />
    )
  }

  const empty = filtered ? FILTERED_EMPTY_MESSAGE : emptyMessage

  return (
    // While a new filter loads, the previous results stay visible but dimmed
    // and marked busy so it is clear they are about to change.
    <div
      ref={resultsRef}
      // Focus target once "Clear filters" removes itself (see below) or the
      // last task leaves the board (see above).
      tabIndex={-1}
      aria-busy={isPlaceholderData}
      className={`flex min-h-0 flex-1 flex-col gap-4 transition-opacity focus:outline-none ${isPlaceholderData ? 'opacity-60' : ''}`}
    >
      {/* Filtering redraws the board silently; tell screen reader users how
          many tasks are left. An empty result has its own status below, and
          nothing is said while the old results are still standing in. */}
      <p aria-live="polite" aria-atomic="true" className="sr-only">
        {filtered && !isPlaceholderData && tasks.length > 0
          ? // The trailing no-break space on every other filter change makes
            // an otherwise identical text count as new.
            `${String(tasks.length)} ${tasks.length === 1 ? 'task matches' : 'tasks match'} your filters.${filterChanges % 2 === 1 ? '\u00A0' : ''}`
          : ''}
      </p>
      {isError && (
        <QueryErrorAlert
          message={`The tasks could not be refreshed. Showing the last loaded results. ${loadErrorHint(error)}`}
          onRetry={retry}
          retrying={retrying}
        />
      )}
      {tasks.length === 0 ? (
        <div role="status" className="flex flex-col items-start gap-2 p-4">
          <p className="text-body-l font-semibold text-neutral-1">{empty.title}</p>
          <p className="text-body-m text-neutral-2">{empty.hint}</p>
          {filtered && onClearFilters !== undefined && (
            <button
              type="button"
              onClick={() => {
                onClearFilters()
                // The button unmounts with the empty state; keep keyboard focus
                // on the results it revealed instead of dropping it to <body>.
                resultsRef.current?.focus()
              }}
              className="mt-2 rounded bg-primary-4 px-4 py-1 text-body-m font-semibold text-neutral-1"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : layout === 'grid' ? (
        <TaskBoard columns={columns} />
      ) : (
        <TaskList columns={columns} />
      )}
    </div>
  )
}
