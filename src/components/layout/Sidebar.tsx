import { useEffect, useRef, type KeyboardEvent } from 'react'
import { NavLink } from 'react-router'
import logoUrl from '@/assets/logos/ravn-logomark-white.svg'
import { GridIcon, ListIcon, UserIcon } from '@/components/ui/icons'
import { isDesktopViewport } from '@/components/layout/breakpoints'

const navItems = [
  { to: '/', label: 'Dashboard', Icon: GridIcon },
  { to: '/my-task', label: 'My Task', Icon: ListIcon },
  { to: '/settings', label: 'Settings', Icon: UserIcon },
]

/**
 * Links and buttons Tab can reach in `container`, in DOM order. Ones without
 * boxes are skipped, such as the desktop-only shortcuts button in the drawer.
 */
function tabbables(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('a[href], button')].filter(
    (element) => element.tabIndex >= 0 && element.getClientRects().length > 0,
  )
}

interface SidebarProps {
  open: boolean
  onClose: () => void
  /** Opens the keyboard shortcuts dialog (also bound to `?`). */
  onShowShortcuts: () => void
}

export function Sidebar({ open, onClose, onShowShortcuts }: SidebarProps) {
  const drawerRef = useRef<HTMLDivElement>(null)

  // Move focus into the drawer when it opens and hand it back to whatever
  // opened it (the header trigger) when it closes, so keyboard and screen
  // reader users are not left behind the backdrop.
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // Start on the current page's link so tabbing continues from where the
    // user is; fall back to the first link on pages outside the nav.
    const drawer = drawerRef.current
    const pageLink = () =>
      drawer?.querySelector<HTMLElement>('a[aria-current="page"]') ??
      drawer?.querySelector<HTMLElement>('a[href]')
    pageLink()?.focus()
    return () => {
      opener?.focus()
      // When the drawer closes because the viewport grew to desktop width, the
      // opener is hidden and cannot take focus, and focus on the Close button
      // dropped to <body> as it unmounted. The sidebar is a visible column
      // now, so carry on from the current page's link instead.
      if (document.activeElement === document.body && isDesktopViewport()) {
        pageLink()?.focus()
      }
    }
  }, [open])

  // The page behind the open drawer is inert, but toasts are not, so without
  // this Tab could still wander out of the modal drawer to them.
  const trapTab = (event: KeyboardEvent<HTMLElement>) => {
    if (!open || event.key !== 'Tab' || drawerRef.current === null) return
    const items = tabbables(drawerRef.current)
    const first = items.at(0)
    const last = items.at(-1)
    if (first === undefined || last === undefined) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <>
      {/* A mouse and touch target only: keyboard and screen reader users get
          the Close button inside the drawer, since aria-modal hides everything
          outside it. */}
      {open && (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          data-testid="drawer-backdrop"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-neutral-5/75 lg:hidden"
        />
      )}
      {/* Below lg the open drawer is a modal dialog over the inert page; the
          rest of the time it is a plain column. A <div> rather than <aside>:
          the nav inside is the landmark, and an unnamed "complementary" one
          around it would only be noise in the landmark list. Scrolls rather
          than clips, so a short window (a phone held sideways, a small desktop
          window) cannot cut off the last link or the shortcuts button. */}
      <div
        ref={drawerRef}
        id="app-sidebar"
        onKeyDown={trapTab}
        role={open ? 'dialog' : undefined}
        aria-modal={open ? true : undefined}
        aria-label={open ? 'Navigation' : undefined}
        className={`${open ? 'visible translate-x-0' : 'invisible -translate-x-full'} fixed inset-y-0 left-0 z-40 flex w-77.5 flex-col overflow-y-auto bg-neutral-4 transition-[transform,visibility] motion-reduce:transition-none lg:visible lg:static lg:z-auto lg:h-full lg:w-58 lg:shrink-0 lg:translate-x-0 lg:rounded-3xl`}
      >
        <div className="relative flex items-center justify-center pt-9 pb-11">
          <img className="size-10" src={logoUrl} alt="Ravn" />
          {open && (
            <button
              type="button"
              aria-label="Close navigation"
              onClick={onClose}
              className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-full text-body-xl text-neutral-2 hover:text-neutral-1 lg:hidden"
            >
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>

        <nav aria-label="Main">
          <ul className="flex flex-col gap-2">
            {navItems.map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex h-14 items-center gap-4 pl-4 text-body-m font-semibold uppercase focus-visible:-outline-offset-2 ${
                      isActive
                        ? 'bg-linear-to-r from-primary-4/0 to-primary-4/5 text-primary-3'
                        : 'text-neutral-2 hover:text-neutral-1'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className="size-6 shrink-0" />
                      <span className="flex-1">{label}</span>
                      <span
                        aria-hidden="true"
                        className={`h-14 w-1 bg-primary-4 ${isActive ? 'opacity-100' : 'opacity-0'}`}
                      />
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Lets mouse users find the shortcuts too. Desktop only: the drawer
            is for touch screens, which rarely have a keyboard. */}
        <div className="mt-auto hidden p-4 lg:block">
          <button
            type="button"
            aria-keyshortcuts="?"
            onClick={onShowShortcuts}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-2 text-body-s font-semibold text-neutral-2 hover:text-neutral-1"
          >
            <kbd
              aria-hidden="true"
              className="inline-flex min-w-6 justify-center rounded border border-neutral-2 px-1"
            >
              ?
            </kbd>
            Keyboard shortcuts
          </button>
        </div>
      </div>
    </>
  )
}
