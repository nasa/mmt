import React from 'react'
import PropTypes from 'prop-types'

import ErrorBanner from '../ErrorBanner/ErrorBanner'

import errorLogger from '../../utils/errorLogger'

const MSG_SESSION_EXPIRED = 'Your session has expired. Please sign in again.'
const MSG_FORBIDDEN = 'You do not have permission to perform this action.'
const MSG_SERVER_ERROR = 'An unexpected server error occurred. Please try again in a few minutes.'
const MSG_SERVER_UNAVAILABLE = 'The server is temporarily unavailable. Please try again shortly.'
const MSG_NETWORK = 'Unable to reach the server. Check your network connection and try again.'
const MSG_NOT_FOUND = 'The requested item could not be found. It may have been moved or deleted.'
const MSG_CONFLICT = 'This change conflicts with the current state. Refresh and try again.'
const MSG_RATE_LIMIT = 'Too many requests. Please wait a moment and try again.'
const MSG_GENERIC_NETWORK = 'A network error occurred. Please try again.'

const httpStatusMessage = (status) => {
  if (status === 401) return MSG_SESSION_EXPIRED
  if (status === 403) return MSG_FORBIDDEN
  if (status === 404) return MSG_NOT_FOUND
  if (status === 409) return MSG_CONFLICT
  if (status === 429) return MSG_RATE_LIMIT
  if (status >= 500) return MSG_SERVER_UNAVAILABLE

  return MSG_GENERIC_NETWORK
}

/**
 * Resolves a thrown error (GraphQL, Apollo network, templated REST, or browser fetch error)
 * into the plain-language message the user should see.
 * @param {Error} error The error caught by the boundary.
 * @returns {string} The plain-language message to display to the user.
 */
export const resolveErrorMessage = (error) => {
  let errorMessage = error.message

  // Check to see if it is a known intermittent error from EDL (MMT-3923)
  if (error.graphQLErrors
    && (error.graphQLErrors[0]?.extensions?.code === 'INTERNAL_SERVER_ERROR')
    && error.graphQLErrors[0]?.path?.includes('acl')
    && error.graphQLErrors[0]?.path?.includes('groups')) {
    return 'Error retrieving groups. Please refresh'
  }

  // Pass CMR-lag messages through unchanged so ErrorBanner can render the yellow refresh alert
  if (errorMessage.includes('draft is null') || errorMessage.includes('concept is null')) {
    return errorMessage
  }

  // Apollo GraphQL errors — branch on extensions.code
  if (error.graphQLErrors?.length > 0) {
    const code = error.graphQLErrors[0]?.extensions?.code
    if (code === 'UNAUTHENTICATED') {
      errorMessage = MSG_SESSION_EXPIRED
    } else if (code === 'FORBIDDEN') {
      errorMessage = MSG_FORBIDDEN
    } else if (code === 'BAD_USER_INPUT') {
      errorMessage = error.graphQLErrors[0].message || MSG_SERVER_ERROR
    } else if (code === 'INTERNAL_SERVER_ERROR') {
      errorMessage = MSG_SERVER_ERROR
    }

    return errorMessage
  }

  // Apollo network errors
  if (error.networkError) {
    return httpStatusMessage(error.networkError.statusCode)
  }

  // Templated REST errors from utility fetch helpers: "HTTP error! status: NNN"
  const httpErrorMatch = /^HTTP error! status: (\d+)/.exec(errorMessage)
  if (httpErrorMatch) {
    return httpStatusMessage(parseInt(httpErrorMatch[1], 10))
  }

  // Browser offline / aborted fetch
  if (error.name === 'TypeError' && (
    errorMessage.includes('Failed to fetch')
    || errorMessage.includes('NetworkError when attempting to fetch resource')
  )) {
    return MSG_NETWORK
  }

  return errorMessage
}

/**
 * ErrorBoundary component catches errors in its child components and displays a fallback UI.
 * @class ErrorBoundary
 * @extends React.Component
 */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      error: resolveErrorMessage(error)
    }
  }

  componentDidCatch(error) {
    // Log the real Error object along with the plain-language message the user was shown,
    // so a support request can be traced back to this log entry. Wrap in Promise.resolve
    // since a mocked errorLogger (common in tests) may not return a promise, and swallow
    // any failure from errorLogger itself so a logging failure doesn't surface as a second,
    // unrelated error.
    Promise.resolve(errorLogger(error, 'ErrorBoundary', resolveErrorMessage(error))).catch(() => {})
  }

  render() {
    const { hasError, error } = this.state
    const { children } = this.props

    if (hasError) {
      return <ErrorBanner message={error} />
    }

    return children
  }
}

ErrorBoundary.propTypes = {
  children: PropTypes.shape({}).isRequired
}

export default ErrorBoundary
