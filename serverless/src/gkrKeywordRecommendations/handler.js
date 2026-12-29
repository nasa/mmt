/**
 * Handles gkr requests for recommended keywords.
 * See https://gkr.sit.earthdatacloud.nasa.gov/docs/ for JSON values passed in body
 * @param {Object} event Details about the HTTP request that it received
 */

import { getApplicationConfig } from '../../../sharedUtils/getConfig'

const gkrKeywordRecommendations = async (event) => {
  const { gkrHost, gkrEnabled, defaultResponseHeaders } = getApplicationConfig()
  const { body } = event
  const url = `${gkrHost}/api/requests/`

  if (!gkrEnabled) {
    return {
      headers: defaultResponseHeaders,
      statusCode: 503,
      body: JSON.stringify({ error: 'Keyword recommendations are currently disabled' })
    }
  }

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json'
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body
    })

    if (!response.ok) {
      console.error('Keyword recommendations service returned status:', response.status)

      return {
        headers: defaultResponseHeaders,
        statusCode: 502,
        body: JSON.stringify({ error: 'Unable to retrieve keyword recommendations' })
      }
    }

    const gkrResponse = await response.json()

    return {
      headers: defaultResponseHeaders,
      statusCode: 200,
      body: JSON.stringify(gkrResponse)
    }
  } catch (error) {
    console.error(`Error retrieving gkr recommended keywords, request=${JSON.stringify(body)} error=${error.toString()}`)

    return {
      headers: defaultResponseHeaders,
      statusCode: 500,
      body: JSON.stringify({
        error: 'Unable to retrieve keyword recommendations'
      })
    }
  }
}

export default gkrKeywordRecommendations
