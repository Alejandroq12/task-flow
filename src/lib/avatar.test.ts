import { describe, expect, it } from 'vitest'
import { avatarSrc } from '@/lib/avatar'

describe('avatarSrc', () => {
  it('rewrites retired DiceBear URLs to the current API', () => {
    expect(avatarSrc('https://avatars.dicebear.com/api/initials/jane.svg')).toBe(
      'https://api.dicebear.com/9.x/initials/svg?seed=jane',
    )
  })

  it('keeps everything after the style as the seed', () => {
    expect(avatarSrc('https://avatars.dicebear.com/api/bottts/jane-doe.42.svg')).toBe(
      'https://api.dicebear.com/9.x/bottts/svg?seed=jane-doe.42',
    )
  })

  it('leaves other URLs untouched', () => {
    const current = 'https://api.dicebear.com/9.x/initials/svg?seed=jane'
    expect(avatarSrc(current)).toBe(current)
    expect(avatarSrc('https://example.com/me.png')).toBe('https://example.com/me.png')
  })

  it('does not rewrite legacy-looking URLs on another host or scheme', () => {
    expect(avatarSrc('http://avatars.dicebear.com/api/initials/jane.svg')).toBe(
      'http://avatars.dicebear.com/api/initials/jane.svg',
    )
    expect(avatarSrc('https://evil.test/https://avatars.dicebear.com/api/x/y.svg')).toBe(
      'https://evil.test/https://avatars.dicebear.com/api/x/y.svg',
    )
  })

  it('passes missing avatars through', () => {
    expect(avatarSrc(null)).toBeUndefined()
    expect(avatarSrc(undefined)).toBeUndefined()
    expect(avatarSrc('')).toBe('')
  })
})
