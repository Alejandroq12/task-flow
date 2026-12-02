// @vitest-environment node
import { type DocumentNode, print } from 'graphql'
import { describe, expect, it } from 'vitest'
import * as generated from '../../src/graphql/generated/graphql.js'
import {
  DeleteTaskDocument,
  TaskFieldsFragmentDoc,
  TasksDocument,
} from '../../src/graphql/generated/graphql.js'
import { findAllowedOperation } from './allowlist.js'

describe('findAllowedOperation', () => {
  it('allowlists every operation document codegen emits', () => {
    // A codegen setting that changed the document shape (documentMode:
    // 'string', say) would silently empty the allowlist and break every call.
    const documents = Object.entries(generated).filter(([name]) => name.endsWith('Document'))
    expect(documents.length).toBeGreaterThan(0)
    for (const [name, document] of documents) {
      expect(findAllowedOperation(print(document as DocumentNode)), name).not.toBeNull()
    }
  })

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

  it('rejects an app document with a second operation appended', () => {
    const smuggled = `${print(TasksDocument)}\nquery Introspect { __schema { types { name } } }`
    expect(findAllowedOperation(smuggled)).toBeNull()
  })

  it('rejects an app operation under another name', () => {
    const renamed = print(DeleteTaskDocument).replace('mutation DeleteTask', 'mutation Wipe')
    expect(findAllowedOperation(renamed)).toBeNull()
  })

  it('rejects an app operation with a directive added', () => {
    const directed = print(DeleteTaskDocument).replace(
      'deleteTask(input: $input)',
      'deleteTask(input: $input) @include(if: true)',
    )
    expect(directed).not.toBe(print(DeleteTaskDocument))
    expect(findAllowedOperation(directed)).toBeNull()
  })

  it('rejects an empty query', () => {
    expect(findAllowedOperation('')).toBeNull()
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
