import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { BellIcon, GridIcon, ListIcon, SearchIcon, UserIcon } from '@/components/ui/icons'

const icons = { BellIcon, GridIcon, ListIcon, SearchIcon, UserIcon }

describe.each(Object.entries(icons))('%s', (_name, Icon) => {
  it('is hidden from assistive technology', () => {
    const { container } = render(<Icon />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('takes its size and colour from the caller', () => {
    const { container } = render(<Icon className="size-6 text-neutral-2" />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('size-6', 'text-neutral-2')
    expect(svg?.querySelector('path')).toHaveAttribute('fill', 'currentColor')
  })
})
