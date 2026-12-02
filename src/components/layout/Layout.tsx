import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { Sidebar } from '@/components/layout/Sidebar'
import { Header } from '@/components/layout/Header'
import { ShortcutsDialog } from '@/components/layout/ShortcutsDialog'
import { shouldIgnoreShortcut } from '@/components/layout/keyboard-shortcuts'
import { DESKTOP_MEDIA_QUERY } from '@/components/layout/breakpoints'
import { useGoToShortcuts } from '@/components/layout/use-go-to-shortcuts'
import {
  readStoredLayout,
  storeLayout,
  type BoardLayout,
  type ViewLayoutContext,
} from '@/components/layout/view-layout'

/** Key that opens the keyboard shortcuts dialog from anywhere on the page. */
const SHORTCUTS_KEY = '?'

export function Layout() {
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [layout, setLayoutState] = useState<BoardLayout>(readStoredLayout)
  const setLayout = useCallback((next: BoardLayout) => {
    setLayoutState(next)
    storeLayout(next)
  }, [])
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  useGoToShortcuts()
  // Stable unless the layout changes, so opening the drawer or the shortcuts
  // dialog does not re-render every page that reads the outlet context.
  const outletContext = useMemo<ViewLayoutContext>(
    () => ({ layout, setLayout }),
    [layout, setLayout],
  )
  const mainRef = useRef<HTMLElement>(null)
  const routeAnnouncerRef = useRef<HTMLParagraphElement>(null)
  const focusCheckedPathRef = useRef(location.pathname)
  const announcedPathRef = useRef<string | null>(location.pathname)
  // The tab title before any page names itself (index.html's), read on the
  // first render, before the first page's effects run.
  const baseTitleRef = useRef(document.title)

  useEffect(() => {
    if (!sidebarOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      // The same contract as useDialogFocus: an IME composition's Escape, or
      // one a control inside already handled, leaves the drawer open.
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented) return
      setSidebarOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [sidebarOpen])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== SHORTCUTS_KEY || shouldIgnoreShortcut(event)) return
      event.preventDefault()
      setShortcutsOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  // <main> is the scroll container and survives navigation, so without this a
  // new page would open at the previous page's scroll offset.
  useEffect(() => {
    const main = mainRef.current
    if (main === null) return
    main.scrollTop = 0
    // A page change that unmounted the focused control (a link on the old
    // page, or any control before a G shortcut or Back) drops focus to <body>,
    // where screen readers lose their place. Carry on from the new page
    // instead. Focus that survived (a nav link, a page's own autofocus) stays.
    // Skipped on the first render, where focus starts on <body> like any page
    // load, and on StrictMode's replay of it.
    if (focusCheckedPathRef.current === location.pathname) return
    focusCheckedPathRef.current = location.pathname
    if (document.activeElement === document.body) main.focus({ preventScroll: true })
  }, [location.pathname])

  // Client-side navigation is silent for screen readers, unlike a page load.
  // Announce the new page by its tab title. A page that is already rendered
  // has set it by now (child effects run before this one); a lazy page still
  // showing its Suspense fallback names itself later, so until the title moves
  // off the base title, wait for it to change. The first render is skipped:
  // the browser reads the initial page itself.
  useEffect(() => {
    if (announcedPathRef.current === location.pathname) return
    announcedPathRef.current = location.pathname
    const announcer = routeAnnouncerRef.current
    if (announcer === null) return
    const announce = () => {
      const title = document.title
      if (title === baseTitleRef.current) return false
      // A live region only speaks when its text changes, so two pages in a row
      // with the same title (two "Page not found"s) would pass in silence.
      // Toggling a trailing no-break space changes the text, not what is read.
      announcer.textContent = announcer.textContent === title ? `${title}\u00A0` : title
      return true
    }
    if (announce()) return
    let pending = true
    const observer = new MutationObserver(() => {
      if (!announce()) return
      pending = false
      observer.disconnect()
    })
    observer.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => {
      observer.disconnect()
      // Still waiting: let the next run (StrictMode's replay, or a quick
      // navigation back to this path) start the wait again.
      if (pending) announcedPathRef.current = null
    }
  }, [location.pathname])

  // The drawer only exists below lg. If the viewport grows past it while the
  // drawer is open (rotation, window resize), drop the stale open state so the
  // trigger's aria-expanded and the Escape listener don't linger.
  useEffect(() => {
    // jsdom (tests) exposes window.matchMedia without implementing it.
    if (!sidebarOpen || typeof window.matchMedia !== 'function') return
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
      {/* Focus the region directly rather than via #hash so the URL (and the
          router) are left untouched. Inert with the rest of the page while the
          drawer is open: its target is unreachable then. */}
      <a
        inert={sidebarOpen}
        href="#main-content"
        onClick={(event) => {
          event.preventDefault()
          mainRef.current?.focus()
        }}
        className="sr-only z-50 rounded-lg bg-neutral-3 px-4 py-2 text-body-m font-semibold text-neutral-1 focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Skip to main content
      </a>
      <Sidebar
        open={sidebarOpen}
        onClose={() => {
          setSidebarOpen(false)
        }}
        onShowShortcuts={() => {
          setShortcutsOpen(true)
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
        <main
          ref={mainRef}
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-y-auto p-4 focus:outline-none lg:p-0 lg:pt-8"
        >
          <ErrorBoundary key={location.pathname}>
            <Outlet context={outletContext} />
          </ErrorBoundary>
        </main>
      </div>
      {/* aria-live rather than role="status" so page-level status regions
          (e.g. "Loading tasks") stay the only status on the page. */}
      <p
        ref={routeAnnouncerRef}
        aria-live="polite"
        aria-atomic="true"
        data-testid="route-announcer"
        className="sr-only"
      />
      {shortcutsOpen && (
        <ShortcutsDialog
          onClose={() => {
            setShortcutsOpen(false)
          }}
        />
      )}
    </div>
  )
}
