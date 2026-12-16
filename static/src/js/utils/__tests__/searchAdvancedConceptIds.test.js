import searchAdvancedConceptIds from '../searchAdvancedConceptIds'
import errorLogger from '../errorLogger'
import { getApplicationConfig } from '../../../../../sharedUtils/getConfig'

vi.mock('@sharedUtils/getConfig', () => ({
  getApplicationConfig: vi.fn(() => ({
    cmrHost: 'http://localhost:4000',
    env: 'production'
  }))
}))

vi.mock('../errorLogger')

beforeEach(() => {
  vi.clearAllMocks()
  getApplicationConfig.mockReturnValue({
    cmrHost: 'http://localhost:4000',
    env: 'production'
  })
})

const mockFetchResponse = (hits, ids) => Promise.resolve({
  ok: true,
  status: 200,
  headers: new Headers({ 'cmr-hits': String(hits) }),
  json: () => Promise.resolve({
    feed: {
      entry: ids.map((id) => ({ id }))
    }
  })
})

describe('when the query parses and CMR responds successfully', () => {
  test('POSTs the parsed condition with paging params and the plain JSON Accept header', async () => {
    global.fetch = vi.fn(() => mockFetchResponse(0, []))

    await searchAdvancedConceptIds('short_name = "ABC"', 'edl-token-value', {
      pageNum: 2,
      pageSize: 25
    })

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/search/collections?page_num=2&page_size=25', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Client-Id': 'eed-mmt-production',
        Authorization: 'Bearer edl-token-value'
      },
      body: JSON.stringify({ condition: { short_name: 'ABC' } })
    })
  })

  test('POSTs the sort_key param when a sortKey is given', async () => {
    global.fetch = vi.fn(() => mockFetchResponse(0, []))

    await searchAdvancedConceptIds('short_name = "ABC"', null, {
      pageNum: 1,
      pageSize: 25,
      sortKey: '-short_name'
    })

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:4000/search/collections?page_num=1&page_size=25&sort_key=-short_name',
      expect.anything()
    )
  })

  test('returns the total count and this page\'s concept IDs in CMR\'s order', async () => {
    global.fetch = vi.fn(() => mockFetchResponse(123, ['C1-TESTPROV', 'C2-TESTPROV']))

    const result = await searchAdvancedConceptIds('provider = "TESTPROV"', 'edl-token-value', {
      pageNum: 1,
      pageSize: 2
    })

    expect(result).toEqual({
      count: 123,
      conceptIds: ['C1-TESTPROV', 'C2-TESTPROV']
    })
  })

  test('returns an empty conceptIds array when CMR omits the feed entries', async () => {
    global.fetch = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers({ 'cmr-hits': '0' }),
      json: () => Promise.resolve({ feed: {} })
    }))

    const result = await searchAdvancedConceptIds('short_name = "ABC"', null, {
      pageNum: 1,
      pageSize: 25
    })

    expect(result).toEqual({
      count: 0,
      conceptIds: []
    })
  })
})

describe('when CMR\'s ok response body is malformed', () => {
  test('logs the error and returns null when the response body is not valid JSON', async () => {
    global.fetch = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers({ 'cmr-hits': '1' }),
      json: () => Promise.reject(new Error('not json'))
    }))

    const result = await searchAdvancedConceptIds('short_name = "ABC"', null, {
      pageNum: 1,
      pageSize: 25
    })

    expect(result).toBeNull()
    expect(errorLogger).toHaveBeenCalledTimes(1)
    expect(errorLogger).toHaveBeenCalledWith(expect.any(Error), 'searchAdvancedConceptIds: fetchCollectionSearch')
  })
})

describe('when the query text does not parse', () => {
  test('throws instead of calling CMR', async () => {
    global.fetch = vi.fn()

    await expect(
      searchAdvancedConceptIds('not_a_field = "A"', null, {
        pageNum: 1,
        pageSize: 25
      })
    ).rejects.toThrow(/Unknown field/)

    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('when the request to CMR fails', () => {
  test('logs the error and returns null on a network error', async () => {
    global.fetch = vi.fn(() => Promise.reject(new Error('network down')))

    const result = await searchAdvancedConceptIds('short_name = "ABC"', null, {
      pageNum: 1,
      pageSize: 25
    })

    expect(result).toBeNull()
    expect(errorLogger).toHaveBeenCalledTimes(1)
    expect(errorLogger).toHaveBeenCalledWith(expect.any(Error), 'searchAdvancedConceptIds: fetchCollectionSearch')
  })
})

describe('when CMR rejects the query with a non-ok response', () => {
  test('throws CMR\'s own validation message when the response body has one', async () => {
    global.fetch = vi.fn(() => Promise.resolve({
      ok: false,
      status: 400,
      json: () => Promise.resolve({
        errors: ['parameter [temporal] is invalid: temporal date range is invalid']
      })
    }))

    await expect(
      searchAdvancedConceptIds('temporal.start_date = "2020-01-01T00:00:00Z"', null, {
        pageNum: 1,
        pageSize: 25
      })
    ).rejects.toThrow('parameter [temporal] is invalid: temporal date range is invalid')

    expect(errorLogger).toHaveBeenCalledTimes(1)
    expect(errorLogger).toHaveBeenCalledWith(expect.any(Error), 'searchAdvancedConceptIds: fetchCollectionSearch')
  })

  test('joins multiple CMR validation messages into one error', async () => {
    global.fetch = vi.fn(() => Promise.resolve({
      ok: false,
      status: 400,
      json: () => Promise.resolve({
        errors: ['first problem', 'second problem']
      })
    }))

    await expect(
      searchAdvancedConceptIds('short_name = "ABC"', null, {
        pageNum: 1,
        pageSize: 25
      })
    ).rejects.toThrow('first problem second problem')
  })

  test('falls back to a generic message when the response body has no errors', async () => {
    global.fetch = vi.fn(() => Promise.resolve({
      ok: false,
      status: 500,
      json: () => Promise.reject(new Error('not json'))
    }))

    await expect(
      searchAdvancedConceptIds('short_name = "ABC"', null, {
        pageNum: 1,
        pageSize: 25
      })
    ).rejects.toThrow('CMR returned 500 while searching collections')

    expect(errorLogger).toHaveBeenCalledTimes(1)
  })
})
