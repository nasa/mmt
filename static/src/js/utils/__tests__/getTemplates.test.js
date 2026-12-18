import getTemplates from '../getTemplates'
import errorLogger from '../errorLogger'

vi.mock('../errorLogger')

describe('getTemplates', () => {
  describe('when getTemplates results in a success', () => {
    test('returns a  success response', async () => {
      global.fetch = vi.fn(() => Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          id: 'mockId',
          templateName: 'mock name'
        })
      }))

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'

      const response = await getTemplates(providerId, token)

      expect(response).toEqual({
        response: {
          id: 'mockId',
          templateName: 'mock name'
        }
      })

      expect(fetch).toHaveBeenCalledTimes(1)
    })
  })

  describe('when getTemplates returns a non-ok status', () => {
    test('returns an error and logs it', async () => {
      global.fetch = vi.fn(() => Promise.resolve({
        ok: false,
        status: 500
      }))

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'

      const response = await getTemplates(providerId, token)

      expect(response).toEqual({ error: 'An error occurred while retrieving the templates.' })

      expect(errorLogger).toHaveBeenCalledTimes(1)
      expect(errorLogger).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'HTTP error, status 500' }),
        'getTemplates: getTemplates',
        'An error occurred while retrieving the templates.'
      )
    })
  })

  describe('when getTemplates results in a failure', () => {
    test('return an error and logs it', async () => {
      const fetchError = new Error('Templates are down')
      global.fetch = vi.fn(() => Promise.reject(fetchError))

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'

      const response = await getTemplates(providerId, token)

      expect(response).toEqual({ error: 'An error occurred while retrieving the templates.' })
      expect(fetch).toHaveBeenCalledTimes(1)

      expect(errorLogger).toHaveBeenCalledTimes(1)
      expect(errorLogger).toHaveBeenCalledWith(
        fetchError,
        'getTemplates: getTemplates',
        'An error occurred while retrieving the templates.'
      )
    })
  })
})
