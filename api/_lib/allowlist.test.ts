// @vitest-environment node
import { print } from 'graphql'
import { describe, expect, it } from 'vitest'
import { DeleteTaskDocument, TasksDocument } from '../../src/graphql/generated/graphql.js'
import { isAllowedQuery } from './allowlist.js'

describe('isAllowedQuery', () => {
  it('accepts the exact text graphql-request sends for an app operation', () => {
    expect(isAllowedQuery(print(TasksDocument))).toBe(true)
  })

  it('ignores formatting differences', () => {
    const compact = print(DeleteTaskDocument).replace(/\s+/g, ' ')
    expect(isAllowedQuery(`  # comment\n${compact}`)).toBe(true)
  })

  it('rejects introspection', () => {
    expect(isAllowedQuery('{ __schema { types { name } } }')).toBe(false)
  })

  it('rejects aliased batches of an allowed mutation', () => {
    const batch = `mutation DeleteTask($input: DeleteTaskInput!) {
      a: deleteTask(input: $input) { id }
      b: deleteTask(input: $input) { id }
    }`
    expect(isAllowedQuery(batch)).toBe(false)
  })

  it('rejects an app operation with extra fields selected', () => {
    const widened = print(DeleteTaskDocument).replace('id', 'id name')
    expect(isAllowedQuery(widened)).toBe(false)
  })

  it('rejects syntax errors', () => {
    expect(isAllowedQuery('query {')).toBe(false)
  })

  it('rejects documents past the token limit without throwing', () => {
    expect(isAllowedQuery(`{ ${'a '.repeat(5_000)}}`)).toBe(false)
  })
})
