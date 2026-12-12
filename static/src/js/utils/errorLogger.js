import { getApplicationConfig } from '../../../../sharedUtils/getConfig'

/**
 * Calls errorLogger lambda /error-logger to log out any error
 * @param {Error|string} error An Error (preferred) or a string describing the error.
 * @param {string} action A string describing the action attempted.
 * @param {string} [userMessage] The plain-language message that was shown to the user, if any,
 * so a support request can be traced back to this log entry.
 */
const errorLogger = async (error, action, userMessage) => {
  const location = window.location.href

  const isErrorInstance = error instanceof Error

  const message = isErrorInstance ? error.message : error
  const stack = isErrorInstance ? error.stack : undefined
  const cause = isErrorInstance ? error.cause : undefined

  const errorObj = {
    message,
    stack,
    cause,
    userMessage,
    location,
    action
  }
  const { apiHost } = getApplicationConfig()

  const options = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(errorObj)
  }

  await fetch(`${apiHost}/error-logger`, (options))
    .then((response) => response.text())
    .catch((err) => err)
}

export default errorLogger
