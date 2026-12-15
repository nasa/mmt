import { getApplicationConfig } from '../../../../sharedUtils/getConfig'

/**
 * Serializes an error's `cause` so it survives JSON.stringify.
 * An Error instance's own enumerable properties don't include `message`/`stack`, so
 * JSON.stringify would otherwise turn an Error cause into `{}`. Non-Error causes
 * (e.g. a string) are passed through unchanged.
 * @param {*} cause The `cause` property of an Error, if any.
 */
const serializeCause = (cause) => {
  if (cause instanceof Error) {
    return {
      message: cause.message,
      stack: cause.stack
    }
  }

  return cause
}

/**
 * Calls errorLogger lambda /error-logger to log out any error
 * @param {Error|string} error An Error (preferred) or a string describing the error.
 * @param {string} action A string describing the action attempted.
 * @param {string} [userMessage] The plain-language message that was shown to the user, if any,
 * so a support request can be traced back to this log entry.
 */
const errorLogger = async (error, action, userMessage) => {
  // Logging a failure should never itself throw or produce an unhandled rejection
  // (e.g. a misconfigured fetch mock in tests, or a real network/config failure) -
  // swallow any internal failure so callers can call this fire-and-forget.
  try {
    const location = window.location.href

    const isErrorInstance = error instanceof Error

    const message = isErrorInstance ? error.message : error
    const stack = isErrorInstance ? error.stack : undefined
    const cause = isErrorInstance ? serializeCause(error.cause) : undefined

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

    const response = await fetch(`${apiHost}/error-logger`, options)

    return await response.text()
  } catch (loggingError) {
    return undefined
  }
}

export default errorLogger
