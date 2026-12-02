/* global window, document */
// Applies the saved theme before the first paint, so the page never flashes
// the wrong palette while the app bundle loads. It is a blocking classic script
// in <head> rather than inline because the CSP (vercel.json) only allows
// scripts from 'self'. Mirrors src/lib/theme.ts (storage key, default theme,
// theme colours): keep the two in sync.
{
  let preference = 'dark'
  try {
    const stored = window.localStorage.getItem('task-flow:theme')
    if (stored === 'light' || stored === 'dark' || stored === 'system') preference = stored
  } catch {
    // Storage blocked: keep the default.
  }
  const prefersDark =
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-color-scheme: dark)').matches
  const theme = preference === 'system' ? (prefersDark ? 'dark' : 'light') : preference
  document.documentElement.dataset.theme = theme
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'light' ? '#eceef1' : '#222528')
}
