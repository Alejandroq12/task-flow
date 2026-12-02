/**
 * Downloads the Settings page's code. The browser caches the module, so main.tsx
 * calling this ahead of time makes the later lazy render instant.
 */
export const preloadSettings = () => import('@/features/settings/Settings')
