import React from 'react'
import {
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { MockedProvider } from '@apollo/client/testing'
import {
  MemoryRouter,
  Routes,
  Route,
  useSearchParams
} from 'react-router'
import userEvent from '@testing-library/user-event'

import * as getConfig from 'sharedUtils/getConfig'

import AuthContext from '@/js/context/AuthContext'
import CollectionSelectionContextProvider from '@/js/providers/CollectionSelectionContextProvider/CollectionSelectionContextProvider'

import { GET_COLLECTIONS } from '@/js/operations/queries/getCollections'

import AdvancedSearchResultsList from '../AdvancedSearchResultsList'
import searchAdvancedConceptIds from '../../../utils/searchAdvancedConceptIds'

// Renders the current URL search string so tests can assert on it directly, since
// MemoryRouter doesn't update window.location.
const SearchParamsProbe = () => {
  const [searchParams] = useSearchParams()

  return <div data-testid="search-params-probe">{searchParams.toString()}</div>
}

vi.mock('../../../utils/searchAdvancedConceptIds')

const buildCollectionsMock = (conceptIds, items) => ({
  request: {
    query: GET_COLLECTIONS,
    variables: {
      params: {
        conceptId: conceptIds,
        limit: conceptIds.length || 1,
        includeTags: '*',
        includeNonOperational: true
      }
    }
  },
  result: {
    data: {
      collections: {
        count: items.length,
        items
      }
    }
  }
})

const buildCollectionItem = ({
  conceptId,
  shortName,
  provider,
  tags
}) => ({
  conceptId,
  shortName,
  version: '1',
  revisionId: 1,
  title: `${shortName} Title`,
  entryTitle: `${shortName} Title`,
  provider,
  granules: { count: 10 },
  tags: tags || null,
  tagDefinitions: { items: [] },
  revisionDate: '2024-01-01 00:00:00'
})

// The default, most-common-case cmr-graphql response: one hydrated row for the one
// concept ID most tests have CMR return. Tests needing a genuinely different response
// (e.g. multiple rows, or explicitly none) pass `overrideMocks` instead.
const defaultMocks = [
  buildCollectionsMock(['C1-TESTPROV'], [
    buildCollectionItem({
      conceptId: 'C1-TESTPROV',
      shortName: 'ShortName1',
      provider: 'TESTPROV'
    })
  ])
]

const setup = ({
  advancedQuery = 'short_name = "ABC"',
  additionalMocks = [],
  overrideMocks = false,
  overrideInitialEntries,
  bulkUpdateEnabled = true
} = {}) => {
  vi.spyOn(getConfig, 'getApplicationConfig').mockImplementation(() => ({ bulkUpdateEnabled }))

  const user = userEvent.setup()

  render(
    <AuthContext.Provider value={{ tokenValue: 'test-token-value' }}>
      <MemoryRouter initialEntries={overrideInitialEntries || [`/collections?advancedQuery=${encodeURIComponent(advancedQuery)}`]}>
        <MockedProvider mocks={overrideMocks || [...defaultMocks, ...additionalMocks]}>
          <CollectionSelectionContextProvider>
            <Routes>
              <Route
                path="/:type"
                element={
                  (
                    <>
                      <SearchParamsProbe />
                      <AdvancedSearchResultsList advancedQuery={advancedQuery} limit={25} />
                    </>
                  )
                }
              />
            </Routes>
          </CollectionSelectionContextProvider>
        </MockedProvider>
      </MemoryRouter>
    </AuthContext.Provider>
  )

  return { user }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('while the concept IDs are being fetched from CMR', () => {
  test('renders the loading table', () => {
    searchAdvancedConceptIds.mockReturnValue(new Promise(() => {}))

    setup()

    expect(screen.queryByRole('columnheader')).not.toBeInTheDocument()
  })
})

describe('when CMR returns matching concept IDs', () => {
  test('fetches those IDs from cmr-graphql, paged by CMR, and renders the full column set', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 2,
      conceptIds: ['C1-TESTPROV', 'C2-TESTPROV']
    })

    const mocks = [
      buildCollectionsMock(['C1-TESTPROV', 'C2-TESTPROV'], [
        buildCollectionItem({
          conceptId: 'C1-TESTPROV',
          shortName: 'ShortName1',
          provider: 'TESTPROV'
        }),
        buildCollectionItem({
          conceptId: 'C2-TESTPROV',
          shortName: 'ShortName2',
          provider: 'TESTPROV'
        })
      ])
    ]

    setup({ overrideMocks: mocks })

    expect(searchAdvancedConceptIds).toHaveBeenCalledWith('short_name = "ABC"', 'test-token-value', {
      pageNum: 1,
      pageSize: 25
    })

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const headers = within(table).getAllByRole('columnheader')

    expect(within(headers[0]).getByRole('checkbox')).toBeInTheDocument()
    expect(headers[1].textContent).toContain('Short Name')
    expect(headers[2].textContent).toContain('Version')
    expect(headers[3].textContent).toContain('Entry Title')
    expect(headers[4].textContent).toContain('Provider')
    expect(headers[5].textContent).toContain('Granule Count')
    expect(headers[6].textContent).toContain('Tags')
    expect(headers[7].textContent).toContain('Last Modified')

    expect(screen.getByText('2 matching collections')).toBeInTheDocument()
    expect(screen.getByText('ShortName1')).toBeInTheDocument()
    expect(screen.getByText('ShortName2')).toBeInTheDocument()
  })

  test('re-orders cmr-graphql results to match the order CMR returned', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 2,
      conceptIds: ['C2-TESTPROV', 'C1-TESTPROV']
    })

    // The mocked cmr-graphql response returns C1 first, C2 second -- the opposite of CMR's order above
    const mocks = [
      buildCollectionsMock(['C2-TESTPROV', 'C1-TESTPROV'], [
        buildCollectionItem({
          conceptId: 'C1-TESTPROV',
          shortName: 'ShortName1',
          provider: 'TESTPROV'
        }),
        buildCollectionItem({
          conceptId: 'C2-TESTPROV',
          shortName: 'ShortName2',
          provider: 'TESTPROV'
        })
      ])
    ]

    setup({ overrideMocks: mocks })

    await screen.findByRole('columnheader', { name: /Short Name/ })
    const table = screen.getByRole('table')
    const rows = within(table).getAllByRole('row')

    expect(within(rows[1]).getAllByRole('cell')[1].textContent).toBe('ShortName2')
    expect(within(rows[2]).getAllByRole('cell')[1].textContent).toBe('ShortName1')
  })

  test('the short name links to the collection detail page', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    setup()

    const link = await screen.findByRole('link', { name: 'ShortName1' })
    expect(link).toHaveAttribute('href', '/collections/C1-TESTPROV')
  })
})

describe('when CMR returns no matches', () => {
  test('shows a no-results message without calling cmr-graphql', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 0,
      conceptIds: []
    })

    setup({ overrideMocks: [] })

    expect(await screen.findByText('No results')).toBeInTheDocument()
  })
})

describe('when clicking the Clear button', () => {
  test('removes advancedQuery and page from the URL', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    const { user } = setup()

    await screen.findByText('ShortName1')

    expect(screen.getByText('short_name = "ABC"')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear' }))

    await waitFor(() => {
      expect(screen.getByTestId('search-params-probe')).toHaveTextContent('')
    })
  })
})

describe('when the CMR concept ID search fails', () => {
  test('shows an error banner', async () => {
    searchAdvancedConceptIds.mockResolvedValue(null)

    setup()

    expect(await screen.findByText('Sorry!')).toBeInTheDocument()
    expect(screen.getByText(/problem searching CMR/)).toBeInTheDocument()
  })
})

describe('when a query that does not parse reaches this component', () => {
  test('shows the parser error as a banner', async () => {
    searchAdvancedConceptIds.mockRejectedValue(new Error("Unknown field 'not_a_field'."))

    setup({ advancedQuery: 'not_a_field = "A"' })

    expect(await screen.findByText(/Unknown field 'not_a_field'/)).toBeInTheDocument()
  })
})

describe('sortable columns', () => {
  test('only offers sort buttons on Short Name, Entry Title, Provider, and Last Modified', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    setup()

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const headers = within(table).getAllByRole('columnheader')

    expect(within(headers[1]).getAllByRole('button', { name: /Sort Short Name/ })).toHaveLength(2)
    expect(within(headers[3]).getAllByRole('button', { name: /Sort Entry Title/ })).toHaveLength(2)
    expect(within(headers[4]).getAllByRole('button', { name: /Sort Provider/ })).toHaveLength(2)
    expect(within(headers[7]).getAllByRole('button', { name: /Sort Last Modified/ })).toHaveLength(2)

    expect(within(headers[2]).queryByRole('button')).not.toBeInTheDocument()
    expect(within(headers[5]).queryByRole('button')).not.toBeInTheDocument()
    expect(within(headers[6]).queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('when clicking the ascending sort button for Short Name', () => {
  test('marks it active, re-searches CMR with its snake_case sort key', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    const { user } = setup()

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const shortNameHeader = within(table).getAllByRole('columnheader')[1]

    await user.click(within(shortNameHeader).getByRole('button', { name: /Sort Short Name in ascending order/ }))

    await waitFor(() => {
      expect(within(shortNameHeader).getByRole('button', { name: /Sort Short Name in ascending order/ }))
        .not.toHaveClass('table__sort-button--inactive')
    })

    expect(within(shortNameHeader).getByRole('button', { name: /Sort Short Name in descending order/ }))
      .toHaveClass('table__sort-button--inactive')

    expect(searchAdvancedConceptIds).toHaveBeenCalledWith('short_name = "ABC"', 'test-token-value', {
      pageNum: 1,
      pageSize: 25,
      sortKey: '-short_name'
    })
  })
})

describe('when clicking the descending sort button for Entry Title', () => {
  test('marks it active, re-searches CMR by the entryTitle override translated to entry_title', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    const { user } = setup()

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const entryTitleHeader = within(table).getAllByRole('columnheader')[3]

    await user.click(within(entryTitleHeader).getByRole('button', { name: /Sort Entry Title in descending order/ }))

    await waitFor(() => {
      expect(within(entryTitleHeader).getByRole('button', { name: /Sort Entry Title in descending order/ }))
        .not.toHaveClass('table__sort-button--inactive')
    })

    expect(within(entryTitleHeader).getByRole('button', { name: /Sort Entry Title in ascending order/ }))
      .toHaveClass('table__sort-button--inactive')

    expect(searchAdvancedConceptIds).toHaveBeenCalledWith('short_name = "ABC"', 'test-token-value', {
      pageNum: 1,
      pageSize: 25,
      sortKey: 'entry_title'
    })
  })
})

describe('when bulk update is disabled', () => {
  test('does not render the selection checkbox column', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    setup({ bulkUpdateEnabled: false })

    const table = await screen.findByRole('table')

    expect(within(table).queryAllByRole('checkbox')).toHaveLength(0)
  })
})
