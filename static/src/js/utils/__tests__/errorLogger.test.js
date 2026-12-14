import errorLogger from '../errorLogger'

beforeEach(() => {
  vi.clearAllMocks()
})

global.fetch = vi.fn(() => Promise.resolve({
  text: () => Promise.resolve()
}))

describe('errorLogger', () => {
  describe('when called with an Error instance', () => {
    test('logs the message, stack, and cause from the error', async () => {
      const error = new Error('Mock error', { cause: 'Mock cause' })
      const action = 'Error Logger test'
      const userMessage = 'Something went wrong. Please try again.'

      await errorLogger(error, action, userMessage)

      expect(fetch).toHaveBeenCalledTimes(1)

      const [, options] = fetch.mock.calls[0]
      const body = JSON.parse(options.body)

      expect(body).toEqual(expect.objectContaining({
        message: 'Mock error',
        stack: error.stack,
        cause: 'Mock cause',
        userMessage,
        action
      }))
    })
  })

  describe('when called with an Error instance whose cause is itself an Error', () => {
    test('serializes the cause message and stack instead of losing them', async () => {
      const cause = new Error('Root cause error')
      const error = new Error('Mock error', { cause })
      const action = 'Error Logger test'

      await errorLogger(error, action)

      expect(fetch).toHaveBeenCalledTimes(1)

      const [, options] = fetch.mock.calls[0]
      const body = JSON.parse(options.body)

      expect(body.cause).toEqual({
        message: cause.message,
        stack: cause.stack
      })
    })
  })

  describe('when called with a string', () => {
    test('logs the string as the message with no stack or cause', async () => {
      const error = 'Mock error string'
      const action = 'Error Logger test'

      await errorLogger(error, action)

      expect(fetch).toHaveBeenCalledTimes(1)

      const [, options] = fetch.mock.calls[0]
      const body = JSON.parse(options.body)

      expect(body).toEqual(expect.objectContaining({
        message: 'Mock error string',
        action
      }))

      expect(body.stack).toBeUndefined()
      expect(body.cause).toBeUndefined()
      expect(body.userMessage).toBeUndefined()
    })
  })

  describe('when errorLogger call fails', () => {
    test('return undefined response', async () => {
      fetch.mockImplementationOnce(() => Promise.reject(new Error('error')))
      const error = new Error('Mock error')
      const action = 'Error Logger test'

      const response = await errorLogger(error, action)
      expect(response).toEqual(undefined)

      expect(fetch).toHaveBeenCalledTimes(1)

      const [, options] = fetch.mock.calls[0]
      const body = JSON.parse(options.body)

      expect(body).toEqual(expect.objectContaining({
        message: 'Mock error',
        stack: error.stack,
        action
      }))
    })
  })
})
