import { getApplicationConfig } from '../../../../sharedUtils/getConfig'
import keywordRecommendationErrorMessages from '../constants/keywordRecommendationErrorMessages'

/**
 * Calls gkrSendFeedback lambda /gkr-send-feedback to provide feedback on keyword recommendations
 * in order to help train the model
 * @param {Object} requestUuid the GKR request id
 * @param {Object} recommendations of the form {uuid:boolean} telling the API whether the uuid was accepted
 * @param {Array} newKeywords the new keywords not recommended
 */
const sendKeywordRecommendationsFeedback = async (requestUuid, recommendations, newKeywords) => {
  const payload = {
    recommendations,
    keywords: newKeywords
  }

  const { apiHost } = getApplicationConfig()

  const options = {
    method: 'PUT',
    body: JSON.stringify(payload)
  }

  try {
    const response = await fetch(`${apiHost}/gkr-send-feedback?uuid=${requestUuid}`, options)
    if (!response.ok) throw new Error('Keyword feedback request failed')

    return await response.json()
  } catch (error) {
    throw new Error(keywordRecommendationErrorMessages.feedback, { cause: error })
  }
}

export default sendKeywordRecommendationsFeedback
