import getTemplate from '../getTemplate'
import errorLogger from '../errorLogger'

vi.mock('../errorLogger')

describe('getTemplate', () => {
  describe('when getTemplate results in a success', () => {
    test('return a success response', async () => {
      global.fetch = vi.fn(() => Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          templateName: 'Mock Template'
        })
      }))

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'
      const id = 'Mock Id'

      const response = await getTemplate(providerId, token, id)

      expect(response).toEqual({
        response: {
          templateName: 'Mock Template'
        }
      })

      expect(fetch).toHaveBeenCalledTimes(1)
    })
  })

  describe('when getTemplate returns a 404', () => {
    test('returns a "not found" error and logs it', async () => {
      global.fetch = vi.fn(() => Promise.resolve({
        ok: false,
        status: 404
      }))

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'
      const id = 'Mock Id'

      const response = await getTemplate(providerId, token, id)

      expect(response).toEqual({
        error: 'This template could not be found. It may have been deleted.'
      })

      expect(errorLogger).toHaveBeenCalledTimes(1)
      expect(errorLogger).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'HTTP error, status 404' }),
        'getTemplate: getTemplate',
        'This template could not be found. It may have been deleted.'
      )
    })
  })

  describe('when getTemplate returns a 401', () => {
    test('returns a permissions error and logs it', async () => {
      global.fetch = vi.fn(() => Promise.resolve({
        ok: false,
        status: 401
      }))

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'
      const id = 'Mock Id'

      const response = await getTemplate(providerId, token, id)

      expect(response).toEqual({
        error: 'You do not have permission to view this template.'
      })

      expect(errorLogger).toHaveBeenCalledTimes(1)
      expect(errorLogger).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'HTTP error, status 401' }),
        'getTemplate: getTemplate',
        'You do not have permission to view this template.'
      )
    })
  })

  describe('when getTemplate results in a failure', () => {
    test('return an error and logs it', async () => {
      const fetchError = new Error('Templates are down')
      global.fetch = vi.fn(() => Promise.reject(fetchError))

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'
      const id = 'Mock Id'

      const response = await getTemplate(providerId, token, id)

      expect(response).toEqual({ error: 'An error occurred while retrieving the template.' })
      expect(fetch).toHaveBeenCalledTimes(1)

      expect(errorLogger).toHaveBeenCalledTimes(1)
      expect(errorLogger).toHaveBeenCalledWith(
        fetchError,
        'getTemplate: getTemplate',
        'An error occurred while retrieving the template.'
      )
    })
  })
})
