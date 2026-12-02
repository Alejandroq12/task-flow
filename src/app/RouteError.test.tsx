import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { RouteError } from '@/app/RouteError'

const failure = new Error('render failed')

function Broken(): never {
  throw failure
}

function renderBrokenRoute() {
  const router = createMemoryRouter(
    [{ path: '/', element: <Broken />, errorElement: <RouteError /> }],
    { initialEntries: ['/'] },
  )
  return render(<RouterProvider router={router} />)
}

let consoleError: MockInstance<typeof console.error>

beforeEach(() => {
  // React Router and RouteError both log the error; keep test output readable.
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('RouteError', () => {
  it('announces the failure as an alert', () => {
    renderBrokenRoute()
    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i)
  })

  it('offers a link back to the dashboard', () => {
    renderBrokenRoute()
    expect(screen.getByRole('link', { name: /back to dashboard/i })).toHaveAttribute('href', '/')
  })

  it('logs the original error for debugging', () => {
    renderBrokenRoute()
    expect(consoleError).toHaveBeenCalledWith('Route error:', failure)
  })
})
