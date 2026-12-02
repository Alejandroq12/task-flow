import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PageLoadBoundary } from '@/app/PageLoadBoundary'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

function Throws({ error }: { error: Error }): never {
  throw error
}

beforeEach(() => {
  // React logs every caught error; keep test output readable.
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PageLoadBoundary', () => {
  it('renders the page when nothing goes wrong', () => {
    render(
      <PageLoadBoundary>
        <h1>Settings</h1>
      </PageLoadBoundary>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('explains a page whose code failed to download and offers a reload', () => {
    render(
      <PageLoadBoundary>
        <Throws
          error={
            new TypeError(
              'Failed to fetch dynamically imported module: https://example.test/assets/Settings.js',
            )
          }
        />
      </PageLoadBoundary>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be downloaded/i)
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
    expect(document.title).toMatch(/^Page failed to load · /)
  })

  it('hands any other error to the boundary above it', () => {
    render(
      <ErrorBoundary fallback={<p>Outer boundary</p>}>
        <PageLoadBoundary>
          <Throws error={new Error('boom')} />
        </PageLoadBoundary>
      </ErrorBoundary>,
    )
    expect(screen.getByText('Outer boundary')).toBeInTheDocument()
    expect(screen.queryByText(/could not be downloaded/i)).not.toBeInTheDocument()
  })
})
