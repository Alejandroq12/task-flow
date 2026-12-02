import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { NotFound } from '@/app/NotFound'

function renderNotFound() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <h1>Home</h1> },
      { path: '*', element: <NotFound /> },
    ],
    { initialEntries: ['/missing'] },
  )
  return render(<RouterProvider router={router} />)
}

describe('NotFound', () => {
  it('names the problem in the page heading', () => {
    renderNotFound()
    expect(screen.getByRole('heading', { level: 1, name: /not found/i })).toBeInTheDocument()
  })

  it('links back to the dashboard', async () => {
    const user = userEvent.setup()
    renderNotFound()
    const link = screen.getByRole('link', { name: /back to dashboard/i })
    expect(link).toHaveAttribute('href', '/')
    await user.click(link)
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeInTheDocument()
  })
})
