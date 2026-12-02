import { describe, expect, it } from 'vitest'
import {
  countActiveFilters,
  FILTER_PARAM_KEYS,
  filterInputFromParams,
  hasActiveFilters,
  parseDueParam,
  parseEstimateParam,
  parseOwnerParam,
  parseSortParam,
  parseStatusParam,
  parseTagsParam,
} from '@/features/tasks/filter-params'
import { POINT_ESTIMATES, STATUS_COLUMNS, TASK_TAGS } from '@/features/tasks/task-display'

const params = (query: string) => new URLSearchParams(query)

describe('parseStatusParam', () => {
  it('accepts a known status', () => {
    expect(parseStatusParam(params('status=IN_PROGRESS'))).toBe('IN_PROGRESS')
  })

  it('rejects unknown or missing values', () => {
    expect(parseStatusParam(params('status=in_progress'))).toBeNull()
    expect(parseStatusParam(params(''))).toBeNull()
  })
})

describe('parseEstimateParam', () => {
  it('accepts a known estimate', () => {
    expect(parseEstimateParam(params('estimate=EIGHT'))).toBe('EIGHT')
  })

  it('rejects unknown values', () => {
    expect(parseEstimateParam(params('estimate=8'))).toBeNull()
  })
})

describe('parseTagsParam', () => {
  it('returns an empty list when the param is missing', () => {
    expect(parseTagsParam(params(''))).toEqual([])
  })

  it('drops unknown, padded-out and duplicated tags', () => {
    expect(parseTagsParam(params('tags=REACT,%20IOS,NOPE,REACT,'))).toEqual(['REACT', 'IOS'])
  })

  it('keeps the order the URL lists them in', () => {
    expect(parseTagsParam(params('tags=RAILS,IOS,NODE_JS'))).toEqual(['RAILS', 'IOS', 'NODE_JS'])
  })

  it('matches tag names case-sensitively', () => {
    expect(parseTagsParam(params('tags=react,Ios'))).toEqual([])
  })

  it('returns an empty list for separators only', () => {
    expect(parseTagsParam(params('tags=,,%20,'))).toEqual([])
  })
})

describe('parseOwnerParam', () => {
  it('trims the id', () => {
    expect(parseOwnerParam(params('owner=%20abc%20'))).toBe('abc')
  })

  it('treats a blank owner as absent', () => {
    expect(parseOwnerParam(params('owner='))).toBeNull()
    expect(parseOwnerParam(params('owner=%20'))).toBeNull()
  })
})

describe('parseDueParam', () => {
  it('accepts a real calendar day', () => {
    expect(parseDueParam(params('due=2026-02-28'))).toBe('2026-02-28')
  })

  it('rejects impossible days and other formats', () => {
    expect(parseDueParam(params('due=2026-02-30'))).toBeNull()
    expect(parseDueParam(params('due=2026-2-3'))).toBeNull()
    expect(parseDueParam(params('due=tomorrow'))).toBeNull()
  })

  it('follows leap-year rules for 29 February', () => {
    expect(parseDueParam(params('due=2028-02-29'))).toBe('2028-02-29')
    expect(parseDueParam(params('due=2026-02-29'))).toBeNull()
    expect(parseDueParam(params('due=2100-02-29'))).toBeNull()
  })

  it('rejects out-of-range months and days', () => {
    expect(parseDueParam(params('due=2026-13-01'))).toBeNull()
    expect(parseDueParam(params('due=2026-00-10'))).toBeNull()
    expect(parseDueParam(params('due=2026-04-31'))).toBeNull()
    expect(parseDueParam(params('due=2026-04-00'))).toBeNull()
  })

  it('rejects full timestamps and padded days', () => {
    expect(parseDueParam(params('due=2026-08-06T12:00:00Z'))).toBeNull()
    expect(parseDueParam(params('due=%202026-08-06'))).toBeNull()
    expect(parseDueParam(params('due='))).toBeNull()
  })
})

describe('parseSortParam', () => {
  it.each(['due', 'name', 'points', 'newest'])('accepts the %s order', (sort) => {
    expect(parseSortParam(params(`sort=${sort}`))).toBe(sort)
  })

  it('falls back to board order for missing, unknown or differently cased values', () => {
    expect(parseSortParam(params(''))).toBeNull()
    expect(parseSortParam(params('sort='))).toBeNull()
    expect(parseSortParam(params('sort=priority'))).toBeNull()
    expect(parseSortParam(params('sort=Name'))).toBeNull()
  })

  it('is not a filter: it neither narrows the query nor gets cleared with filters', () => {
    expect(hasActiveFilters(params('sort=name'))).toBe(false)
    expect(filterInputFromParams(params('sort=name'))).toEqual({})
    expect(FILTER_PARAM_KEYS).not.toContain('sort')
  })
})

describe('filterInputFromParams', () => {
  it('returns an empty input without filters', () => {
    expect(filterInputFromParams(params(''))).toEqual({})
  })

  it('maps every supported param to the API input', () => {
    expect(
      filterInputFromParams(
        params('q=%20slack%20&status=TODO&estimate=TWO&tags=IOS&due=2026-08-06&owner=u1'),
      ),
    ).toEqual({
      name: 'slack',
      status: 'TODO',
      pointEstimate: 'TWO',
      tags: ['IOS'],
      dueDate: '2026-08-06T12:00:00.000Z',
      ownerId: 'u1',
    })
  })

  it('skips values the API would reject', () => {
    expect(filterInputFromParams(params('q=%20&status=NOPE&tags=NOPE&due=soon'))).toEqual({})
  })

  it('keeps the inner spacing of a search term', () => {
    expect(filterInputFromParams(params('q=%20design%20%20review%20')).name).toBe('design  review')
  })

  it('reads the first value of a repeated param', () => {
    expect(filterInputFromParams(params('status=DONE&status=TODO&q=a&q=b'))).toEqual({
      status: 'DONE',
      name: 'a',
    })
  })
})

describe('countActiveFilters', () => {
  it('is zero without params', () => {
    expect(countActiveFilters(params(''))).toBe(0)
  })

  it('counts each filter that narrows the query once', () => {
    expect(
      countActiveFilters(
        params('q=slack&status=TODO&estimate=TWO&tags=IOS,REACT&due=2026-08-06&owner=user-1'),
      ),
    ).toBe(6)
  })

  it('skips ignored values, the sort order and unrelated params', () => {
    expect(countActiveFilters(params('q=%20&status=NOPE&tags=IOS&sort=name&layout=grid'))).toBe(1)
  })
})

describe('hasActiveFilters', () => {
  it('is false without params', () => {
    expect(hasActiveFilters(params(''))).toBe(false)
  })

  it('ignores params that do not narrow the query', () => {
    expect(hasActiveFilters(params('q=%20%20&status=NOPE&layout=grid'))).toBe(false)
  })

  it('is true when any valid filter is set', () => {
    expect(hasActiveFilters(params('estimate=ONE'))).toBe(true)
  })
})

describe('FILTER_PARAM_KEYS', () => {
  const singleFilters = [
    'q=slack',
    'status=DONE',
    'estimate=FOUR',
    'tags=IOS',
    'due=2026-08-06',
    'owner=u1',
  ]

  it.each(singleFilters)('%s narrows the query on its own', (query) => {
    expect(hasActiveFilters(params(query))).toBe(true)
  })

  it('lists every param the parser reads, so clearing them removes all filters', () => {
    const all = params(singleFilters.join('&'))
    for (const key of FILTER_PARAM_KEYS) all.delete(key)
    expect(hasActiveFilters(all)).toBe(false)
    expect(all.toString()).toBe('')
  })
})

describe('picker values', () => {
  it.each(STATUS_COLUMNS.map((column) => column.status))('accepts status %s', (status) => {
    expect(parseStatusParam(params(`status=${status}`))).toBe(status)
  })

  it.each(POINT_ESTIMATES)('accepts estimate %s', (estimate) => {
    expect(parseEstimateParam(params(`estimate=${estimate}`))).toBe(estimate)
  })

  it('accepts every tag together', () => {
    expect(parseTagsParam(params(`tags=${TASK_TAGS.join(',')}`))).toEqual(TASK_TAGS)
  })
})
