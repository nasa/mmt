import React from 'react'
import {
  render,
  screen,
  waitFor
} from '@testing-library/react'
import { MockedProvider } from '@apollo/client/testing'
import {
  MemoryRouter,
  Routes,
  Route,
  useNavigate,
  useSearchParams
} from 'react-router'

import AppContext from '@/js/context/AppContext'
import AuthContext from '@/js/context/AuthContext'
import CollectionSelectionContextProvider from '@/js/providers/CollectionSelectionContextProvider/CollectionSelectionContextProvider'
import NotificationsContextProvider from '@/js/providers/NotificationsContextProvider/NotificationsContextProvider'
import userEvent from '@testing-library/user-event'
import {
  singlePageCollectionSearch,
  singlePageCollectionSearchError,
  singlePageServicesSearch,
  singlePageToolsSearch,
  singlePageVariablesSearch
} from './__mocks__/searchResults'
import { providerResults } from './__mocks__/providerResults'

import SearchPage from '../SearchPage'
import searchAdvancedConceptIds from '../../../utils/searchAdvancedConceptIds'

vi.mock('react-router', async () => ({
  ...await vi.importActual('react-router'),
  useNavigate: vi.fn()
}))

vi.mock('../../../utils/searchAdvancedConceptIds')

const setup = ({
  overrideContext = {},
  overrideMocks,
  overrideProps,
  overrideInitialEntries,
  loggedIn = false
} = {}) => {
  const mocks = [
    singlePageCollectionSearch,
    providerResults
  ]

  let defaultUser = {}

  if (loggedIn) {
    let expires = new Date()
    expires.setMinutes(expires.getMinutes() + 15)
    expires = new Date(expires)

    defaultUser = {
      name: 'User Name',
      providerId: 'MMT_2',
      token: {
        tokenValue: 'ABC-1',
        tokenExp: expires
      }
    }
  }

  const context = {
    user: defaultUser,
    login: vi.fn(),
    logout: vi.fn(),
    setProviderId: vi.fn(),
    ...overrideContext
  }

  let props = {}

  if (overrideProps) {
    props = {
      ...props,
      ...overrideProps
    }
  }

  const user = userEvent.setup()

  render(
    <AppContext.Provider value={context}>
      <MemoryRouter initialEntries={overrideInitialEntries || ['/collections?keyword=test']}>
        <MockedProvider
          mocks={overrideMocks || mocks}
        >
          <NotificationsContextProvider>
            <CollectionSelectionContextProvider>
              <Routes>
                <Route
                  path="/:type"
                  element={(
                    <SearchPage {...props} />
                  )}
                />
                <Route
                  path="/404"
                  element={<div>404 page</div>}
                />
              </Routes>
            </CollectionSelectionContextProvider>
          </NotificationsContextProvider>
        </MockedProvider>
      </MemoryRouter>
    </AppContext.Provider>
  )

  return {
    user
  }
}

describe('SearchPage component', () => {
  describe('when encountering an error', () => {
    test('displays an error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})

      setup({
        overrideMocks: [singlePageCollectionSearchError, providerResults]
      })

      expect(await screen.findByText('Sorry!')).toBeInTheDocument()
      expect(await screen.findByText('An error occurred')).toBeInTheDocument()
    })
  })

  describe('when searching for collections', () => {
    beforeEach(() => {
      setup()
    })

    describe('while the request is loading', () => {
      test('renders the header', async () => {
        expect(screen.getAllByRole('row').length).toEqual(10)

        expect(await screen.findByText('Collections')).toBeInTheDocument()
        expect(await screen.findByText('All Collections')).toBeInTheDocument()
      })
    })

    test('renders the advanced search filter button', async () => {
      expect(await screen.findByRole('button', { name: /Advanced search filters/i })).toBeInTheDocument()
    })

    describe('when hovering over the advanced search filter button', () => {
      test('shows a tooltip explaining what it does', async () => {
        const user = userEvent.setup()

        const filterButton = await screen.findByRole('button', { name: /Advanced search filters/i })

        await user.hover(filterButton)

        expect(await screen.findByRole('tooltip')).toHaveTextContent(
          'Build an advanced query to filter collections'
        )
      })
    })

    describe('when the advanced search filter button is clicked', () => {
      test('opens the Advanced Search modal', async () => {
        const user = userEvent.setup()

        const filterButton = await screen.findByRole('button', { name: /Advanced search filters/i })

        await user.click(filterButton)

        expect(await screen.findByText('Advanced Search')).toBeInTheDocument()
        expect(screen.getByRole('textbox', { name: 'Advanced search query' })).toBeInTheDocument()
      })
    })
  })

  describe('when advanced search becomes active', () => {
    // Simulates what AdvancedSearchModal's navigate() does to the URL, without relying
    // on the mocked useNavigate above, since this test is about SearchBar's own reaction
    // to that URL change, not AdvancedSearchModal's navigation itself.
    const SimulateAdvancedQuery = () => {
      const [, setSearchParams] = useSearchParams()

      return (
        <button
          type="button"
          onClick={
            () => setSearchParams((current) => {
              current.delete('keyword')
              current.delete('provider')
              current.set('advancedQuery', 'short_name = "XYZ"')

              return current
            })
          }
        >
          Simulate advanced search
        </button>
      )
    }

    test('resets the standard keyword input and provider selection instead of showing stale filters', async () => {
      const user = userEvent.setup()

      render(
        <AppContext.Provider value={
          {
            user: {},
            login: vi.fn(),
            logout: vi.fn(),
            setProviderId: vi.fn()
          }
        }
        >
          <MemoryRouter initialEntries={['/collections?keyword=test&provider=TESTPROV']}>
            <MockedProvider mocks={[singlePageCollectionSearch, providerResults]}>
              <NotificationsContextProvider>
                <CollectionSelectionContextProvider>
                  <Routes>
                    <Route
                      path="/:type"
                      element={
                        (
                          <>
                            <SimulateAdvancedQuery />
                            <SearchPage />
                          </>
                        )
                      }
                    />
                  </Routes>
                </CollectionSelectionContextProvider>
              </NotificationsContextProvider>
            </MockedProvider>
          </MemoryRouter>
        </AppContext.Provider>
      )

      const keywordInput = await screen.findByRole('textbox', { name: 'Search' })
      expect(keywordInput).toHaveValue('test')

      await user.click(screen.getByRole('button', { name: 'Simulate advanced search' }))

      await waitFor(() => {
        expect(keywordInput).toHaveValue('')
      })

      await user.click(screen.getByRole('button', { name: 'Search Options' }))
      expect(screen.getByRole('combobox')).toHaveValue('')
    })
  })

  describe('when an advanced query is already active', () => {
    test('clicking Edit on the results list filter bar reopens the Advanced Search modal with the query prefilled', async () => {
      searchAdvancedConceptIds.mockResolvedValue({
        count: 0,
        conceptIds: []
      })

      const user = userEvent.setup()

      render(
        <AppContext.Provider value={
          {
            user: {},
            login: vi.fn(),
            logout: vi.fn(),
            setProviderId: vi.fn()
          }
        }
        >
          <AuthContext.Provider value={{ tokenValue: 'test-token-value' }}>
            <MemoryRouter initialEntries={['/collections?advancedQuery=short_name%20%3D%20%22XYZ%22']}>
              <MockedProvider mocks={[providerResults]}>
                <NotificationsContextProvider>
                  <CollectionSelectionContextProvider>
                    <Routes>
                      <Route path="/:type" element={<SearchPage />} />
                    </Routes>
                  </CollectionSelectionContextProvider>
                </NotificationsContextProvider>
              </MockedProvider>
            </MemoryRouter>
          </AuthContext.Provider>
        </AppContext.Provider>
      )

      await user.click(await screen.findByRole('button', { name: /Edit/ }))

      expect(await screen.findByText('Advanced Search')).toBeInTheDocument()
      expect(screen.getByRole('textbox', { name: 'Advanced search query' })).toHaveValue('short_name = "XYZ"')
    })
  })

  describe('when an unrelated searchParams change happens, e.g. sorting or paging', () => {
    // Simulates what clicking a column's sort button does to the URL -- it only touches
    // sortKey/page, not keyword/provider -- without relying on the mocked useNavigate.
    const SimulateSortChange = () => {
      const [, setSearchParams] = useSearchParams()

      return (
        <button
          type="button"
          onClick={
            () => setSearchParams((current) => {
              current.set('sortKey', '-shortName')

              return current
            })
          }
        >
          Simulate sort change
        </button>
      )
    }

    test('preserves an unsubmitted keyword draft instead of resetting it to the URL value', async () => {
      const user = userEvent.setup()

      render(
        <AppContext.Provider value={
          {
            user: {},
            login: vi.fn(),
            logout: vi.fn(),
            setProviderId: vi.fn()
          }
        }
        >
          <MemoryRouter initialEntries={['/collections?keyword=test']}>
            <MockedProvider mocks={[singlePageCollectionSearch, providerResults]}>
              <NotificationsContextProvider>
                <CollectionSelectionContextProvider>
                  <Routes>
                    <Route
                      path="/:type"
                      element={
                        (
                          <>
                            <SimulateSortChange />
                            <SearchPage />
                          </>
                        )
                      }
                    />
                  </Routes>
                </CollectionSelectionContextProvider>
              </NotificationsContextProvider>
            </MockedProvider>
          </MemoryRouter>
        </AppContext.Provider>
      )

      const keywordInput = await screen.findByRole('textbox', { name: 'Search' })
      expect(keywordInput).toHaveValue('test')

      await user.clear(keywordInput)
      await user.type(keywordInput, 'draft')

      await user.click(screen.getByRole('button', { name: 'Simulate sort change' }))

      expect(keywordInput).toHaveValue('draft')
    })
  })

  describe('when searching for services', () => {
    beforeEach(() => {
      setup({
        overrideMocks: [singlePageServicesSearch, providerResults],
        overrideProps: {},
        overrideInitialEntries: ['/services?&keyword=']
      })
    })

    describe('while the request is loading', () => {
      test('renders the header', async () => {
        expect(screen.getAllByRole('row').length).toEqual(10)

        expect(await screen.findByText('Services')).toBeInTheDocument()
        expect(await screen.findByText('All Services')).toBeInTheDocument()
      })
    })
  })

  describe('when searching for citations', () => {
    beforeEach(() => {
      setup({
        overrideMocks: [providerResults], // Add appropriate mock for citations if needed
        overrideProps: {},
        overrideInitialEntries: ['/citations?keyword=']
      })
    })

    test('renders the search input with correct placeholder for citations', async () => {
      const searchInput = await screen.findByRole('textbox', { name: 'Search' })
      expect(searchInput).toHaveAttribute('placeholder', 'Search by science keyword')
    })
  })

  describe('when searching for tools', () => {
    beforeEach(() => {
      setup({
        overrideMocks: [singlePageToolsSearch, providerResults],
        overrideProps: {},
        overrideInitialEntries: ['/tools?&keyword=']
      })
    })

    describe('while the request is loading', () => {
      test('renders the header', async () => {
        expect(screen.getAllByRole('row').length).toEqual(10)

        expect(await screen.findByText('Tools')).toBeInTheDocument()
        expect(await screen.findByText('All Tools')).toBeInTheDocument()
      })
    })

    test('renders the search input with correct placeholder for non-citations', async () => {
      const searchInput = await screen.findByRole('textbox', { name: 'Search' })
      expect(searchInput).toHaveAttribute('placeholder', 'Enter a search term')
    })

    test('does not render the advanced search filter button', async () => {
      expect(await screen.findByText('All Tools')).toBeInTheDocument()

      expect(screen.queryByRole('button', { name: /Advanced search filters/i })).not.toBeInTheDocument()
    })
  })

  describe('when searching for variables', () => {
    beforeEach(() => {
      setup({
        overrideMocks: [singlePageVariablesSearch, providerResults],
        overrideProps: {},
        overrideInitialEntries: ['/variables?&keyword=']
      })
    })

    describe('while the request is loading', () => {
      test('renders the header', async () => {
        expect(screen.getAllByRole('row').length).toEqual(10)

        expect(await screen.findByText('Variables')).toBeInTheDocument()
        expect(await screen.findByText('All Variables')).toBeInTheDocument()
      })
    })
  })

  describe('when an invalid type is passed', () => {
    beforeEach(() => {
      setup({
        overrideMocks: null,
        overrideProps: {},
        overrideInitialEntries: ['/asdf?keyword=']
      })
    })

    test('renders the 404 page', async () => {
      expect(await screen.findByText('404 page')).toBeInTheDocument()
    })
  })

  describe('when performing a search', () => {
    let user
    const navigateMock = vi.fn()

    beforeEach(() => {
      let expires = new Date()
      expires.setMinutes(expires.getMinutes() + 15)
      expires = new Date(expires)

      useNavigate.mockReturnValue(navigateMock)

      const { user: userFromSetup } = setup({
        overrideMocks: [singlePageServicesSearch, providerResults],
        overrideContext: {
          user: {
            name: 'User Name',
            token: {
              tokenValue: 'ABC-1',
              tokenExp: expires.valueOf()
            },
            providerId: 'MMT_2'
          },
          login: vi.fn(),
          logout: vi.fn()
        },
        overrideInitialEntries: ['/services?&keyword=']
      })

      user = userFromSetup
    })

    describe('when the user types a query', () => {
      test('updates the input', async () => {
        const searchInput = await screen.findByRole('textbox', { name: 'Search' })

        await user.type(searchInput, 'search query')

        expect(searchInput).toHaveValue('search query')
      })
    })

    describe('when the user submits search query using the input', () => {
      test('updates the input', async () => {
        const searchInput = await screen.findByRole('textbox', { name: 'Search' })
        const searchSubmitButton = screen.getByRole('button', { name: 'Search' })

        await user.type(searchInput, 'search query')

        expect(searchInput).toHaveValue('search query')

        await user.click(searchSubmitButton)

        expect(navigateMock).toHaveBeenCalledTimes(1)
        expect(navigateMock).toHaveBeenCalledWith('/services?keyword=search+query')
      })
    })

    describe('when the user presses Enter in the search input', () => {
      test('submits the search', async () => {
        const searchInput = await screen.findByRole('textbox', { name: 'Search' })

        await user.type(searchInput, 'search query{Enter}')

        expect(navigateMock).toHaveBeenCalledTimes(1)
        expect(navigateMock).toHaveBeenCalledWith('/services?keyword=search+query')
      })
    })

    describe('when submitting the search with a provider set', () => {
      test('sets the provider', async () => {
        const searchOptionsButton = screen.queryByRole('button', { name: 'Search Options' })

        await user.click(searchOptionsButton)

        const providerDropdown = screen.getByRole('combobox')

        await userEvent.selectOptions(providerDropdown, ['TESTPROV2'])

        const option = await screen.findByRole('option', { name: 'TESTPROV2' })

        expect(option.selected).toBe(true)

        const button = screen.queryByRole('button', { name: 'Search' })

        await user.click(button)

        await waitFor(() => {
          expect(navigateMock).toHaveBeenCalledTimes(1)
        })

        expect(navigateMock).toHaveBeenCalledWith('/services?keyword=&provider=TESTPROV2')
      })
    })
  })
})
