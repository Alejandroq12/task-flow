import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { filterInputFromParams, parseSortParam } from '@/features/tasks/filter-params'
import type { TaskSort } from '@/features/tasks/sort-tasks'
import type { FilterTaskInput } from '@/graphql/generated/graphql'

export interface TaskFilters {
  /**
   * API filter input derived from the URL. It keeps its identity until the
   * filters themselves change, so a new sort order or an unrelated param does
   * not rebuild the task query options keyed on it.
   */
  input: FilterTaskInput
  /** Whether any URL filter actually narrows the results. */
  filtered: boolean
  /** Order to show tasks in (see `sortTasks`), or null for board order. */
  sort: TaskSort | null
}

/** Reads the task filters and sort order encoded in the current URL search params. */
export function useTaskFilters(): TaskFilters {
  const [searchParams] = useSearchParams()
  // The parsed input is small and built in a fixed key order, so its JSON is a
  // reliable value key: equal filters give equal strings, whatever else changed.
  const parsed = filterInputFromParams(searchParams)
  const inputKey = JSON.stringify(parsed)
  const input = useMemo(() => JSON.parse(inputKey) as FilterTaskInput, [inputKey])
  // Same rule as countActiveFilters, read off the input already parsed above.
  const filtered = Object.keys(parsed).length > 0
  const sort = parseSortParam(searchParams)
  return useMemo(() => ({ input, filtered, sort }), [input, filtered, sort])
}
