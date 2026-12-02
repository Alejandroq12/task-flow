const LEGACY_DICEBEAR = /^https:\/\/avatars\.dicebear\.com\/api\/([^/]+)\/(.+)\.svg$/

export const avatarSrc = (avatar: string | null | undefined) => {
  // A blank URL is not nullish, so `avatarSrc(...) ?? fallback` would keep it
  // and render a broken <img src="">. Treat it like a missing avatar.
  if (!avatar?.trim()) return undefined
  return avatar.replace(LEGACY_DICEBEAR, 'https://api.dicebear.com/9.x/$1/svg?seed=$2')
}
