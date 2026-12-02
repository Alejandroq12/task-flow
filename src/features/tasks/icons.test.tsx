import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import * as icons from '@/features/tasks/icons'

describe.each(Object.entries(icons))('%s', (_name, Icon) => {
  it('is hidden from assistive technology', () => {
    const { container } = render(<Icon />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('takes its size and colour from the caller', () => {
    const { container } = render(<Icon className="size-6 text-neutral-2" />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('size-6', 'text-neutral-2')
    const paths = [...(svg?.querySelectorAll('path') ?? [])]
    expect(paths.length).toBeGreaterThan(0)
    // Filled or stroked, every shape paints in the text colour and nothing else.
    for (const path of paths) {
      const paints = [path.getAttribute('fill'), path.getAttribute('stroke')]
      expect(paints).toContain('currentColor')
      expect(paints.filter((paint) => paint !== null && paint !== 'currentColor')).toEqual([])
    }
  })
})
