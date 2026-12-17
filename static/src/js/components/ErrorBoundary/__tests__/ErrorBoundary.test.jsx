import React from 'react'
import { render, screen } from '@testing-library/react'

import ErrorBoundary, { resolveErrorMessage } from '../ErrorBoundary'

const setup = () => {
  render(
    <ErrorBoundary>
      <span>Mock Component</span>
    </ErrorBoundary>
  )
}

beforeEach(() => {
  vi.clearAllMocks()

  fetch.mockImplementation(() => Promise.resolve({
    text: () => Promise.resolve()
  }))
})

describe('ErrorBoundary', () => {
  describe('when there is no errors', () => {
    test('renders the children with no error', async () => {
      setup()

      expect(screen.getByText('Mock Component')).toBeInTheDocument()
    })
  })

  describe('when there is an error', () => {
    test('renders error banner', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})

      const ThrowError = () => {
        throw new Error('Test for ErrorBoundary')
      }

      render(
        <ErrorBoundary>
          <ThrowError />
        </ErrorBoundary>
      )

      expect(screen.getByText('Test for ErrorBoundary')).toBeInTheDocument()

      expect(fetch).toHaveBeenCalledTimes(1)

      const [, options] = fetch.mock.calls[0]
      const body = JSON.parse(options.body)

      expect(body).toEqual(expect.objectContaining({
        message: 'Test for ErrorBoundary',
        userMessage: 'Test for ErrorBoundary',
        action: 'ErrorBoundary'
      }))
    })
  })

  describe('when there is an EDL timeout error', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    test('renders error banner asking user to refresh browser', async () => {
      const ThrowError = () => {
        const error = new Error('An unknown error occurred')
        error.graphQLErrors = [
          {
            extensions: {
              code: 'INTERNAL_SERVER_ERROR'
            },
            path: ['acl', 'groups']
          }
        ]

        throw error
      }

      render(
        <ErrorBoundary>
          <ThrowError />
        </ErrorBoundary>
      )

      expect(screen.getByText('Error retrieving groups. Please refresh')).toBeInTheDocument()

      expect(fetch).toHaveBeenCalledTimes(1)

      const [, options] = fetch.mock.calls[0]
      const body = JSON.parse(options.body)

      expect(body).toEqual(expect.objectContaining({
        message: 'An unknown error occurred',
        userMessage: 'Error retrieving groups. Please refresh',
        action: 'ErrorBoundary'
      }))
    })
  })

  describe('when errorLogger itself rejects', () => {
    test('still renders the error banner without an unhandled rejection', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})

      // Force errorLogger's own promise to reject (rather than resolve via its internal
      // .catch), simulating a failure before the fetch call itself, e.g. in getApplicationConfig.
      fetch.mockImplementation(() => {
        throw new Error('fetch is unavailable')
      })

      const unhandledRejection = vi.fn()
      process.on('unhandledRejection', unhandledRejection)

      const ThrowError = () => {
        throw new Error('Test for ErrorBoundary')
      }

      render(
        <ErrorBoundary>
          <ThrowError />
        </ErrorBoundary>
      )

      expect(screen.getByText('Test for ErrorBoundary')).toBeInTheDocument()

      // Flush microtasks so a rejected errorLogger() promise would have surfaced by now.
      await new Promise((resolve) => { setTimeout(resolve, 0) })

      expect(unhandledRejection).not.toHaveBeenCalled()

      process.off('unhandledRejection', unhandledRejection)
    })
  })
})

describe('resolveErrorMessage', () => {
  describe('when the error is an Apollo network error', () => {
    test.each([
      [401, 'Your session has expired. Please sign in again.'],
      [403, 'You do not have permission to perform this action.'],
      [404, 'The requested item could not be found. It may have been moved or deleted.'],
      [409, 'This change conflicts with the current state. Refresh and try again.'],
      [429, 'Too many requests. Please wait a moment and try again.'],
      [500, 'The server is temporarily unavailable. Please try again shortly.'],
      [503, 'The server is temporarily unavailable. Please try again shortly.'],
      [400, 'A network error occurred. Please try again.']
    ])('maps status %i to the correct message', (statusCode, expectedMessage) => {
      const error = new Error('Network error')
      error.networkError = { statusCode }

      expect(resolveErrorMessage(error)).toBe(expectedMessage)
    })
  })

  describe('when the error message indicates CMR replication lag', () => {
    test.each([
      ['draft is null'],
      ['concept is null']
    ])('passes the message "%s" through unchanged', (message) => {
      const error = new Error(message)

      expect(resolveErrorMessage(error)).toBe(message)
    })
  })

  describe('when the error has graphQLErrors', () => {
    describe('when the code is UNAUTHENTICATED', () => {
      test('returns the session expired message', () => {
        const error = new Error('Unauthenticated')
        error.graphQLErrors = [{ extensions: { code: 'UNAUTHENTICATED' } }]

        expect(resolveErrorMessage(error)).toBe('Your session has expired. Please sign in again.')
      })
    })

    describe('when the code is FORBIDDEN', () => {
      test('returns the forbidden message', () => {
        const error = new Error('Forbidden')
        error.graphQLErrors = [{ extensions: { code: 'FORBIDDEN' } }]

        expect(resolveErrorMessage(error)).toBe('You do not have permission to perform this action.')
      })
    })

    describe('when the code is BAD_USER_INPUT', () => {
      test('returns the graphQL error message when present', () => {
        const error = new Error('Bad input')
        error.graphQLErrors = [{
          extensions: { code: 'BAD_USER_INPUT' },
          message: 'Name is required'
        }]

        expect(resolveErrorMessage(error)).toBe('Name is required')
      })

      test('falls back to the generic server error message when absent', () => {
        const error = new Error('Bad input')
        error.graphQLErrors = [{
          extensions: { code: 'BAD_USER_INPUT' },
          message: undefined
        }]

        expect(resolveErrorMessage(error)).toBe('An unexpected server error occurred. Please try again in a few minutes.')
      })
    })

    describe('when the code is INTERNAL_SERVER_ERROR', () => {
      test('returns the generic server error message', () => {
        const error = new Error('Internal error')
        error.graphQLErrors = [{
          extensions: { code: 'INTERNAL_SERVER_ERROR' },
          path: ['somethingElse']
        }]

        expect(resolveErrorMessage(error)).toBe('An unexpected server error occurred. Please try again in a few minutes.')
      })
    })

    describe('when the code is unrecognized', () => {
      test('returns the original error message', () => {
        const error = new Error('Something else went wrong')
        error.graphQLErrors = [{ extensions: { code: 'SOME_OTHER_CODE' } }]

        expect(resolveErrorMessage(error)).toBe('Something else went wrong')
      })
    })
  })

  describe('when the error message matches the templated REST error format', () => {
    test('maps the parsed status code to the correct message', () => {
      const error = new Error('HTTP error! status: 404')

      expect(resolveErrorMessage(error)).toBe('The requested item could not be found. It may have been moved or deleted.')
    })
  })

  describe('when the browser is offline or the fetch is aborted', () => {
    test.each([
      ['Failed to fetch'],
      ['NetworkError when attempting to fetch resource']
    ])('returns the network message for "%s"', (message) => {
      const error = new TypeError(message)

      expect(resolveErrorMessage(error)).toBe('Unable to reach the server. Check your network connection and try again.')
    })
  })

  describe('when the error does not match any known shape', () => {
    test('returns the original error message unchanged', () => {
      const error = new Error('Some unexpected error')

      expect(resolveErrorMessage(error)).toBe('Some unexpected error')
    })
  })
})
