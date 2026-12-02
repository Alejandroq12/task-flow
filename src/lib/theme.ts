import { useSyncExternalStore } from 'react'

/** The choices offered to the user; `system` follows the OS light/dark setting. */
export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]
/** A palette the page can actually be painted in. */
export type Theme = Exclude<ThemePreference, 'system'>

// public/theme-init.js applies the saved theme before the first paint and
// repeats the storage key, the default and the theme colours below: keep the
// two files in sync.
export const THEME_STORAGE_KEY = 'task-flow:theme'
/** Dark is the palette the app was designed in, so it stays the default. */
export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'dark'
/** The browser UI colour (`<meta name="theme-color">`): each theme's page background. */
const THEME_COLORS: Record<Theme, string> = { dark: '#222528', light: '#eceef1' }

const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)'

export function isThemePreference(value: unknown): value is ThemePreference {
  return THEME_PREFERENCES.some((preference) => preference === value)
}

/** Picks the palette for a preference, resolving `system` from the OS setting. */
export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): Theme {
  if (preference !== 'system') return preference
  return systemPrefersDark ? 'dark' : 'light'
}

function readStoredPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(stored) ? stored : DEFAULT_THEME_PREFERENCE
  } catch {
    // Storage can be blocked (privacy settings, sandboxed frames).
    return DEFAULT_THEME_PREFERENCE
  }
}

function darkSchemeQuery(): MediaQueryList | undefined {
  // jsdom (tests) has no matchMedia.
  return typeof window.matchMedia === 'function' ? window.matchMedia(DARK_SCHEME_QUERY) : undefined
}

function applyTheme(preference: ThemePreference) {
  // Without a media query to ask, `system` falls back to the default palette.
  const theme = resolveTheme(preference, darkSchemeQuery()?.matches ?? true)
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme])
}

let current: ThemePreference | undefined
const listeners = new Set<() => void>()

/** The saved preference (read from storage once, then kept in memory). */
export function getThemePreference(): ThemePreference {
  current ??= readStoredPreference()
  return current
}

function notify() {
  for (const listener of listeners) listener()
}

function update(preference: ThemePreference) {
  current = preference
  applyTheme(preference)
  notify()
}

/**
 * Saves and applies a preference. If storage is unavailable it still applies
 * for the rest of the session; it just won't survive a reload.
 */
export function setThemePreference(preference: ThemePreference) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Not persisted; see above.
  }
  update(preference)
}

/**
 * Keeps the page in step with the saved preference for the app's lifetime:
 * applies it now, repaints when the OS scheme flips under `system`, and picks
 * up a choice made in another tab. Returns a cleanup function.
 */
export function watchTheme(): () => void {
  const media = darkSchemeQuery()
  const onSchemeChange = () => {
    if (getThemePreference() !== 'system') return
    applyTheme('system')
    notify()
  }
  const onStorage = (event: StorageEvent) => {
    // A null key means another tab cleared storage altogether.
    if (event.key !== null && event.key !== THEME_STORAGE_KEY) return
    update(readStoredPreference())
  }

  applyTheme(getThemePreference())
  media?.addEventListener('change', onSchemeChange)
  window.addEventListener('storage', onStorage)
  return () => {
    media?.removeEventListener('change', onSchemeChange)
    window.removeEventListener('storage', onStorage)
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The current preference, re-rendering when it changes here or in another tab. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getThemePreference)
}

/** The palette the page is painted in right now; unthemed markup is dark (see index.css). */
export function getAppliedTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

/** The applied palette, re-rendering when it changes, including OS flips under `system`. */
export function useAppliedTheme(): Theme {
  return useSyncExternalStore(subscribe, getAppliedTheme)
}
