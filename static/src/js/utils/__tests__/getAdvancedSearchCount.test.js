import getAdvancedSearchCount from '../getAdvancedSearchCount'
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

const mockFetchResponse = (hits) => Promise.resolve({
  ok: true,
  status: 200,
  headers: new Headers({ 'cmr-hits': String(hits) })
})

describe('when the query parses and CMR responds successfully', () => {
  test('POSTs the parsed condition to /search/collections and returns the cmr-hits count', async () => {
    global.fetch = vi.fn(() => mockFetchResponse(42))

    const count = await getAdvancedSearchCount('short_name = "ABC"')

    expect(count).toBe(42)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/search/collections', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Client-Id': 'eed-mmt-production'
      },
      body: JSON.stringify({ condition: { short_name: 'ABC' } })
    })
  })

  test('returns 0 when CMR omits the cmr-hits header', async () => {
    global.fetch = vi.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers()
    }))

    const count = await getAdvancedSearchCount('short_name = "ABC"')

    expect(count).toBe(0)
  })
})

describe('when a token is provided', () => {
  test('sends it as a Bearer Authorization header outside local dev', async () => {
    global.fetch = vi.fn(() => mockFetchResponse(1))

    await getAdvancedSearchCount('short_name = "ABC"', 'edl-token-value')

    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/search/collections', expect.objectContaining({
      headers: expect.objectContaining({
        Authorization: 'Bearer edl-token-value'
      })
    }))
  })

  test('sends the bare token value in local dev', async () => {
    getApplicationConfig.mockReturnValue({
      cmrHost: 'http://localhost:4000',
      env: 'development'
    })

    global.fetch = vi.fn(() => mockFetchResponse(1))

    await getAdvancedSearchCount('short_name = "ABC"', 'edl-token-value')

    expect(fetch).toHaveBeenCalledWith('http://localhost:4000/search/collections', expect.objectContaining({
      headers: expect.objectContaining({
        Authorization: 'edl-token-value'
      })
    }))
  })
})

describe('when no token is provided', () => {
  test('omits the Authorization header entirely', async () => {
    global.fetch = vi.fn(() => mockFetchResponse(1))

    await getAdvancedSearchCount('short_name = "ABC"')

    const [, options] = fetch.mock.calls[0]
    expect(options.headers).not.toHaveProperty('Authorization')
  })
})

describe('when the query text does not parse', () => {
  test('throws instead of calling CMR', async () => {
    global.fetch = vi.fn()

    await expect(getAdvancedSearchCount('not_a_field = "A"')).rejects.toThrow(/Unknown field/)

    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('when the request to CMR fails', () => {
  test('logs the error and returns null on a network error', async () => {
    global.fetch = vi.fn(() => Promise.reject(new Error('network down')))

    const count = await getAdvancedSearchCount('short_name = "ABC"')

    expect(count).toBeNull()
    expect(errorLogger).toHaveBeenCalledTimes(1)
    expect(errorLogger).toHaveBeenCalledWith(expect.any(Error), 'getAdvancedSearchCount: fetchCollectionCount')
  })

  test('logs the error and returns null on a non-ok response', async () => {
    global.fetch = vi.fn(() => Promise.resolve({
      ok: false,
      status: 500
    }))

    const count = await getAdvancedSearchCount('short_name = "ABC"')

    expect(count).toBeNull()
    expect(errorLogger).toHaveBeenCalledTimes(1)
  })
})
