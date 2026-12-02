import { useState } from 'react'
import placeholderUrl from '@/assets/avatar.png'
import { avatarSrc } from '@/lib/avatar'

interface AssigneeAvatarProps {
  /** The assignee's avatar URL as the API returns it, if any. */
  avatar: string | null | undefined
  alt: string
}

/**
 * A task assignee's round avatar. Falls back to the placeholder when there is
 * no avatar or its URL fails to load, and defers loading until the image is
 * near the viewport, since long boards render many of them off-screen.
 */
export function AssigneeAvatar({ avatar, alt }: AssigneeAvatarProps) {
  const src = avatarSrc(avatar)
  // Remember which URL failed, so a new avatar URL gets its own chance to load.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  return (
    <img
      className="size-8 shrink-0 rounded-full"
      src={src !== undefined && src !== failedSrc ? src : placeholderUrl}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (src !== undefined) setFailedSrc(src)
      }}
    />
  )
}
