import { getApplicationConfig } from '../../../../sharedUtils/getConfig'

/**
 * Calls DELETE /staged/{conceptType}/{recordId} to remove a staged concept's metadata
 * @param {string} token A user's token
 * @param {string} conceptType The S3 concept type of the staged metadata (e.g. 'collections')
 * @param {string} recordId The id of the staged record
 */
const deleteStagedConcept = async (token, conceptType, recordId) => {
  const { apiHost } = getApplicationConfig()

  const response = await fetch(`${apiHost}/staged/${conceptType}/${recordId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`
    }
  })

  if (!response.ok) {
    // DeleteStagedConcept is backed by an idempotent S3 delete, so the server
    // never returns a "not found" here -- any non-ok status is a real system error.
    throw new Error('An error occurred while deleting the staged metadata.')
  }
}

export default deleteStagedConcept
