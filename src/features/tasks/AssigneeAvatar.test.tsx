import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import placeholderUrl from '@/assets/avatar.png'
import { AssigneeAvatar } from '@/features/tasks/AssigneeAvatar'

const JANE = 'https://example.com/jane.png'
const SAM = 'https://example.com/sam.png'

describe('AssigneeAvatar', () => {
  it('shows the avatar with its alt text, loaded lazily', () => {
    render(<AssigneeAvatar avatar={JANE} alt="Assigned to Jane Doe" />)
    const img = screen.getByRole('img', { name: 'Assigned to Jane Doe' })
    expect(img).toHaveAttribute('src', JANE)
    expect(img).toHaveAttribute('loading', 'lazy')
  })

  it('uses the placeholder without an avatar', () => {
    render(<AssigneeAvatar avatar={null} alt="Unassigned" />)
    expect(screen.getByRole('img', { name: 'Unassigned' })).toHaveAttribute('src', placeholderUrl)
  })

  it('rewrites avatars on the retired DiceBear host', () => {
    render(<AssigneeAvatar avatar="https://avatars.dicebear.com/api/initials/jd.svg" alt="Jane" />)
    expect(screen.getByRole('img', { name: 'Jane' })).toHaveAttribute(
      'src',
      'https://api.dicebear.com/9.x/initials/svg?seed=jd',
    )
  })

  it('falls back to the placeholder when the avatar fails to load', () => {
    render(<AssigneeAvatar avatar={JANE} alt="Jane" />)
    const img = screen.getByRole('img', { name: 'Jane' })
    fireEvent.error(img)
    expect(img).toHaveAttribute('src', placeholderUrl)
  })

  it('tries a new avatar URL even after an earlier one failed', () => {
    const { rerender } = render(<AssigneeAvatar avatar={JANE} alt="Assignee" />)
    fireEvent.error(screen.getByRole('img', { name: 'Assignee' }))

    rerender(<AssigneeAvatar avatar={SAM} alt="Assignee" />)
    expect(screen.getByRole('img', { name: 'Assignee' })).toHaveAttribute('src', SAM)
  })

  it('stays decorative when given an empty alt', () => {
    render(<AssigneeAvatar avatar={JANE} alt="" />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByRole('presentation')).toHaveAttribute('src', JANE)
  })
})
