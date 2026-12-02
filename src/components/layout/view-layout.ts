import { useOutletContext } from 'react-router'

/** How the task views render: a kanban-style grid of columns or a flat list. */
export type BoardLayout = 'grid' | 'list'

/**
 * Outlet context provided by `Layout`. The layout choice lives above the routes
 * so switching between Dashboard and My Task keeps the user's selection.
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
