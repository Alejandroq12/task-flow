import { lazy } from 'react'
import { preloadSettings } from '@/app/preload-settings'

/** The Settings page, fetched on first render (or earlier via `preloadSettings`). */
export const LazySettings = lazy(() =>
  preloadSettings().then((module) => ({ default: module.Settings })),
)
