import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { queryClient } from '@/lib/query-client'
import { preloadSettings, router } from '@/app/router'
import { NotificationsProvider } from '@/components/ui/notifications'
import { watchTheme } from '@/lib/theme'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found — check index.html')
}

// public/theme-init.js painted the first frame; from here on follow OS scheme
// changes and choices made in other tabs. Lives as long as the page.
watchTheme()

/** Runs `task` once the browser has nothing better to do (Safari lacks requestIdleCallback). */
function whenIdle(task: () => void) {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(task, { timeout: 5000 })
  } else {
    setTimeout(task, 2000)
  }
}

/** Data Saver / Lite mode: the user asked not to download anything speculatively. */
function prefersSavingData(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  return connection?.saveData === true
}

// Settings is split out of the main bundle; fetch it in the background once
// the first page is up, so opening it later doesn't wait on the network. A
// failure is ignored here: visiting the page tries again and reports it.
if (!prefersSavingData()) {
  whenIdle(() => {
    preloadSettings().catch(() => undefined)
  })
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <NotificationsProvider>
        <RouterProvider router={router} />
      </NotificationsProvider>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  </StrictMode>,
)
