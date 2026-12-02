import { lazy, Suspense } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { Layout } from '@/components/layout/Layout'
import { Dashboard } from '@/features/tasks/Dashboard'
import { MyTask } from '@/features/tasks/MyTask'
import { NotFound } from '@/app/NotFound'
import { PageLoadBoundary } from '@/app/PageLoadBoundary'
import { RouteError } from '@/app/RouteError'
import { RouteFallback } from '@/app/RouteFallback'

// Dashboard and My Task share the board code, so they stay in the main bundle;
// Settings shares none of it, so it is split out and fetched on demand.

/**
 * Downloads the Settings page's code. The browser caches the module, so main.tsx
 * calling this ahead of time makes the later lazy render instant.
 */
export const preloadSettings = () => import('@/features/settings/Settings')

const Settings = lazy(() => preloadSettings().then((module) => ({ default: module.Settings })))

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
              <Settings />
            </Suspense>
          </PageLoadBoundary>
        ),
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
