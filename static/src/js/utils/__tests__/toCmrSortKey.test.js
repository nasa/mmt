import toCmrSortKey from '../toCmrSortKey'

describe('when given a known UI sort key', () => {
  test('translates shortName to short_name', () => {
    expect(toCmrSortKey('shortName')).toBe('short_name')
  })

  test('translates entryTitle to entry_title', () => {
    expect(toCmrSortKey('entryTitle')).toBe('entry_title')
  })

  test('translates provider to provider', () => {
    expect(toCmrSortKey('provider')).toBe('provider')
  })

  test('translates revisionDate to revision_date', () => {
    expect(toCmrSortKey('revisionDate')).toBe('revision_date')
  })

  test('preserves a leading - for descending order', () => {
    expect(toCmrSortKey('-shortName')).toBe('-short_name')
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
})
