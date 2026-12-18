import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import AuthContext from '@/js/context/AuthContext'

import CustomAsyncMultiSelectWidget from '../CustomAsyncMultiSelectWidget'
import CustomWidgetWrapper from '../../CustomWidgetWrapper/CustomWidgetWrapper'
import errorLogger from '../../../utils/errorLogger'

vi.mock('../../CustomWidgetWrapper/CustomWidgetWrapper')
vi.mock('../../../utils/errorLogger')

// Removes the real 1000ms debounce so search-race tests can deterministically control
// the order in which overlapping requests resolve, without relying on real timers.
vi.mock('lodash-es', async () => ({
  ...await vi.importActual('lodash-es'),
  debounce: (fn) => fn
}))

const setup = (overrideProps = {}) => {
  const formContext = {
    focusField: '',
    setFocusField: vi.fn()
  }

  const props = {
    id: 'mock-id',
    label: 'Test Field',
    onBlur: vi.fn(),
    onChange: vi.fn(),
    placeholder: 'Test Placeholder',
    registry: {
      formContext
    },
    required: false,
    schema: {
      description: 'Test Description'
    },
    uiSchema: {
      'ui:search': {
        host: 'https://example.com',
        endpoint: '/users',
        parameter: 'query'
      }
    },
    value: [],
    ...overrideProps
  }

  const user = userEvent.setup()

  render(
    <AuthContext.Provider value={
      {
        token: 'mock-jwt'
      }
    }
    >
      <CustomAsyncMultiSelectWidget {...props} />
    </AuthContext.Provider>
  )

  return {
    props,
    user
  }
}

beforeEach(() => {
  CustomWidgetWrapper.mockImplementation(
    vi.importActual('../../CustomWidgetWrapper/CustomWidgetWrapper').default
  )
})

describe('CustomAsyncMultiSelectWidget', () => {
  describe('when the field is required', () => {
    test('renders a select element', async () => {
      const { user } = setup({
        required: true,
        value: [],
        uiSchema: {
          'ui:title': 'Title From UISchema',
          'ui:search': {
            host: 'https://example.com',
            endpoint: '/users',
            parameter: 'query'
          }
        }
      })

      expect(screen.getByText('Title From UISchema')).toBeInTheDocument()
      expect(screen.getByText('Test Placeholder').className).toContain('placeholder')

      const select = screen.getByRole('combobox')
      await user.click(select)

      expect(screen.getByText('Please enter 3 or more characters')).toBeInTheDocument()

      expect(CustomWidgetWrapper).toHaveBeenCalledTimes(1)
      expect(CustomWidgetWrapper).toHaveBeenCalledWith(expect.objectContaining({
        description: 'Test Description',
        label: 'Test Field',
        maxLength: null,
        required: true,
        title: 'Title From UISchema'
      }), {})
    })
  })

  describe('when the field has a schema title', () => {
    test('uses the schema title', () => {
      setup({
        placeholder: undefined,
        uiSchema: {
          'ui:title': 'Schema Title'
        }
      })

      expect(screen.getByText('Select Schema Title').className).toContain('placeholder')

      expect(CustomWidgetWrapper).toHaveBeenCalledTimes(1)
      expect(CustomWidgetWrapper).toHaveBeenCalledWith(expect.objectContaining({
        description: 'Test Description',
        label: 'Test Field',
        maxLength: null,
        required: false,
        title: 'Schema Title'
      }), {})
    })
  })

  describe('when the field has values', () => {
    test('renders a select element with values', async () => {
      setup({
        required: true,
        value: [{
          id: 'testuser1',
          label: 'Test User 1'
        }, {
          id: 'testuser2',
          label: 'Test User 2'
        }]
      })

      expect(screen.getByText('Test Field')).toBeInTheDocument()
      expect(screen.queryByText('Test Placeholder')).not.toBeInTheDocument()

      expect(screen.getByText('Test User 1')).toBeInTheDocument()
      expect(screen.getByText('Test User 2')).toBeInTheDocument()
    })
  })

  describe('when user selects a value from the option list', () => {
    test('renders a select element with selected value', async () => {
      global.fetch.mockResolvedValue({
        ok: true,
        json: () => Promise.resolve([{
          id: 'testuser1',
          label: 'Test User 1'
        }, {
          id: 'testuser2',
          label: 'Test User 2'
        }])
      })

      const {
        props,
        user
      } = setup({
        required: true
      })

      expect(screen.getByText('Test Field')).toBeInTheDocument()

      const select = screen.getByRole('combobox')
      await user.click(select)

      await user.type(select, 'test')

      const option = screen.getByRole('option', { name: 'Test User 1 testuser1' })
      await user.click(option)

      expect(props.onChange).toHaveBeenCalledTimes(1)
      expect(props.onChange).toHaveBeenCalledWith([{
        id: 'testuser1',
        label: 'Test User 1'
      }])
    })
  })

  describe('when the search request fails', () => {
    test('logs the error and does not leave the dropdown hanging', async () => {
      global.fetch.mockResolvedValue({
        ok: false,
        status: 500
      })

      const { user } = setup({
        required: true
      })

      const select = screen.getByRole('combobox')
      await user.click(select)

      await user.type(select, 'test', { delay: null })

      expect(await screen.findByText('An error occurred while searching for users. Please try again.')).toBeInTheDocument()

      // `loadOptions` is re-created on every render and debounced independently each
      // time, so react-select's internal re-renders during typing can produce more
      // than one call here; what matters for this fix is that every call it does make
      // reports the real error with the right action and user message.
      expect(errorLogger.mock.calls.length).toBeGreaterThan(0)
      errorLogger.mock.calls.forEach((call) => {
        expect(call).toEqual([
          expect.objectContaining({ message: 'HTTP error, status 500' }),
          'CustomAsyncMultiSelectWidget: loadOptions',
          'An error occurred while searching for users.'
        ])
      })
    })
  })

  describe('when the search request rejects', () => {
    test('logs the error and does not leave the dropdown hanging', async () => {
      const networkError = new Error('Network error')
      global.fetch.mockRejectedValue(networkError)

      const { user } = setup({
        required: true
      })

      const select = screen.getByRole('combobox')
      await user.click(select)

      await user.type(select, 'test', { delay: null })

      expect(await screen.findByText('An error occurred while searching for users. Please try again.')).toBeInTheDocument()

      expect(errorLogger.mock.calls.length).toBeGreaterThan(0)
      errorLogger.mock.calls.forEach((call) => {
        expect(call).toEqual([
          networkError,
          'CustomAsyncMultiSelectWidget: loadOptions',
          'An error occurred while searching for users.'
        ])
      })
    })
  })

  describe('when an older, slower search rejects after a newer search has already succeeded', () => {
    test('ignores the stale failure', async () => {
      let rejectFirstRequest
      const firstRequestPromise = new Promise((resolve, reject) => {
        rejectFirstRequest = reject
      })

      global.fetch
        .mockImplementationOnce(() => firstRequestPromise)
        // The newer, current search finds no results -- this is the scenario where
        // the stale rejection's effect would actually be visible, since react-select
        // only renders `noOptionsMessage` when there are zero options.
        .mockImplementationOnce(() => Promise.resolve({
          ok: true,
          json: () => Promise.resolve([])
        }))

      const { user } = setup({
        required: true
      })

      const select = screen.getByRole('combobox')
      await user.click(select)

      // Starts the first (stale) search
      await user.type(select, 'tes', { delay: null })

      // Starts a second, newer search which succeeds with no results
      await user.type(select, 't', { delay: null })

      await screen.findByText('Please enter 3 or more characters')

      // The stale first request now rejects
      rejectFirstRequest(new Error('Network error'))

      // Give the rejection a chance to be (incorrectly) applied if the race isn't guarded
      await new Promise((resolve) => { setTimeout(resolve, 0) })

      expect(screen.queryByText('An error occurred while searching for users. Please try again.')).not.toBeInTheDocument()
      expect(screen.getByText('Please enter 3 or more characters')).toBeInTheDocument()
    })
  })

  describe('when the field should be focused', () => {
    test('focuses the field', async () => {
      setup({
        registry: {
          formContext: {
            focusField: 'mock-id'
          },
          schemaUtils: {
            retrieveSchema: vi.fn().mockReturnValue({})
          }
        }
      })

      const field = screen.getByRole('combobox')

      expect(field).toHaveFocus()
    })
  })
})
