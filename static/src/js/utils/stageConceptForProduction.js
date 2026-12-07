import stagingErrorMessages from 'sharedConstants/stagingErrorMessages'
import { getApplicationConfig } from '../../../../sharedUtils/getConfig'

/**
 * Calls /providers/{providerId}/{conceptType}/stage-for-production to forward a concept's
 * metadata to another MMT environment so it can be staged there for review.
 * @param {string} providerId A provider id that a given user is using
 * @param {string} token A user's token
 * @param {string} conceptType The S3 concept type of the metadata being staged (e.g. 'collections')
 * @param {Object} ummMetadata An object with the metadata key value pairs
 */
const stageConceptForProduction = async (providerId, token, conceptType, ummMetadata) => {
  const { apiHost } = getApplicationConfig()

  let response
  try {
    response = await fetch(`${apiHost}/providers/${providerId}/${conceptType}/stage-for-production`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(ummMetadata)
    })
  } catch (error) {
    throw new Error(stagingErrorMessages.stagingOutcomeUnknown.message, { cause: error })
  }

  let data

  try {
    data = await response.json()
  } catch (jsonError) {
    throw new Error(stagingErrorMessages.stagingOutcomeUnknown.message, {
      cause: jsonError
    })
  }

  if (!response.ok) {
    const { code } = data || {}

    if (response.status === 403 && code === stagingErrorMessages.providerAccessDenied.code) {
      throw new Error(stagingErrorMessages.providerAccessDenied.message)
    }

    if (response.status === 500 && code === stagingErrorMessages.providerAccessCheckFailed.code) {
      throw new Error(stagingErrorMessages.providerAccessCheckFailed.message)
    }

    if (response.status === 500 && code === stagingErrorMessages.stagingUnavailable.code) {
      throw new Error(stagingErrorMessages.stagingUnavailable.message)
    }

    throw new Error(stagingErrorMessages.stagingOutcomeUnknown.message)
  }

  if (typeof data?.stagedConceptLink !== 'string' || !data.stagedConceptLink) {
    throw new Error(stagingErrorMessages.stagingOutcomeUnknown.message)
  }

  return data
}

export default stageConceptForProduction
