import { useSearchParams } from 'react-router'
import { FILTER_PARAM_KEYS } from '@/features/tasks/filter-params'

/**
 * Returns a function that removes every task filter from the URL, keeping the
 * sort order and any other params. Like the filter bar, it replaces the
 * history entry so Back leaves the page instead of restoring the filters.
 */
export function useClearTaskFilters(): () => void {
  const [, setSearchParams] = useSearchParams()
  return () => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const key of FILTER_PARAM_KEYS) next.delete(key)
        return next
      },
      { replace: true },
    )
  }
}
