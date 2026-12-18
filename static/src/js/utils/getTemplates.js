import { getApplicationConfig } from '../../../../sharedUtils/getConfig'
import errorLogger from './errorLogger'

/**
 * Calls /templates lambda to get list of all templates
 * @param {Object} token A users token
 */
const getTemplates = async (token) => {
  const { apiHost } = getApplicationConfig()

  const userMessage = 'An error occurred while retrieving the templates.'

  try {
    const response = await fetch(`${apiHost}/templates`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`
      }
    })

    if (!response.ok) {
      errorLogger(new Error(`HTTP error, status ${response.status}`), 'getTemplates: getTemplates', userMessage)

      return { error: userMessage }
    }

    const data = await response.json()

    return { response: data }
  } catch (error) {
    errorLogger(error, 'getTemplates: getTemplates', userMessage)

    return { error: userMessage }
  }
}

export default getTemplates
