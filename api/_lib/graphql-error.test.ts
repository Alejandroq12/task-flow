// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { graphqlError } from './graphql-error.js'

describe('graphqlError', () => {
  it('answers in GraphQL error shape with the given status', async () => {
    const response = graphqlError('Request body is too large.', 413)
    expect(response.status).toBe(413)
    expect(response.headers.get('content-type')).toMatch(/^application\/json/)
    expect(await response.json()).toEqual({ errors: [{ message: 'Request body is too large.' }] })
  })

  it('is never cacheable', () => {
    expect(graphqlError('nope', 403).headers.get('cache-control')).toBe('no-store')
  })

  it('adds extra headers alongside its own', () => {
    const response = graphqlError('Only POST is supported.', 405, { allow: 'POST' })
    expect(response.headers.get('allow')).toBe('POST')
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('does not let extra headers make the response cacheable', () => {
    const response = graphqlError('Slow down.', 429, { 'cache-control': 'max-age=60' })
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
