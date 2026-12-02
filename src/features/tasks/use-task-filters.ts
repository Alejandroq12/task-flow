import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import {
  filterInputFromParams,
  hasActiveFilters,
  parseSortParam,
} from '@/features/tasks/filter-params'
import type { TaskSort } from '@/features/tasks/sort-tasks'
import type { FilterTaskInput } from '@/graphql/generated/graphql'

export interface TaskFilters {
  /** API filter input derived from the URL; stable while the URL is unchanged. */
  input: FilterTaskInput
  /** Whether any URL filter actually narrows the results. */
  filtered: boolean
  /** Order to show tasks in (see `sortTasks`), or null for board order. */
  sort: TaskSort | null
}

/** Reads the task filters and sort order encoded in the current URL search params. */
export function useTaskFilters(): TaskFilters {
  const [searchParams] = useSearchParams()
  return useMemo(
    () => ({
      input: filterInputFromParams(searchParams),
      filtered: hasActiveFilters(searchParams),
      sort: parseSortParam(searchParams),
    }),
    [searchParams],
  )
}
