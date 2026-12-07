import stageConceptForProduction from '../stageConceptForProduction'

describe('stageConceptForProduction', () => {
  describe('when the response is ok', () => {
    test('returns the staged concept link', async () => {
      global.fetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({
          stagedConceptLink: 'http://prod.example.com/collections/staged/mock-record-id'
        })
      })

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'
      const conceptType = 'collections'
      const ummMetadata = {
        mock: 'mock ummMetadata'
      }

      const response = await stageConceptForProduction(providerId, token, conceptType, ummMetadata)

      expect(response).toEqual({
        stagedConceptLink: 'http://prod.example.com/collections/staged/mock-record-id'
      })

      expect(fetch).toHaveBeenCalledTimes(1)
      expect(fetch).toHaveBeenCalledWith(
        'http://localhost:4001/dev/providers/mock-provider-id/collections/stage-for-production',
        {
          method: 'POST',
          headers: {
            Authorization: 'Bearer mock-jwt',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(ummMetadata)
        }
      )
    })
  })

  describe('when the response is not ok', () => {
    test('does not pass through a server error message', async () => {
      global.fetch.mockResolvedValue({
        ok: false,
        status: 502,
        json: () => Promise.resolve({
          error: 'sensitive upstream exception'
        })
      })

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'
      const conceptType = 'collections'
      const ummMetadata = {
        mock: 'mock ummMetadata'
      }

      await expect(
        stageConceptForProduction(providerId, token, conceptType, ummMetadata)
      ).rejects.toMatchObject({
        message: 'MMT could not confirm whether this record was staged. Contact support before trying again.'
      })
    })
  })

  describe('when the response is a 403', () => {
    test('shows permission guidance for a confirmed provider denial', async () => {
      global.fetch.mockResolvedValue({
        ok: false,
        status: 403,
        json: () => Promise.resolve({ code: 'PROVIDER_ACCESS_DENIED' })
      })

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'
      const conceptType = 'collections'
      const ummMetadata = {
        mock: 'mock ummMetadata'
      }

      await expect(
        stageConceptForProduction(providerId, token, conceptType, ummMetadata)
      ).rejects.toThrow('Could not stage this record. You do not have access to this provider. Contact your provider administrator or contact support.')
    })
  })

  describe('when the response is not ok and has no body', () => {
    test('throws the fallback staging-failure message instead of a JSON parse error', async () => {
      global.fetch.mockResolvedValue({
        ok: false,
        json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input'))
      })

      const providerId = 'mock-provider-id'
      const token = 'mock-jwt'
      const conceptType = 'collections'
      const ummMetadata = {
        mock: 'mock ummMetadata'
      }

      await expect(
        stageConceptForProduction(providerId, token, conceptType, ummMetadata)
      ).rejects.toThrow('MMT could not confirm whether this record was staged. Contact support before trying again.')
    })
  })

  test('does not mistake an unrecognized 403 for a confirmed provider denial', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 403,
      json: () => Promise.resolve({})
    })

    await expect(
      stageConceptForProduction('provider', 'token', 'collections', {})
    ).rejects.toThrow('MMT could not confirm whether this record was staged. Contact support before trying again.')
  })

  test('distinguishes a failed provider check from a permission denial', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ code: 'PROVIDER_ACCESS_CHECK_FAILED' })
    })

    await expect(
      stageConceptForProduction('provider', 'token', 'collections', {})
    ).rejects.toThrow('Could not check your provider access. Try again. If the problem continues, contact support.')
  })

  test('shows a system problem when staging is not configured', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ code: 'STAGING_UNAVAILABLE' })
    })

    await expect(
      stageConceptForProduction('provider', 'token', 'collections', {})
    ).rejects.toThrow('Could not stage this record because of a system problem. Contact support.')
  })

  test('treats a failed request as an uncertain staging outcome', async () => {
    global.fetch.mockRejectedValue(new Error('sensitive network error'))

    await expect(
      stageConceptForProduction('provider', 'token', 'collections', {})
    ).rejects.toThrow('MMT could not confirm whether this record was staged. Contact support before trying again.')
  })

  test('does not report success when the response has no staging link', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({})
    })

    await expect(
      stageConceptForProduction('provider', 'token', 'collections', {})
    ).rejects.toThrow('MMT could not confirm whether this record was staged. Contact support before trying again.')
  })
})
