import toCmrSortKey from '../toCmrSortKey'

describe('when given a known UI sort key', () => {
  test('translates camelCase to snake_case for each known field', () => {
    expect(toCmrSortKey('-entryTitle')).toBe('entry_title')
    expect(toCmrSortKey('-provider')).toBe('provider')
    expect(toCmrSortKey('-revisionDate')).toBe('revision_date')
  })

  test('inverts a leading - (UI ascending) to a bare CMR key (CMR ascending)', () => {
    expect(toCmrSortKey('-shortName')).toBe('short_name')
  })

  test('inverts no leading - (UI descending) to a leading - CMR key (CMR descending)', () => {
    expect(toCmrSortKey('shortName')).toBe('-short_name')
  })
})

describe('when given an unknown or missing UI sort key', () => {
  test('returns undefined for an unrecognized key', () => {
    expect(toCmrSortKey('bogusKey')).toBeUndefined()
  })

  test('returns undefined for null', () => {
    expect(toCmrSortKey(null)).toBeUndefined()
  })

  test('returns undefined for an empty string', () => {
    expect(toCmrSortKey('')).toBeUndefined()
  })

  test('returns undefined for an inherited Object.prototype property name instead of that property\'s value', () => {
    expect(toCmrSortKey('toString')).toBeUndefined()
    expect(toCmrSortKey('constructor')).toBeUndefined()
    expect(toCmrSortKey('hasOwnProperty')).toBeUndefined()
  })
})
