// @vitest-environment node
import { print } from 'graphql'
import { describe, expect, it } from 'vitest'
import {
  DeleteTaskDocument,
  TaskFieldsFragmentDoc,
  TasksDocument,
} from '../../src/graphql/generated/graphql.js'
import { findAllowedOperation } from './allowlist.js'

describe('findAllowedOperation', () => {
  it('accepts the exact text graphql-request sends for an app operation', () => {
    expect(findAllowedOperation(print(TasksDocument))).not.toBeNull()
  })

  it('ignores formatting differences', () => {
    const compact = print(DeleteTaskDocument).replace(/\s+/g, ' ')
    expect(findAllowedOperation(`  # comment\n${compact}`)).not.toBeNull()
  })

  it('rejects introspection', () => {
    expect(findAllowedOperation('{ __schema { types { name } } }')).toBeNull()
  })

  it('rejects aliased batches of an allowed mutation', () => {
    const batch = `mutation DeleteTask($input: DeleteTaskInput!) {
      a: deleteTask(input: $input) { id }
      b: deleteTask(input: $input) { id }
    }`
    expect(findAllowedOperation(batch)).toBeNull()
  })

  it('rejects an app operation with extra fields selected', () => {
    const widened = print(DeleteTaskDocument).replace('id', 'id name')
    expect(findAllowedOperation(widened)).toBeNull()
  })

  it('rejects syntax errors', () => {
    expect(findAllowedOperation('query {')).toBeNull()
  })

  it('rejects documents past the token limit without throwing', () => {
    expect(findAllowedOperation(`{ ${'a '.repeat(5_000)}}`)).toBeNull()
  })

  it('reports the type and name of the matched operation', () => {
    expect(findAllowedOperation(print(TasksDocument))).toMatchObject({
      type: 'query',
      name: 'Tasks',
    })
    expect(findAllowedOperation(print(DeleteTaskDocument))).toMatchObject({
      type: 'mutation',
      name: 'DeleteTask',
    })
  })

  it('returns the canonical app document, whatever formatting the caller used', () => {
    const compact = print(DeleteTaskDocument).replace(/\s+/g, ' ')
    expect(findAllowedOperation(`# comment\n${compact}`)?.document).toBe(
      print(DeleteTaskDocument),
    )
  })

  it('rejects a fragment-only document, which is not executable', () => {
    expect(findAllowedOperation(print(TaskFieldsFragmentDoc))).toBeNull()
  })
})
