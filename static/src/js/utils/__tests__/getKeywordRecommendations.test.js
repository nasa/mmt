import gkrResponse from '../../../../../serverless/src/gkrKeywordRecommendations/__mocks__/gkrKeywordRecommendationsResponse'
import { getApplicationConfig } from '../../../../../sharedUtils/getConfig'
import getKeywordRecommendations from '../getKeywordRecommendations'

beforeEach(() => {
  vi.clearAllMocks()
})

global.fetch = vi.fn(() => Promise.resolve({
  text: () => Promise.resolve()
}))

describe('getKeywordRecommendation', () => {
  describe('when getKeywordRecommendations is called succesfully', () => {
    test('recommendations are returned', async () => {
      const { defaultResponseHeaders } = getApplicationConfig()
      global.fetch = vi.fn(() => Promise.resolve({
        headers: defaultResponseHeaders,
        ok: true,
        json: () => Promise.resolve(gkrResponse)
      }))

      const response = await getKeywordRecommendations('cloud cover and the ozone')
      const {
        uuid, description, recommendations
      } = response
      expect(uuid).toEqual('b0b399d7-abaf-4bd7-b2bf-5484605ffd97')
      expect(description).toEqual('cloud cover and the ozone')
      expect(recommendations.length).toEqual(8)
      expect(fetch).toHaveBeenCalledTimes(1)
    })
  })

  describe('when gkrKeywordRecommendations call fails', () => {
    test('rejects with a safe message', async () => {
      fetch.mockImplementationOnce(() => Promise.reject(new Error('GKR is down')))
      await expect(getKeywordRecommendations('cloud cover and the ozone')).rejects
        .toThrow('Could not load recommended keywords.')

      expect(fetch).toHaveBeenCalledTimes(1)
    })
  })

  test('rejects an error response without exposing its body', async () => {
    fetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: () => Promise.resolve({ error: 'sensitive upstream details' })
    })

    await expect(getKeywordRecommendations('abstract')).rejects
      .toMatchObject({
        message: 'Could not load recommended keywords. Try again later. If the problem continues, contact support. You can still add keywords manually.'
      })
  })

  test('rejects a malformed success response', async () => {
    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({})
    })

    await expect(getKeywordRecommendations('abstract')).rejects
      .toThrow('Could not load recommended keywords.')
  })
})
