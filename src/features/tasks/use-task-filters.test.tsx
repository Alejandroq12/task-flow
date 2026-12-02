import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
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
    expect(result.current).toEqual({ input: {}, filtered: false })
  })

  it('parses the filters encoded in the URL', () => {
    const { result } = renderAt('/?status=DONE&tags=IOS,NOPE')
    expect(result.current).toEqual({
      input: { status: 'DONE', tags: ['IOS'] },
      filtered: true,
    })
  })

  it('keeps the same input object across re-renders', () => {
    const { result, rerender } = renderAt('/?estimate=TWO')
    const first = result.current.input
    rerender()
    expect(result.current.input).toBe(first)
  })
})
