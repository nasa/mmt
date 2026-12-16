import { mockClient } from 'aws-sdk-client-mock'
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { sdkStreamMixin } from '@smithy/util-stream'

import getTemplate from '../handler'
import * as s3ListObjects from '../../utils/s3ListObjects'

const s3ClientMock = mockClient(S3Client)

beforeEach(() => {
  s3ClientMock.reset()
})

describe('getTemplate', () => {
  describe('when the object is found', () => {
    test('returns the template from s3', async () => {
      const listObjectsMock = vi.spyOn(s3ListObjects, 's3ListObjects').mockResolvedValue([{
        Key: 'MMT_1/mock-id'
      }])

      const mockBody = new Blob([JSON.stringify({ Mock: 'Template' })])
      const body = sdkStreamMixin(mockBody)

      s3ClientMock.on(GetObjectCommand).resolves({
        $metadata: {
          httpStatusCode: 200,
          requestId: undefined,
          extendedRequestId: undefined,
          cfId: undefined,
          attempts: 1,
          totalRetryDelay: 0
        },
        Body: body
      })

      const event = {
        headers: {
          Authorization: 'Bearer ABC-1'
        },
        pathParameters: {
          id: 'mock-id',
          providerId: 'MMT_1'
        }
      }

      const response = await getTemplate(event)

      expect(response.statusCode).toBe(200)

      const result = JSON.parse(response.body)

      expect(result.template).toEqual(expect.objectContaining({
        Mock: 'Template'
      }))

      expect(result.providerId).toEqual('MMT_1')

      expect(listObjectsMock).toHaveBeenCalledTimes(1)
      expect(listObjectsMock).toHaveBeenCalledWith(expect.any(Object))
    })
  })

  describe('when the object is not found', () => {
    test('returns a status code 404', async () => {
      const listObjectsMock = vi.spyOn(s3ListObjects, 's3ListObjects').mockResolvedValue([])
      const consoleMock = vi.spyOn(console, 'error').mockImplementation(() => {})

      const event = {
        pathParameters: {
          id: 'mock-id'
        }
      }

      const response = await getTemplate(event)

      expect(response.statusCode).toBe(404)

      expect(listObjectsMock).toHaveBeenCalledTimes(1)
      expect(listObjectsMock).toHaveBeenCalledWith(expect.any(Object))

      expect(consoleMock).toHaveBeenCalledTimes(1)
      expect(consoleMock).toHaveBeenCalledWith('getTemplate Error: No template found for id "mock-id"')
    })
  })

  describe('when retrieving the matched object from s3 fails', () => {
    test('returns a status code 500', async () => {
      const listObjectsMock = vi.spyOn(s3ListObjects, 's3ListObjects').mockResolvedValue([{
        Key: 'MMT_1/mock-id'
      }])

      const consoleMock = vi.spyOn(console, 'error').mockImplementation(() => {})

      const s3Error = new Error('S3 error')
      s3ClientMock.on(GetObjectCommand).rejects(s3Error)

      const event = {
        headers: {
          Authorization: 'Bearer ABC-1'
        },
        pathParameters: {
          id: 'mock-id'
        }
      }

      const response = await getTemplate(event)

      expect(response.statusCode).toBe(500)

      expect(listObjectsMock).toHaveBeenCalledTimes(1)

      expect(consoleMock).toHaveBeenCalledTimes(1)
      expect(consoleMock).toHaveBeenCalledWith('getTemplate Error:', {
        message: 'S3 error',
        name: 'Error',
        stack: s3Error.stack
      })
    })
  })

  describe('when the matched object is deleted between the list and the get', () => {
    test('returns a status code 404', async () => {
      const listObjectsMock = vi.spyOn(s3ListObjects, 's3ListObjects').mockResolvedValue([{
        Key: 'MMT_1/mock-id'
      }])

      const consoleMock = vi.spyOn(console, 'error').mockImplementation(() => {})

      const notFoundError = new Error('The specified key does not exist.')
      notFoundError.name = 'NoSuchKey'
      s3ClientMock.on(GetObjectCommand).rejects(notFoundError)

      const event = {
        headers: {
          Authorization: 'Bearer ABC-1'
        },
        pathParameters: {
          id: 'mock-id'
        }
      }

      const response = await getTemplate(event)

      expect(response.statusCode).toBe(404)

      expect(listObjectsMock).toHaveBeenCalledTimes(1)

      expect(consoleMock).toHaveBeenCalledTimes(1)
      expect(consoleMock).toHaveBeenCalledWith('getTemplate Error:', {
        message: 'The specified key does not exist.',
        name: 'NoSuchKey',
        stack: notFoundError.stack
      })
    })
  })

  describe('when you do not have authorization to get', () => {
    test('returns a status code 401', async () => {
      const listObjectsMock = vi.spyOn(s3ListObjects, 's3ListObjects').mockResolvedValue([{
        Key: 'MMT_3/mock-id'
      }])

      const event = {
        headers: {
          Authorization: 'Bearer ABC-1'
        },
        pathParameters: {
          id: 'mock-id'
        }
      }

      const response = await getTemplate(event)

      expect(response.statusCode).toBe(401)

      expect(listObjectsMock).toHaveBeenCalledTimes(1)
    })
  })
})
