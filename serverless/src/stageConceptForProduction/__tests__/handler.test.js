import stageConceptForProduction from '../handler'

const validEvent = {
  body: JSON.stringify({
    ShortName: 'Test',
    Version: '1'
  }),
  headers: {
    Authorization: 'Bearer ABC-1'
  },
  pathParameters: {
    conceptType: 'collections',
    providerId: 'MMT_1'
  }
}

const mockProductionResponse = (overrides = {}) => ({
  ok: true,
  status: 200,
  json: () => Promise.resolve({
    recordId: 'prod-record-1'
  }),
  ...overrides
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})

  process.env.STAGING_TARGET_API_HOST = 'https://prod.example.com/prod'
  process.env.STAGING_TARGET_MMT_HOST = 'https://mmt.example.com'
  process.env.STAGING_TARGET_SECRET_API_KEY = 'prod-staging-key'
})

describe('stageConceptForProduction', () => {
  test('forwards the metadata to the staging target and returns a staged concept link', async () => {
    global.fetch = vi.fn(() => Promise.resolve(mockProductionResponse()))

    const response = await stageConceptForProduction(validEvent)

    expect(response.statusCode).toBe(200)
    expect(JSON.parse(response.body)).toEqual({
      stagedConceptLink: 'https://mmt.example.com/collections/staged/prod-record-1'
    })

    expect(global.fetch).toHaveBeenCalledWith(
      'https://prod.example.com/prod/staged/collections',
      expect.objectContaining({
        method: 'PUT',
        headers: expect.objectContaining({ 'Staging-Api-Key': 'prod-staging-key' }),
        body: validEvent.body
      })
    )
  })

  describe('when the conceptType is invalid', () => {
    test('returns a status code 400', async () => {
      const response = await stageConceptForProduction({
        ...validEvent,
        pathParameters: {
          ...validEvent.pathParameters,
          conceptType: 'invalid-type'
        }
      })

      expect(response.statusCode).toBe(400)
    })
  })

  describe('when the request body is missing', () => {
    test('returns a status code 400', async () => {
      const response = await stageConceptForProduction({
        ...validEvent,
        body: undefined
      })

      expect(response.statusCode).toBe(400)
    })
  })

  describe('when the user is not authorized for the provider', () => {
    test('returns a status code 403', async () => {
      const response = await stageConceptForProduction({
        ...validEvent,
        pathParameters: {
          ...validEvent.pathParameters,
          providerId: 'MMT_3'
        }
      })

      expect(response.statusCode).toBe(403)
      expect(JSON.parse(response.body)).toEqual({ code: 'PROVIDER_ACCESS_DENIED' })
    })
  })

  describe('when fetching providers throws an error', () => {
    test('returns a status code 500', async () => {
      const response = await stageConceptForProduction({
        ...validEvent,
        headers: { Authorization: 'Bearer invalid_token' }
      })

      expect(response.statusCode).toBe(500)
      expect(JSON.parse(response.body)).toEqual({
        code: 'PROVIDER_ACCESS_CHECK_FAILED'
      })
    })
  })

  describe('when no staging target is configured', () => {
    test('returns a status code 500 when STAGING_TARGET_API_HOST is missing', async () => {
      delete process.env.STAGING_TARGET_API_HOST

      const response = await stageConceptForProduction(validEvent)

      expect(response.statusCode).toBe(500)
      expect(JSON.parse(response.body)).toEqual({ code: 'STAGING_UNAVAILABLE' })
    })

    test('returns a status code 500 when STAGING_TARGET_MMT_HOST is missing', async () => {
      delete process.env.STAGING_TARGET_MMT_HOST

      const response = await stageConceptForProduction(validEvent)

      expect(response.statusCode).toBe(500)
      expect(global.fetch).not.toHaveBeenCalled()
    })

    test('returns a status code 500 when STAGING_TARGET_SECRET_API_KEY is missing', async () => {
      delete process.env.STAGING_TARGET_SECRET_API_KEY

      const response = await stageConceptForProduction(validEvent)

      expect(response.statusCode).toBe(500)
    })
  })

  describe('when the staging target rejects the request', () => {
    test('returns a status code 502', async () => {
      global.fetch = vi.fn(() => Promise.resolve(mockProductionResponse({
        ok: false,
        status: 401
      })))

      const response = await stageConceptForProduction(validEvent)

      expect(response.statusCode).toBe(502)
      expect(JSON.parse(response.body)).toEqual({
        code: 'STAGING_OUTCOME_UNKNOWN'
      })
    })
  })

  describe('when the forward call throws', () => {
    test('returns a status code 502', async () => {
      global.fetch = vi.fn(() => Promise.reject(new Error('sensitive upstream exception')))

      const response = await stageConceptForProduction(validEvent)

      expect(response.statusCode).toBe(502)
      expect(JSON.parse(response.body)).toEqual({ code: 'STAGING_OUTCOME_UNKNOWN' })
      expect(console.error).toHaveBeenCalledWith(
        'Error staging concept for production: Error: sensitive upstream exception'
      )
    })
  })

  test('does not report success when the staging target returns no record ID', async () => {
    global.fetch = vi.fn(() => Promise.resolve(mockProductionResponse({
      json: () => Promise.resolve({})
    })))

    const response = await stageConceptForProduction(validEvent)

    expect(response.statusCode).toBe(502)
    expect(JSON.parse(response.body)).toEqual({ code: 'STAGING_OUTCOME_UNKNOWN' })
  })
})
