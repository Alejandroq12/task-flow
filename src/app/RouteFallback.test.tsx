import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { RouteFallback } from '@/app/RouteFallback'

describe('RouteFallback', () => {
  it('announces that the page is loading', () => {
    render(<RouteFallback />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading page…')
  })
})
