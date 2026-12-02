import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import '@testing-library/jest-dom/vitest'

afterEach(() => {
  // RTL cannot auto-register cleanup without vitest globals — do it explicitly,
  // otherwise rendered DOM leaks between tests.
  cleanup()
  // A test that fails between vi.useFakeTimers() and its own useRealTimers()
  // would otherwise hand frozen clocks to every test after it in the file.
  // Runs after the file's own afterEach hooks, so they still see fake timers.
  vi.useRealTimers()
  // Same for vi.stubGlobal / vi.stubEnv: a file that forgets its own
  // unstubAll* call (or fails before reaching it) would leave, say, a stubbed
  // matchMedia or fetch for every later test in that file.
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  // And for vi.spyOn: a silenced console.error or a faked getClientRects
  // left in place would hide errors or fake layout for the next test. Only
  // spies are put back; vi.fn() mocks and vi.mock modules keep their state.
  vi.restoreAllMocks()
  // TanStack Query's online flag is module state shared by every client in
  // the file; a test that goes offline would leave the next one's queries
  // paused. Set after cleanup() so no mounted query resumes fetching.
  onlineManager.setOnline(true)
  // The theme choice and collapsed sections persist in web storage; empty it
  // so one test's clicks cannot steer the next. The api/ tests run in Node,
  // which has no window and no storage to clear.
  if (typeof window !== 'undefined') {
    // cleanup() only removes the containers RTL created; an element a test
    // appended itself (an outside button, a stand-in modal) would otherwise
    // stay in the page, keep focus or answer queries in the next test.
    document.body.replaceChildren()
    window.localStorage.clear()
    window.sessionStorage.clear()
    // Picking a theme also stamps it on <html>, which cleanup() leaves alone;
    // without this the next test would start in the last test's palette.
    delete document.documentElement.dataset.theme
    // Pages title the tab and the layout announces that title after a
    // navigation; a title left by one test would read as the next one's.
    document.title = ''
    // The in-memory routers leave the page URL alone, but a followed link, a
    // hash change or a pushState in one test would otherwise be the address
    // the next test starts from.
    window.history.replaceState(null, '', '/')
  }
})
