import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

afterEach(() => {
  // RTL cannot auto-register cleanup without vitest globals — do it explicitly,
  // otherwise rendered DOM leaks between tests.
  cleanup()
  // The theme choice and collapsed sections persist in web storage; empty it
  // so one test's clicks cannot steer the next. The api/ tests run in Node,
  // which has no window and no storage to clear.
  if (typeof window !== 'undefined') {
    window.localStorage.clear()
    window.sessionStorage.clear()
  }
})
