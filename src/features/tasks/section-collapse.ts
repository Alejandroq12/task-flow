import { useEffect, useSyncExternalStore } from 'react'
import { pendingScrollTarget } from '@/features/tasks/scroll-request'
import { STATUS_COLUMNS } from '@/features/tasks/task-display'
import type { ApiTask } from '@/features/tasks/types'
import type { Status } from '@/graphql/generated/graphql'

/**
 * Which status sections the user collapsed, shared by the board and the list
 * so a collapsed section stays collapsed across a layout switch, a page
 * change and a reload. Kept per tab in session storage.
 */

const STORAGE_KEY = 'task-flow:collapsed-sections'
const STATUSES = new Set<string>(STATUS_COLUMNS.map((column) => column.status))

const listeners = new Set<() => void>()

/** Used instead of storage once a write to it has failed (e.g. storage disabled). */
let fallback: readonly Status[] | null = null

function readCollapsed(): readonly Status[] {
  if (fallback !== null) return fallback
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '[]')
    // Ignore anything that is not a known status, e.g. a hand-edited value.
    return Array.isArray(parsed)
      ? parsed.filter((item): item is Status => typeof item === 'string' && STATUSES.has(item))
      : []
  } catch {
    return []
  }
}

function setCollapsed(status: Status, collapsed: boolean) {
  const others = readCollapsed().filter((item) => item !== status)
  const next = collapsed ? [...others, status] : others
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    fallback = next
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Whether the section of `status` is expanded, and a function toggling it.
 * A section holding the task just created opens itself, so the new card or
 * row can mount and scroll into view, and stays open afterwards.
 */
export function useSectionExpanded(
  status: Status,
  tasks: readonly ApiTask[],
): [expanded: boolean, toggle: () => void] {
  const stored = useSyncExternalStore(subscribe, () => !readCollapsed().includes(status))
  const target = pendingScrollTarget()
  const revealsTarget = !stored && target !== null && tasks.some((task) => task.id === target)

  // The request is consumed once the task mounts; remember the section as
  // open so it does not fold away again on the next render.
  useEffect(() => {
    if (revealsTarget) setCollapsed(status, false)
  }, [revealsTarget, status])

  const expanded = stored || revealsTarget
  return [
    expanded,
    () => {
      setCollapsed(status, expanded)
    },
  ]
}
