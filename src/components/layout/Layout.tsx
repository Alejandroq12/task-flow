import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { Sidebar } from '@/components/layout/Sidebar'
import { Header } from '@/components/layout/Header'
import type { BoardLayout, ViewLayoutContext } from '@/components/layout/view-layout'

/** Tailwind's `lg` breakpoint, where the sidebar becomes a static column. */
const DESKTOP_MEDIA_QUERY = '(min-width: 64rem)'

export function Layout() {
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [layout, setLayout] = useState<BoardLayout>('grid')

  useEffect(() => {
    if (!sidebarOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [sidebarOpen])

  // The drawer only exists below lg. If the viewport grows past it while the
  // drawer is open (rotation, window resize), drop the stale open state so the
  // trigger's aria-expanded and the Escape listener don't linger.
  useEffect(() => {
    // jsdom (tests) has no matchMedia.
    if (!sidebarOpen || !('matchMedia' in window)) return
    const desktop = window.matchMedia(DESKTOP_MEDIA_QUERY)
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setSidebarOpen(false)
    }
    desktop.addEventListener('change', onChange)
    return () => {
      desktop.removeEventListener('change', onChange)
    }
  }, [sidebarOpen])

  return (
    <div className="flex h-dvh overflow-hidden lg:gap-8 lg:p-8">
      <Sidebar
        open={sidebarOpen}
        onClose={() => {
          setSidebarOpen(false)
        }}
      />
      {/* While the mobile drawer is open, the page behind it is inert so Tab
          and screen readers stay inside the drawer. */}
      <div inert={sidebarOpen} className="flex h-full flex-1 flex-col overflow-hidden">
        <Header
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => {
            setSidebarOpen(true)
          }}
        />
        <main className="flex-1 overflow-y-auto p-4 lg:p-0 lg:pt-8">
          <ErrorBoundary key={location.pathname}>
            <Outlet context={{ layout, setLayout } satisfies ViewLayoutContext} />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
