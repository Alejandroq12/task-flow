import { Suspense } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { Layout } from '@/components/layout/Layout'
import { Dashboard } from '@/features/tasks/Dashboard'
import { MyTask } from '@/features/tasks/MyTask'
import { NotFound } from '@/app/NotFound'
import { PageLoadBoundary } from '@/app/PageLoadBoundary'
import { RouteError } from '@/app/RouteError'
import { RouteFallback } from '@/app/RouteFallback'
import { LazySettings } from '@/app/LazySettings'

// Dashboard and My Task share the board code, so they stay in the main bundle;
// Settings shares none of it, so it is split out and fetched on demand.

export { preloadSettings } from '@/app/preload-settings'

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'my-task', element: <MyTask /> },
      {
        path: 'settings',
        element: (
          <PageLoadBoundary>
            <Suspense fallback={<RouteFallback />}>
              <LazySettings />
            </Suspense>
          </PageLoadBoundary>
        ),
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
