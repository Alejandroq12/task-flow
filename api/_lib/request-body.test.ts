// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parseGraphqlRequestBody } from './request-body.js'

describe('parseGraphqlRequestBody', () => {
  it('keeps query, variables and operationName', () => {
    const body = JSON.stringify({
      query: 'query Users { users { id } }',
      variables: { a: 1 },
      operationName: 'Users',
    })
    expect(parseGraphqlRequestBody(body)).toEqual({
      query: 'query Users { users { id } }',
      variables: { a: 1 },
      operationName: 'Users',
    })
  })

  it('drops extensions and unknown keys', () => {
    const body = JSON.stringify({ query: '{ a }', extensions: { persistedQuery: {} }, extra: 1 })
    expect(parseGraphqlRequestBody(body)).toEqual({ query: '{ a }' })
  })

  it('treats null variables and operationName as absent', () => {
    const body = JSON.stringify({ query: '{ a }', variables: null, operationName: null })
    expect(parseGraphqlRequestBody(body)).toEqual({ query: '{ a }' })
  })

  it.each([
    ['invalid JSON', '{'],
    ['a batched array', JSON.stringify([{ query: '{ a }' }])],
    ['a missing query', JSON.stringify({ variables: {} })],
    ['a non-string query', JSON.stringify({ query: 42 })],
    ['array variables', JSON.stringify({ query: '{ a }', variables: [] })],
    ['a non-string operationName', JSON.stringify({ query: '{ a }', operationName: 1 })],
    ['a JSON primitive', '"query"'],
  ])('rejects %s', (_label, body) => {
    expect(parseGraphqlRequestBody(body)).toBeNull()
  })
})
