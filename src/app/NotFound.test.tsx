import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { NotFound } from '@/app/NotFound'

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>Dashboard</h1> },
      { path: '*', element: <NotFound /> },
    ],
    { initialEntries: [path] },
  )
  return render(<RouterProvider router={router} />)
}

describe('NotFound', () => {
  it('names the address that could not be found', () => {
    renderAt('/no/such/page')
    expect(screen.getByRole('heading', { level: 1, name: /page not found/i })).toBeInTheDocument()
    expect(screen.getByText('/no/such/page')).toBeInTheDocument()
  })

  it('names the page in the tab title', () => {
    renderAt('/missing')
    expect(document.title).toMatch(/^Page not found/)
  })

  it('links back to the dashboard', async () => {
    const user = userEvent.setup()
    renderAt('/missing')
    const link = screen.getByRole('link', { name: /back to dashboard/i })
    expect(link).toHaveAttribute('href', '/')
    await user.click(link)
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
  })
})
