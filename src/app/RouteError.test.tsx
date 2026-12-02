import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { RouteError } from '@/app/RouteError'

const failure = new Error('boom')

function Boom(): never {
  throw failure
}

function renderRouteThatThrows(element: ReactNode) {
  const router = createMemoryRouter([{ path: '/', element, errorElement: <RouteError /> }])
  return render(<RouterProvider router={router} />)
}

let consoleError: MockInstance<typeof console.error>

beforeEach(() => {
  // React and RouteError both log the caught error; keep test output readable.
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('RouteError', () => {
  it('announces a crash and offers both recovery actions', () => {
    renderRouteThatThrows(<Boom />)
    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /reload page/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to dashboard/i })).toHaveAttribute('href', '/')
  })

  it('logs the original error for debugging', () => {
    renderRouteThatThrows(<Boom />)
    expect(consoleError).toHaveBeenCalledWith('Route error:', failure)
  })

  it('names the status of a thrown route response', async () => {
    const router = createMemoryRouter([
      {
        path: '/',
        loader: () => {
          // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router expects thrown Responses
          throw new Response(null, { status: 404, statusText: 'Not Found' })
        },
        element: <p>unreachable</p>,
        errorElement: <RouteError />,
      },
    ])
    render(<RouterProvider router={router} />)
    expect(
      await screen.findByRole('heading', { level: 1, name: '404 Not Found' }),
    ).toBeInTheDocument()
  })

  it('names only the status code when the response has no status text', async () => {
    const router = createMemoryRouter([
      {
        path: '/',
        loader: () => {
          // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router expects thrown Responses
          throw new Response(null, { status: 503 })
        },
        element: <p>unreachable</p>,
        errorElement: <RouteError />,
      },
    ])
    render(<RouterProvider router={router} />)
    expect(await screen.findByRole('heading', { level: 1, name: '503' })).toBeInTheDocument()
    expect(document.title).toMatch(/^503 · /)
  })

  it.each([
    'Failed to fetch dynamically imported module: https://example.test/assets/Settings.js',
    'error loading dynamically imported module: https://example.test/assets/Settings.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/Settings.css',
  ])('explains a page whose code failed to download (%s)', (message) => {
    function MissingChunk(): never {
      throw new TypeError(message)
    }
    renderRouteThatThrows(<MissingChunk />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'This page could not be downloaded.',
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/may have been updated/i)
    expect(screen.getByRole('button', { name: /reload page/i })).toBeInTheDocument()
  })

  it('flags the error in the tab title', () => {
    renderRouteThatThrows(<Boom />)
    expect(document.title).toMatch(/^Error · /)
  })

  it('includes the stack behind a disclosure in development', () => {
    renderRouteThatThrows(<Boom />)
    expect(screen.getByText(/error details/i).closest('details')).toHaveTextContent('Error: boom')
  })
})
