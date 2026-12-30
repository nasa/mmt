import { getApplicationConfig } from '../../../../sharedUtils/getConfig'
import gkrResponse from '../__mocks__/gkrKeywordRecommendationsResponse'
import gkrKeywordRecommendations from '../handler'

vi.mock('../../../../sharedUtils/getConfig', async (importOriginal) => {
  const actual = await importOriginal()

  return {
    ...actual,
    getApplicationConfig: vi.fn(() => ({
      ...actual.getApplicationConfig(),
      gkrEnabled: true
    }))
  }
})

describe('gkrKeywordRecommendations', () => {
  test('returns a gkr response given a query', async () => {
    const { defaultResponseHeaders } = getApplicationConfig()

    global.fetch = vi.fn(() => Promise.resolve({
      headers: defaultResponseHeaders,
      ok: true,
      json: () => Promise.resolve(gkrResponse)
    }))

    const body = { description: 'cloud cover and the ozone' }
    const event = { body }
    const response = await gkrKeywordRecommendations(event)
    const json = JSON.parse(await response.body)

    const { statusCode } = response
    const {
      uuid, description, recommendations
    } = json
    expect(statusCode).toEqual(200)
    expect(uuid).toEqual('b0b399d7-abaf-4bd7-b2bf-5484605ffd97')
    expect(description).toEqual('cloud cover and the ozone')
    expect(recommendations.length).toEqual(8)
  })

  test('responds correctly on error', async () => {
    global.fetch = vi.fn(() => Promise.reject(new Error('sensitive exception')))

    const consoleMock = vi.spyOn(console, 'error').mockImplementation(() => vi.fn())

    const body = { description: 'cloud cover and the ozone' }
    const event = { body }
    const response = await gkrKeywordRecommendations(event)
    const {
      statusCode
    } = response
    expect(statusCode).toEqual(500)
    expect(JSON.parse(await response.body)).toEqual({
      error: 'Unable to retrieve keyword recommendations'
    })

    expect(consoleMock).toBeCalledTimes(1)
    expect(consoleMock).toBeCalledWith(`Error retrieving gkr recommended keywords, request=${JSON.stringify(body)} error=Error: sensitive exception`)

    expect(response.statusCode).toBe(500)
  })

  test('does not forward an upstream error response as a success', async () => {
    global.fetch = vi.fn(() => Promise.resolve({
      ok: false,
      status: 503,
      json: () => Promise.resolve({ error: 'sensitive upstream details' })
    }))

    vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await gkrKeywordRecommendations({ body: '{}' })

    expect(response.statusCode).toBe(502)
    expect(JSON.parse(response.body)).toEqual({ error: 'Unable to retrieve keyword recommendations' })
  })

  describe('when GKR is disabled by feature toggle', () => {
    test('returns a 503 without calling the upstream service', async () => {
      getApplicationConfig.mockReturnValueOnce({
        gkrEnabled: false,
        defaultResponseHeaders: {}
      })

      global.fetch = vi.fn()

      const response = await gkrKeywordRecommendations({ body: '{}' })

      expect(response.statusCode).toBe(503)
      expect(global.fetch).not.toHaveBeenCalled()
    })
  })
})
