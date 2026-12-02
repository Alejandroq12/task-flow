import { afterEach, describe, expect, it, vi } from 'vitest'
import { Component, type ReactElement, type ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Outlet, Route, Routes } from 'react-router'
import { useViewLayout, type ViewLayoutContext } from '@/components/layout/view-layout'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Shows the message of an error thrown while rendering its children. */
class CatchError extends Component<{ children: ReactNode }, { message: string | null }> {
  state: { message: string | null } = { message: null }
  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) }
  }
  render() {
    const { message } = this.state
    return message === null ? this.props.children : <p role="alert">{message}</p>
  }
}

function LayoutReader() {
  const { layout } = useViewLayout()
  return <p>layout: {layout}</p>
}

function renderUnder(parent: ReactElement) {
  render(
    <CatchError>
      <MemoryRouter>
        <Routes>
          <Route element={parent}>
            <Route index element={<LayoutReader />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </CatchError>,
  )
}

describe('useViewLayout', () => {
  it('returns the context passed through the parent Outlet', () => {
    const context: ViewLayoutContext = { layout: 'list', setLayout: vi.fn() }
    renderUnder(<Outlet context={context} />)
    expect(screen.getByText('layout: list')).toBeInTheDocument()
  })

  it('throws a descriptive error under an Outlet with no context', () => {
    // React logs the thrown render error; keep the test output clean.
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    renderUnder(<Outlet />)
    expect(screen.getByRole('alert')).toHaveTextContent(/requires a route rendered inside Layout/)
  })

  it('throws a descriptive error outside any route', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(
      <CatchError>
        <MemoryRouter>
          <LayoutReader />
        </MemoryRouter>
      </CatchError>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent(/requires a route rendered inside Layout/)
  })
})
