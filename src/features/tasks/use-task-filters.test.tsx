import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { MemoryRouter, useSearchParams } from 'react-router'
import type { ReactNode } from 'react'
import { useTaskFilters } from '@/features/tasks/use-task-filters'

const renderAt = (url: string) =>
  renderHook(() => useTaskFilters(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
    ),
  })

describe('useTaskFilters', () => {
  it('reports no filters on a bare URL', () => {
    const { result } = renderAt('/')
    expect(result.current).toEqual({ input: {}, filtered: false, sort: null })
  })

  it('parses the filters encoded in the URL', () => {
    const { result } = renderAt('/?status=DONE&tags=IOS,NOPE')
    expect(result.current).toEqual({
      input: { status: 'DONE', tags: ['IOS'] },
      filtered: true,
      sort: null,
    })
  })

  it('reads the sort order without treating it as a filter', () => {
    const { result } = renderAt('/?sort=points')
    expect(result.current).toEqual({ input: {}, filtered: false, sort: 'points' })
  })

  it('ignores an unknown sort order', () => {
    const { result } = renderAt('/?sort=random&estimate=TWO')
    expect(result.current.sort).toBeNull()
    expect(result.current.filtered).toBe(true)
  })

  it('keeps the same input object across re-renders', () => {
    const { result, rerender } = renderAt('/?estimate=TWO')
    const first = result.current.input
    rerender()
    expect(result.current.input).toBe(first)
  })

  it('follows the URL when the filters or the sort change', () => {
    const { result } = renderHook(
      () => ({ filters: useTaskFilters(), setSearchParams: useSearchParams()[1] }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <MemoryRouter initialEntries={['/?estimate=TWO']}>{children}</MemoryRouter>
        ),
      },
    )
    const first = result.current.filters.input

    act(() => {
      result.current.setSearchParams('status=DONE&sort=due')
    })
    expect(result.current.filters).toEqual({
      input: { status: 'DONE' },
      filtered: true,
      sort: 'due',
    })
    expect(result.current.filters.input).not.toBe(first)

    act(() => {
      result.current.setSearchParams('')
    })
    expect(result.current.filters).toEqual({ input: {}, filtered: false, sort: null })
  })
})
