import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { filterInputFromParams, hasActiveFilters } from '@/features/tasks/filter-params'
import type { FilterTaskInput } from '@/graphql/generated/graphql'

export interface TaskFilters {
  /** API filter input derived from the URL; stable while the URL is unchanged. */
  input: FilterTaskInput
  /** Whether any URL filter actually narrows the results. */
  filtered: boolean
}

/** Reads the task filters encoded in the current URL search params. */
export function useTaskFilters(): TaskFilters {
  const [searchParams] = useSearchParams()
  return useMemo(
    () => ({
      input: filterInputFromParams(searchParams),
      filtered: hasActiveFilters(searchParams),
    }),
    [searchParams],
  )
}
