import { createElement, StrictMode, useSyncExternalStore, type ReactElement } from 'react'
import { act, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  createMemoryRouter,
  Outlet,
  RouterProvider,
  useRouteError,
  type RouteObject,
} from 'react-router'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { NotificationsProvider } from '@/components/ui/notifications'
import { createTestQueryClient } from '@/test/query'
import type { ViewLayoutContext } from '@/components/layout/view-layout'

type UserEventOptions = Parameters<typeof userEvent.setup>[0]

export interface RenderWithProvidersOptions {
  /** URL the in-memory router starts at. Defaults to `/`. */
  route?: string
  /** Route pattern `ui` is mounted at, e.g. `/my-task`. Defaults to any URL. */
  path?: string
  /**
   * Grid/list choice to provide as `Layout` would, for views that call
   * `useViewLayout`. Left out, `ui` renders without a layout route.
   */
  viewLayout?: ViewLayoutContext
  /** Pass one to seed or inspect the cache; a fresh test client otherwise. */
  queryClient?: QueryClient
  /**
   * Wrap everything in `<StrictMode>`, as `main.tsx` does, so effects mount,
   * clean up and mount again and a missing cleanup shows up in the test.
   * Defaults to `true`; turn it off only to count renders or effect runs.
   */
  strictMode?: boolean
  /**
   * Options for the returned `user` instance. Under fake timers pass
   * `advanceTimers` (e.g. `(ms) => { vi.advanceTimersByTime(ms) }`), or every
   * `user.*` call waits on a timer that never fires.
   */
  userOptions?: UserEventOptions
}

/** Holds the element under test, so `rerender` can swap it in place. */
interface UiStore {
  get: () => ReactElement
  set: (next: ReactElement) => void
  subscribe: (listener: () => void) => () => void
}

function createUiStore(initial: ReactElement): UiStore {
  let current = initial
  const listeners = new Set<() => void>()
  return {
    get: () => current,
    set(next) {
      current = next
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** Renders whatever element the store currently holds. */
function UiSlot({ store }: { store: UiStore }) {
  return useSyncExternalStore(store.subscribe, store.get)
}

/**
 * The router otherwise catches a render error and shows its own "Unexpected
 * Application Error" page, so the test fails later on a missing element.
 * Rethrown from the root route, the error escapes the router and `render` (or
 * `rerender`) throws it, naming the real cause.
 */
function RethrowRouteError(): never {
  throw useRouteError()
}

/**
 * Renders `ui` inside the providers `main.tsx` mounts around the app — the
 * QueryClient, notifications (with their toasts) and a router, under
 * StrictMode — so a page or feature test only spells out what it is about.
 * Mock `@/lib/graphql-client` (see `mockApiResponses`) before rendering
 * anything that fetches.
 *
 * Returns RTL's render result plus a `user-event` instance, the router (to
 * read or drive `router.state.location`) and the query client. Its
 * `rerender(next)` swaps `next` in for `ui` inside the same providers, so
 * state, the cache and the current URL survive; RTL's own would replace the
 * whole tree, providers included.
 */
export function renderWithProviders(
  ui: ReactElement,
  {
    route = '/',
    path = '*',
    viewLayout,
    queryClient = createTestQueryClient(),
    strictMode = true,
    userOptions,
  }: RenderWithProvidersOptions = {},
) {
  const store = createUiStore(ui)
  const page: RouteObject = { path, element: createElement(UiSlot, { store }) }
  const root: RouteObject =
    viewLayout === undefined
      ? page
      : { element: createElement(Outlet, { context: viewLayout }), children: [page] }
  const routes: RouteObject[] = [{ ...root, ErrorBoundary: RethrowRouteError }]
  const router = createMemoryRouter(routes, { initialEntries: [route] })
  const user = userEvent.setup(userOptions)
  const app = createElement(
    QueryClientProvider,
    { client: queryClient },
    createElement(NotificationsProvider, null, createElement(RouterProvider, { router })),
  )
  const result = render(strictMode ? createElement(StrictMode, null, app) : app)
  const rerender = (next: ReactElement) => {
    act(() => {
      store.set(next)
    })
  }
  return { ...result, rerender, user, router, queryClient }
}
