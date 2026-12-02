import { useOutletContext } from 'react-router'

/** How the task views render: a kanban-style grid of columns or a flat list. */
export type BoardLayout = 'grid' | 'list'

/** localStorage key for the grid/list choice, so it survives a reload. */
export const BOARD_LAYOUT_STORAGE_KEY = 'task-flow:board-layout'

/** What a first visit, or one with nothing usable saved, starts in. */
const DEFAULT_BOARD_LAYOUT: BoardLayout = 'grid'

function isBoardLayout(value: unknown): value is BoardLayout {
  return value === 'grid' || value === 'list'
}

/** The saved choice, or the default when none is saved or storage is blocked. */
export function readStoredLayout(): BoardLayout {
  try {
    const stored = window.localStorage.getItem(BOARD_LAYOUT_STORAGE_KEY)
    return isBoardLayout(stored) ? stored : DEFAULT_BOARD_LAYOUT
  } catch {
    // Storage can be blocked (privacy settings, sandboxed frames).
    return DEFAULT_BOARD_LAYOUT
  }
}

/** Saves the choice; without storage it simply lasts for this session only. */
export function storeLayout(layout: BoardLayout): void {
  try {
    window.localStorage.setItem(BOARD_LAYOUT_STORAGE_KEY, layout)
  } catch {
    // Not persisted; see above.
  }
}

/**
 * Outlet context provided by `Layout`. The layout choice lives above the routes
 * so switching between Dashboard and My Task keeps the user's selection, and
 * is saved so a reload keeps it too.
 */
export interface ViewLayoutContext {
  layout: BoardLayout
  setLayout: (layout: BoardLayout) => void
}

/**
 * Reads the shared grid/list choice. Must be called from a route rendered
 * inside `Layout`'s `<Outlet>`; throws otherwise so a misconfigured router
 * fails loudly instead of rendering with an undefined layout.
 */
export function useViewLayout(): ViewLayoutContext {
  // null outside any <Outlet>; undefined under an <Outlet> that passes no context.
  const context = useOutletContext<ViewLayoutContext | null | undefined>()
  if (context == null) {
    throw new Error('useViewLayout requires a route rendered inside Layout — check the router')
  }
  return context
}
