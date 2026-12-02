import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  matchPath,
  NavLink,
  useLocation,
  useNavigate,
  useSearchParams,
  type NavigateFunction,
  type SetURLSearchParams,
} from 'react-router'
import avatarUrl from '@/assets/avatar.png'
import { SearchIcon } from '@/components/ui/icons'
import { NotificationsBell } from '@/components/layout/NotificationsBell'
import { isDesktopViewport } from '@/components/layout/breakpoints'
import { shouldIgnoreShortcut } from '@/components/layout/keyboard-shortcuts'
import { avatarSrc } from '@/lib/avatar'
import { useProfile } from '@/lib/profile'

/** How long typing must pause before the search draft is written to `?q=`. */
const SEARCH_DEBOUNCE_MS = 300

/** Key that jumps to the search field from anywhere on the page. */
const SEARCH_SHORTCUT_KEY = '/'

/** Route patterns of the pages whose task board filters by `?q=`. */
const SEARCHABLE_PATHS: readonly string[] = ['/', '/my-task']

/**
 * Whether `pathname` is one of {@link SEARCHABLE_PATHS}, matched the way the
 * router matches it, so `/my-task/` or `/My-Task` still count.
 */
function isSearchablePath(pathname: string): boolean {
  return SEARCHABLE_PATHS.some((path) => matchPath(path, pathname) !== null)
}

/** Returns a copy of `params` with `q` set to `query`, or removed when empty. */
function withSearchQuery(params: URLSearchParams, query: string): URLSearchParams {
  const next = new URLSearchParams(params)
  if (query === '') next.delete('q')
  else next.set('q', query)
  return next
}

/**
 * Writes `query` to the current page's `?q=`. A page with no board to filter
 * (Settings, Page not found) would swallow the search, so from there it opens
 * the Dashboard's results instead, as a new history entry Back can undo.
 */
function commitSearch(
  query: string,
  pathname: string,
  setSearchParams: SetURLSearchParams,
  navigate: NavigateFunction,
): void {
  if (query === '' || isSearchablePath(pathname)) {
    setSearchParams((current) => withSearchQuery(current, query), { replace: true })
  } else {
    const search = withSearchQuery(new URLSearchParams(), query).toString()
    void navigate({ pathname: '/', search: `?${search}` })
  }
}

/** Avatar image that falls back to the bundled placeholder if `src` fails to load. */
function UserAvatar({ src, className }: { src: string; className: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  return (
    <img
      className={className}
      src={failedSrc === src ? avatarUrl : src}
      alt=""
      onError={() => {
        if (src !== avatarUrl) setFailedSrc(src)
      }}
    />
  )
}

interface HeaderProps {
  sidebarOpen: boolean
  onOpenSidebar: () => void
}

export function Header({ sidebarOpen, onOpenSidebar }: HeaderProps) {
  const profile = useProfile()
  // Same fallback as the Settings page: the bundled placeholder until the
  // profile loads, or when the user has no avatar.
  const userAvatarUrl = avatarSrc(profile.data?.profile.avatar) ?? avatarUrl
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const urlQuery = searchParams.get('q') ?? ''
  const [query, setQuery] = useState(urlQuery)
  const [synced, setSynced] = useState({ pathname, urlQuery })
  // Below lg the field is collapsed behind a toggle; start expanded when a
  // search is already active so the filter applied to the board stays visible.
  const [mobileSearchOpen, setMobileSearchOpen] = useState(urlQuery !== '')
  const [searchFocused, setSearchFocused] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchToggleRef = useRef<HTMLButtonElement>(null)

  /** Writes `value` to `?q=` right away, skipping the debounce. */
  const applySearchNow = (value: string) => {
    if (value !== urlQuery) commitSearch(value, pathname, setSearchParams, navigate)
  }

  const openMobileSearch = () => {
    // Commit the visible field before focusing it — focus() is a no-op on a
    // display:none element.
    flushSync(() => {
      setMobileSearchOpen(true)
    })
    searchInputRef.current?.focus()
  }

  const closeMobileSearch = () => {
    setMobileSearchOpen(false)
    searchToggleRef.current?.focus()
  }

  // Adopt external URL changes (back/forward, links, cleared filters) during
  // render instead of in an effect. Our own debounced push already matches the
  // trimmed draft, so it is left alone and the user's typing is never clobbered.
  // A new page always starts from its own URL, which also drops a draft whose
  // debounced write is still pending so it cannot land on the page just opened.
  if (pathname !== synced.pathname || urlQuery !== synced.urlQuery) {
    if (pathname !== synced.pathname || urlQuery !== query.trim()) setQuery(urlQuery)
    // Likewise a new page with no search starts with the mobile field
    // collapsed, rather than an empty field left open by the last page. Not
    // while it has focus, though (Back pressed from it), or focus would drop.
    if (pathname !== synced.pathname && urlQuery === '' && !searchFocused) {
      setMobileSearchOpen(false)
    }
    setSynced({ pathname, urlQuery })
  }

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed === urlQuery) return
    const handle = setTimeout(() => {
      commitSearch(trimmed, pathname, setSearchParams, navigate)
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      clearTimeout(handle)
    }
  }, [query, urlQuery, pathname, setSearchParams, navigate])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== SEARCH_SHORTCUT_KEY || shouldIgnoreShortcut(event)) return
      // Keep the slash out of the field it is about to focus.
      event.preventDefault()
      // Below lg the field may be collapsed; show it before focusing it.
      if (!isDesktopViewport()) {
        flushSync(() => {
          setMobileSearchOpen(true)
        })
      }
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <header className="flex items-center gap-3 bg-neutral-4 px-6 py-4 lg:gap-6 lg:rounded-2xl lg:py-3">
      <button
        type="button"
        aria-label="Open navigation"
        aria-expanded={sidebarOpen}
        aria-controls="app-sidebar"
        onClick={onOpenSidebar}
        className="shrink-0 rounded-full lg:hidden"
      >
        <UserAvatar className="size-8 rounded-full" src={userAvatarUrl} />
      </button>
      <form
        role="search"
        onSubmit={(event) => {
          // Enter applies the search immediately instead of waiting out the debounce.
          event.preventDefault()
          applySearchNow(query.trim())
        }}
        className="flex min-w-0 flex-1 items-center gap-6"
      >
        <SearchIcon className="hidden size-6 shrink-0 text-neutral-2 lg:block" />
        <input
          ref={searchInputRef}
          id="header-search"
          type="text"
          // Names what is searched: from Settings, too, the query searches tasks.
          aria-label="Search tasks"
          aria-keyshortcuts="/"
          placeholder="Search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
          }}
          onFocus={() => {
            setSearchFocused(true)
          }}
          onBlur={() => {
            setSearchFocused(false)
          }}
          onKeyDown={(event) => {
            // From lg up the field is always shown and the toggle is hidden, so
            // there is nothing to collapse and nowhere to send focus.
            if (event.key === 'Escape' && mobileSearchOpen && !isDesktopViewport()) {
              closeMobileSearch()
            }
          }}
          className={`${mobileSearchOpen ? 'block' : 'hidden'} min-w-0 flex-1 bg-transparent text-body-m text-neutral-1 placeholder:text-neutral-2 lg:block`}
        />
        {query !== '' && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              applySearchNow('')
              searchInputRef.current?.focus()
            }}
            className={`${mobileSearchOpen ? 'flex' : 'hidden'} size-6 shrink-0 items-center justify-center rounded-full text-body-xl text-neutral-2 hover:text-neutral-1 lg:flex`}
          >
            <span aria-hidden="true">×</span>
          </button>
        )}
      </form>
      <div className="ml-auto flex shrink-0 items-center gap-3 lg:gap-6">
        <button
          ref={searchToggleRef}
          type="button"
          aria-label={
            mobileSearchOpen
              ? 'Close search'
              : urlQuery === ''
                ? 'Open search'
                : `Open search (filtering by “${urlQuery}”)`
          }
          aria-expanded={mobileSearchOpen}
          aria-controls="header-search"
          onClick={mobileSearchOpen ? closeMobileSearch : openMobileSearch}
          className="relative flex size-8 items-center justify-center text-neutral-2 lg:hidden"
        >
          <SearchIcon className="size-6" />
          {!mobileSearchOpen && urlQuery !== '' && (
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 size-2 rounded-full bg-primary-4"
            />
          )}
        </button>
        <NotificationsBell />
        {/* NavLink so the avatar reports aria-current and gets a ring on /settings. */}
        <NavLink
          to="/settings"
          aria-label="Settings"
          className={({ isActive }) =>
            `hidden rounded-full lg:block ${isActive ? 'ring-2 ring-primary-4' : ''}`
          }
        >
          <UserAvatar className="size-10 rounded-full" src={userAvatarUrl} />
        </NavLink>
      </div>
    </header>
  )
}
