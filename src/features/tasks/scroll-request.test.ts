import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  consumeScrollRequest,
  pendingScrollTarget,
  requestScrollToTask,
} from '@/features/tasks/scroll-request'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-08-06T12:00:00Z'))
})

afterEach(() => {
  // Drain any request a test left behind so it cannot leak into the next one.
  consumeScrollRequest('task-1')
  consumeScrollRequest('task-2')
  vi.useRealTimers()
})

describe('scroll requests', () => {
  it('is consumed once by the requested task', () => {
    requestScrollToTask('task-1')
    expect(consumeScrollRequest('task-1')).toBe(true)
    expect(consumeScrollRequest('task-1')).toBe(false)
  })

  it('ignores other tasks and keeps the request for the right one', () => {
    requestScrollToTask('task-1')
    expect(consumeScrollRequest('task-2')).toBe(false)
    expect(consumeScrollRequest('task-1')).toBe(true)
  })

  it('keeps only the latest request', () => {
    requestScrollToTask('task-1')
    requestScrollToTask('task-2')
    expect(consumeScrollRequest('task-1')).toBe(false)
    expect(consumeScrollRequest('task-2')).toBe(true)
  })

  it('lapses when the card takes too long to appear', () => {
    requestScrollToTask('task-1')
    vi.setSystemTime(new Date('2026-08-06T12:00:11Z'))
    expect(consumeScrollRequest('task-1')).toBe(false)
  })
})

describe('pendingScrollTarget', () => {
  it('names the requested task without consuming the request', () => {
    expect(pendingScrollTarget()).toBeNull()
    requestScrollToTask('task-1')
    expect(pendingScrollTarget()).toBe('task-1')
    expect(pendingScrollTarget()).toBe('task-1')
    expect(consumeScrollRequest('task-1')).toBe(true)
    expect(pendingScrollTarget()).toBeNull()
  })

  it('ignores a request that has lapsed', () => {
    requestScrollToTask('task-1')
    vi.setSystemTime(new Date('2026-08-06T12:00:11Z'))
    expect(pendingScrollTarget()).toBeNull()
  })
})
