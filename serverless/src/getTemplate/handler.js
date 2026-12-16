import { GetObjectCommand } from '@aws-sdk/client-s3'

import { getApplicationConfig } from '../../../sharedUtils/getConfig'
import { s3ListObjects } from '../utils/s3ListObjects'
import { getS3Client } from '../utils/getS3Client'
import { getCollectionTemplatesBucketName } from '../utils/getCollectionTemplatesBucketName'
import fetchProviders from '../utils/fetchProviders'

let s3Client

/**
 * Retrieve a template from S3
 * @param {Object} event Details about the HTTP request that it received
 */
const getTemplate = async (event) => {
  const { defaultResponseHeaders } = getApplicationConfig()

  if (s3Client == null) {
    s3Client = getS3Client()
  }

  const { pathParameters } = event
  const { id } = pathParameters

  try {
    // We only know the provider and the id, but we need the full filename to retrieve the contents
    // Use the provider and id to find the correct file
    const objectList = await s3ListObjects(s3Client)

    let providerId

    const object = objectList.find(({ Key }) => {
      const [objectProviderId, guid] = Key.split('/')

      // Set the providerId when the guid and id match so it can be returned with the response.
      if (guid === id) {
        providerId = objectProviderId

        return true
      }

      return false
    })

    // No object in the bucket matches the requested id -- this is a genuine "not found".
    if (object == null) {
      console.error(`getTemplate Error: No template found for id "${id}"`)

      return {
        statusCode: 404,
        headers: defaultResponseHeaders
      }
    }

    const key = object.Key

    const providerIds = await fetchProviders(event)

    if (!providerIds.includes(providerId)) {
      console.error(`Missing permissions for provider "${providerId}"`)

      return {
        statusCode: 401,
        headers: defaultResponseHeaders
      }
    }

    // Retrieve the file from S3
    const collectionTemplatesBucketName = getCollectionTemplatesBucketName()
    const getCommand = new GetObjectCommand({
      Bucket: collectionTemplatesBucketName,
      Key: key
    })

    const response = await s3Client.send(getCommand)

    const { $metadata: metadata } = response

    const { httpStatusCode: statusCode } = metadata

    // Transform the body into a string to return
    const { Body: responseBody } = response

    const body = {
      template: JSON.parse(await responseBody.transformToString()),
      providerId
    }

    return {
      body: JSON.stringify(body),
      statusCode,
      headers: defaultResponseHeaders
    }
  } catch (error) {
    const { message, name, stack } = error

    console.error('getTemplate Error:', {
      message,
      name,
      stack
    })

    // The matched object can be deleted between the list and the subsequent
    // GetObject call; S3 reports that specific race as `NoSuchKey`, which is a
    // genuine "not found" the client should treat the same as the one above.
    // Anything else (AccessDenied, a network failure, etc.) is a real system error.
    if (name === 'NoSuchKey') {
      return {
        statusCode: 404,
        headers: defaultResponseHeaders
      }
    }

    return {
      statusCode: 500,
      headers: defaultResponseHeaders
    }
  }
}

export default getTemplate
