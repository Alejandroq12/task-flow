import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useDocumentTitle } from '@/app/use-document-title'

beforeEach(() => {
  document.title = 'Task Flow'
})

afterEach(() => {
  document.title = ''
})

describe('useDocumentTitle', () => {
  it('prefixes the app name while mounted', () => {
    renderHook(() => {
      useDocumentTitle('Settings')
    })
    expect(document.title).toBe('Settings · Task Flow')
  })

  it('follows a changing title', () => {
    const { rerender } = renderHook(
      ({ title }: { title: string }) => {
        useDocumentTitle(title)
      },
      { initialProps: { title: 'Settings' } },
    )
    rerender({ title: 'Page not found' })
    expect(document.title).toBe('Page not found · Task Flow')
  })

  it('restores the previous title on unmount', () => {
    const { unmount } = renderHook(() => {
      useDocumentTitle('Settings')
    })
    unmount()
    expect(document.title).toBe('Task Flow')
  })
})
