import React from 'react'
import { render, screen } from '@testing-library/react'

import ErrorBoundary from '../ErrorBoundary'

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
