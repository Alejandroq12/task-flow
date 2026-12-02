import {
  dueDateToIso,
  POINT_ESTIMATES,
  STATUS_COLUMNS,
  TASK_TAGS,
} from '@/features/tasks/task-display'
import { TASK_SORTS, type TaskSort } from '@/features/tasks/sort-tasks'
import type { FilterTaskInput, PointEstimate, Status, TaskTag } from '@/graphql/generated/graphql'

/**
 * URL search params that encode the task filters. They are the single source
 * of truth for filtering, so filtered views can be bookmarked and shared.
 * Every parser below is lenient: an unknown or malformed value is ignored
 * rather than sent to the API.
 */
export const FILTER_PARAM_KEYS = ['q', 'status', 'estimate', 'tags', 'due', 'owner'] as const

export type FilterParamKey = (typeof FILTER_PARAM_KEYS)[number]

const STATUSES = new Set<string>(STATUS_COLUMNS.map((column) => column.status))
const ESTIMATES = new Set<string>(POINT_ESTIMATES)
const TAGS = new Set<string>(TASK_TAGS)
const SORTS = new Set<string>(TASK_SORTS)
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const isStatus = (value: string): value is Status => STATUSES.has(value)
const isPointEstimate = (value: string): value is PointEstimate => ESTIMATES.has(value)
const isTaskTag = (value: string): value is TaskTag => TAGS.has(value)
const isTaskSort = (value: string): value is TaskSort => SORTS.has(value)

/**
 * Reads the `due` param as a YYYY-MM-DD calendar day, or null when it is
 * missing, badly formatted or not a real date (e.g. 2026-02-30).
 */
export function parseDueParam(params: URLSearchParams): string | null {
  const due = params.get('due')
  if (due === null || !DAY_PATTERN.test(due)) return null
  const date = new Date(`${due}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().slice(0, 10) === due ? due : null
}

/** Reads the `status` param, or null when it is missing or not a known status. */
export function parseStatusParam(params: URLSearchParams): Status | null {
  const status = params.get('status')
  return status !== null && isStatus(status) ? status : null
}

/** Reads the `estimate` param, or null when it is missing or not a known estimate. */
export function parseEstimateParam(params: URLSearchParams): PointEstimate | null {
  const estimate = params.get('estimate')
  return estimate !== null && isPointEstimate(estimate) ? estimate : null
}

/** Reads the `owner` (creator id) param, or null when it is missing or blank. */
export function parseOwnerParam(params: URLSearchParams): string | null {
  const owner = params.get('owner')?.trim()
  return owner === undefined || owner === '' ? null : owner
}

/**
 * Reads the comma-separated `tags` param, dropping unknown, padded-out or
 * repeated entries so a hand-edited URL never sends duplicates to the API.
 */
export function parseTagsParam(params: URLSearchParams): TaskTag[] {
  const raw = params.get('tags')
  if (raw === null) return []
  const tags = raw
    .split(',')
    .map((tag) => tag.trim())
    .filter(isTaskTag)
  return [...new Set(tags)]
}

/**
 * Reads the `sort` param, or null (board order) when it is missing or unknown.
 * Sorting only reorders results, so it is not a filter: it is absent from
 * FILTER_PARAM_KEYS and survives "Clear filters".
 */
export function parseSortParam(params: URLSearchParams): TaskSort | null {
  const sort = params.get('sort')
  return sort !== null && isTaskSort(sort) ? sort : null
}

export function filterInputFromParams(params: URLSearchParams): FilterTaskInput {
  const input: FilterTaskInput = {}
  const q = params.get('q')
  if (q !== null && q.trim() !== '') input.name = q.trim()
  const status = parseStatusParam(params)
  if (status !== null) input.status = status
  const estimate = parseEstimateParam(params)
  if (estimate !== null) input.pointEstimate = estimate
  const tags = parseTagsParam(params)
  if (tags.length > 0) input.tags = tags
  const due = parseDueParam(params)
  if (due !== null) input.dueDate = dueDateToIso(due)
  const owner = parseOwnerParam(params)
  if (owner !== null) input.ownerId = owner
  return input
}

/**
 * How many filters actually narrow the task query (the tags count as one).
 * Derived from the parsed input so ignored values (whitespace-only search,
 * unknown status, bad dates) are not counted.
 */
export function countActiveFilters(params: URLSearchParams): number {
  return Object.keys(filterInputFromParams(params)).length
}

/**
 * True when the URL narrows the task query, so ignored values do not show
 * "no tasks match your filters" or a pointless "Clear filters" button.
 */
export function hasActiveFilters(params: URLSearchParams): boolean {
  return countActiveFilters(params) > 0
}
