import { getApplicationConfig } from '../../../../sharedUtils/getConfig'
import errorLogger from './errorLogger'

/**
 * Calls /providers/{providerId}/template/{id} lambda to get a single template
 * @param {Object} token A users token
 * @param {string} id An id for a collection template
 */
const getTemplate = async (token, id) => {
  const { apiHost } = getApplicationConfig()

  try {
    const response = await fetch(`${apiHost}/templates/${id}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`
      }
    })

    if (!response.ok) {
      const { status } = response

      let userMessage = 'An error occurred while retrieving the template.'
      if (status === 404) userMessage = 'This template could not be found. It may have been deleted.'
      if (status === 401) userMessage = 'You do not have permission to view this template.'

      errorLogger(new Error(`HTTP error, status ${status}`), 'getTemplate: getTemplate', userMessage)

      return { error: userMessage }
    }

    const data = await response.json()

    return { response: data }
  } catch (error) {
    const userMessage = 'An error occurred while retrieving the template.'

    errorLogger(error, 'getTemplate: getTemplate', userMessage)

    return { error: userMessage }
  }
}

export default getTemplate
