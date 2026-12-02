import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useSectionExpanded } from '@/features/tasks/section-collapse'
import { consumeScrollRequest, requestScrollToTask } from '@/features/tasks/scroll-request'
import { makeFixtureTasks } from '@/test/fixtures'
import type { Status } from '@/graphql/generated/graphql'

const STORAGE_KEY = 'task-flow:collapsed-sections'

const tasks = makeFixtureTasks()
const tasksIn = (status: Status) => tasks.filter((task) => task.status === status)

const section = (status: Status) => renderHook(() => useSectionExpanded(status, tasksIn(status)))

afterEach(() => {
  sessionStorage.clear()
  // Drop a scroll request a test left pending so it cannot open sections later.
  consumeScrollRequest('task-1')
})

describe('useSectionExpanded', () => {
  it('starts expanded and toggles both ways', () => {
    const { result } = section('BACKLOG')
    expect(result.current[0]).toBe(true)

    act(() => {
      result.current[1]()
    })
    expect(result.current[0]).toBe(false)

    act(() => {
      result.current[1]()
    })
    expect(result.current[0]).toBe(true)
  })

  it('shares the state of a status between its sections, leaving other statuses alone', () => {
    const board = section('BACKLOG')
    const list = section('BACKLOG')
    const todo = section('TODO')

    act(() => {
      board.result.current[1]()
    })
    expect(list.result.current[0]).toBe(false)
    expect(todo.result.current[0]).toBe(true)
  })

  it('remembers collapsed sections for the session', () => {
    const first = section('DONE')
    act(() => {
      first.result.current[1]()
    })
    first.unmount()

    expect(section('DONE').result.current[0]).toBe(false)
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null')).toEqual(['DONE'])
  })

  it('ignores stored entries that are not statuses, and unreadable values', () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(['DONE', 'ARCHIVED', 3]))
    expect(section('DONE').result.current[0]).toBe(false)
    expect(section('BACKLOG').result.current[0]).toBe(true)

    sessionStorage.setItem(STORAGE_KEY, '{not json')
    expect(section('DONE').result.current[0]).toBe(true)
  })
})

describe('useSectionExpanded with a just-created task', () => {
  it('opens the collapsed section holding it and keeps it open afterwards', () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(['BACKLOG']))
    requestScrollToTask('task-1')

    const { result, rerender } = section('BACKLOG')
    expect(result.current[0]).toBe(true)

    // The new card consumes the request once it has scrolled into view.
    consumeScrollRequest('task-1')
    rerender()
    expect(result.current[0]).toBe(true)
    expect(sessionStorage.getItem(STORAGE_KEY)).toBe('[]')
  })

  it('leaves other collapsed sections closed', () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(['TODO']))
    requestScrollToTask('task-1')
    expect(section('TODO').result.current[0]).toBe(false)
  })
})

describe('useSectionExpanded without writable storage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps collapsed sections in memory instead', async () => {
    // A fresh copy of the module: the in-memory fallback, once taken, stays.
    vi.resetModules()
    const { useSectionExpanded: useFreshSection } = await import(
      '@/features/tasks/section-collapse'
    )
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })

    const first = renderHook(() => useFreshSection('DONE', []))
    act(() => {
      first.result.current[1]()
    })
    expect(first.result.current[0]).toBe(false)
    first.unmount()

    const again = renderHook(() => useFreshSection('DONE', []))
    expect(again.result.current[0]).toBe(false)
    act(() => {
      again.result.current[1]()
    })
    expect(again.result.current[0]).toBe(true)
  })
})
