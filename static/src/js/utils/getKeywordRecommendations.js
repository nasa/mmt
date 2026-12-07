import { getApplicationConfig } from '../../../../sharedUtils/getConfig'
import keywordRecommendationErrorMessages from '../constants/keywordRecommendationErrorMessages'

/**
 * Calls gkrKeywordRecommendations lambda /gkr-request-keywords to fetch a list of recommended keywords
 * given a metadata summary
 * @param {Object} summary The metadata summary or abstract
 */
const getKeywordRecommendations = async (summary) => {
  const query = {
    description: summary
  }

  const { apiHost } = getApplicationConfig()

  const options = {
    method: 'POST',
    body: JSON.stringify(query)
  }

  try {
    const response = await fetch(`${apiHost}/gkr-keyword-recommendations`, options)
    if (!response.ok) throw new Error('Keyword recommendation request failed')

    const result = await response.json()
    if (!Array.isArray(result?.recommendations)) {
      throw new Error('Invalid keyword recommendations response')
    }

    return result
  } catch (error) {
    throw new Error(keywordRecommendationErrorMessages.load, { cause: error })
  }
}

export default getKeywordRecommendations
