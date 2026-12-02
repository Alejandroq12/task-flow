import { describe, expect, it } from 'vitest'
import { avatarSrc } from '@/lib/avatar'

describe('avatarSrc', () => {
  it.each([null, undefined, '', '   '])('returns undefined for a missing avatar (%j)', (avatar) => {
    expect(avatarSrc(avatar)).toBeUndefined()
  })

  it('rewrites a legacy DiceBear URL to the v9 API', () => {
    expect(avatarSrc('https://avatars.dicebear.com/api/initials/jq.svg')).toBe(
      'https://api.dicebear.com/9.x/initials/svg?seed=jq',
    )
  })

  it('trims whitespace around the URL before rewriting it', () => {
    expect(avatarSrc('  https://avatars.dicebear.com/api/initials/jq.svg\n')).toBe(
      'https://api.dicebear.com/9.x/initials/svg?seed=jq',
    )
  })

  it('drops v4-only options from a legacy DiceBear URL', () => {
    expect(avatarSrc('https://avatars.dicebear.com/api/bottts/abc.svg?colorful=1')).toBe(
      'https://api.dicebear.com/9.x/bottts/svg?seed=abc',
    )
  })

  it('keeps an encoded seed intact', () => {
    expect(avatarSrc('https://avatars.dicebear.com/api/initials/Julio%20Q.svg')).toBe(
      'https://api.dicebear.com/9.x/initials/svg?seed=Julio%20Q',
    )
  })

  it('re-encodes seed characters that mean something else in a query string', () => {
    // A literal `+` would read as a space and `&` would end the seed.
    expect(avatarSrc('https://avatars.dicebear.com/api/initials/a+b&c.svg')).toBe(
      'https://api.dicebear.com/9.x/initials/svg?seed=a%2Bb%26c',
    )
  })

  it('takes a seed with a stray percent sign literally', () => {
    expect(avatarSrc('https://avatars.dicebear.com/api/initials/100%.svg')).toBe(
      'https://api.dicebear.com/9.x/initials/svg?seed=100%25',
    )
  })

  it('keeps everything after the style as the seed', () => {
    expect(avatarSrc('https://avatars.dicebear.com/api/bottts/jane-doe.42.svg')).toBe(
      'https://api.dicebear.com/9.x/bottts/svg?seed=jane-doe.42',
    )
  })

  it('returns any other URL unchanged', () => {
    const current = 'https://api.dicebear.com/9.x/initials/svg?seed=jane'
    expect(avatarSrc(current)).toBe(current)
    const url = 'https://example.com/avatars/me.png'
    expect(avatarSrc(url)).toBe(url)
  })

  it('rewrites a legacy DiceBear URL served over plain http to https', () => {
    expect(avatarSrc('http://avatars.dicebear.com/api/initials/jane.svg')).toBe(
      'https://api.dicebear.com/9.x/initials/svg?seed=jane',
    )
  })

  it('does not rewrite legacy-looking URLs on another host or scheme', () => {
    expect(avatarSrc('ftp://avatars.dicebear.com/api/initials/jane.svg')).toBe(
      'ftp://avatars.dicebear.com/api/initials/jane.svg',
    )
    expect(avatarSrc('https://evil.test/https://avatars.dicebear.com/api/x/y.svg')).toBe(
      'https://evil.test/https://avatars.dicebear.com/api/x/y.svg',
    )
  })
})
