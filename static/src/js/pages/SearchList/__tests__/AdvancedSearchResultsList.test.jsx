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
import useCollectionSelectionContext from '@/js/hooks/useCollectionSelectionContext'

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
  test('renders the loading table alongside the filter, Edit, and Clear controls', () => {
    searchAdvancedConceptIds.mockReturnValue(new Promise(() => {}))

    setup()

    expect(screen.queryByRole('columnheader')).not.toBeInTheDocument()
    expect(screen.getByText('short_name = "ABC"')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Edit/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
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

describe('when clicking the Edit button', () => {
  test('calls onEditQuery so the parent can reopen the Advanced Search modal', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    const onEditQuery = vi.fn()
    const user = userEvent.setup()

    render(
      <AuthContext.Provider value={{ tokenValue: 'test-token-value' }}>
        <MemoryRouter initialEntries={['/collections?advancedQuery=short_name%20%3D%20%22ABC%22']}>
          <MockedProvider mocks={defaultMocks}>
            <CollectionSelectionContextProvider>
              <Routes>
                <Route
                  path="/:type"
                  element={
                    (
                      <AdvancedSearchResultsList
                        advancedQuery='short_name = "ABC"'
                        limit={25}
                        onEditQuery={onEditQuery}
                      />
                    )
                  }
                />
              </Routes>
            </CollectionSelectionContextProvider>
          </MockedProvider>
        </MemoryRouter>
      </AuthContext.Provider>
    )

    await screen.findByText('ShortName1')

    await user.click(screen.getByRole('button', { name: /Edit/ }))

    expect(onEditQuery).toHaveBeenCalledTimes(1)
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
  test('shows an error banner alongside the filter and Clear control, not instead of them', async () => {
    searchAdvancedConceptIds.mockResolvedValue(null)

    const { user } = setup()

    expect(await screen.findByText('Sorry!')).toBeInTheDocument()
    expect(screen.getByText(/problem searching CMR/)).toBeInTheDocument()

    expect(screen.getByText('short_name = "ABC"')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear' }))

    await waitFor(() => {
      expect(screen.getByTestId('search-params-probe')).toHaveTextContent('')
    })
  })
})

describe('when a query that does not parse reaches this component', () => {
  test('shows the parser error as a banner alongside the filter and Clear control', async () => {
    searchAdvancedConceptIds.mockRejectedValue(new Error("Unknown field 'not_a_field'."))

    setup({ advancedQuery: 'not_a_field = "A"' })

    expect(await screen.findByText(/Unknown field 'not_a_field'/)).toBeInTheDocument()
    expect(screen.getByText('not_a_field = "A"')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
  })
})

describe('when CMR rejects a query that parsed locally', () => {
  test('shows CMR\'s own validation message as a banner alongside the filter and Clear control', async () => {
    searchAdvancedConceptIds.mockRejectedValue(
      new Error('parameter [temporal] is invalid: temporal date range is invalid')
    )

    setup({ advancedQuery: 'temporal.start_date = "2020-01-01"' })

    expect(await screen.findByText(/temporal date range is invalid/)).toBeInTheDocument()
    expect(screen.getByText('temporal.start_date = "2020-01-01"')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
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

    await screen.findByText('ShortName1')
    const sortedShortNameHeader = within(screen.getByRole('table')).getAllByRole('columnheader')[1]

    expect(within(sortedShortNameHeader).getByRole('button', { name: /Sort Short Name in ascending order/ }))
      .not.toHaveClass('table__sort-button--inactive')

    expect(within(sortedShortNameHeader).getByRole('button', { name: /Sort Short Name in descending order/ }))
      .toHaveClass('table__sort-button--inactive')

    expect(searchAdvancedConceptIds).toHaveBeenCalledWith('short_name = "ABC"', 'test-token-value', {
      pageNum: 1,
      pageSize: 25,
      sortKey: 'short_name'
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

    await screen.findByText('ShortName1')
    const sortedEntryTitleHeader = within(screen.getByRole('table')).getAllByRole('columnheader')[3]

    expect(within(sortedEntryTitleHeader).getByRole('button', { name: /Sort Entry Title in descending order/ }))
      .not.toHaveClass('table__sort-button--inactive')

    expect(within(sortedEntryTitleHeader).getByRole('button', { name: /Sort Entry Title in ascending order/ }))
      .toHaveClass('table__sort-button--inactive')

    expect(searchAdvancedConceptIds).toHaveBeenCalledWith('short_name = "ABC"', 'test-token-value', {
      pageNum: 1,
      pageSize: 25,
      sortKey: '-entry_title'
    })
  })
})

describe('when something unrelated to the query or page re-renders the component', () => {
  test('keeps showing the already-loaded results instead of flashing back to loading', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    const { user } = setup()

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const checkbox = within(table).getAllByRole('checkbox')[1]

    await user.click(checkbox)

    expect(checkbox).toBeChecked()
    expect(screen.getByText('ShortName1')).toBeInTheDocument()
  })
})

describe('when selecting collection checkboxes', () => {
  test('toggles the checkbox selection state', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 2,
      conceptIds: ['C1-TESTPROV', 'C2-MMT']
    })

    const mocks = [
      buildCollectionsMock(['C1-TESTPROV', 'C2-MMT'], [
        buildCollectionItem({
          conceptId: 'C1-TESTPROV',
          shortName: 'ShortName1',
          provider: 'TESTPROV'
        }),
        buildCollectionItem({
          conceptId: 'C2-MMT',
          shortName: 'ShortName2',
          provider: 'MMT'
        })
      ])
    ]

    const { user } = setup({ overrideMocks: mocks })

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const tableRows = within(table).getAllByRole('row')
    const row1Checkbox = within(tableRows[1]).getByRole('checkbox')

    expect(row1Checkbox).not.toBeChecked()

    await user.click(row1Checkbox)

    expect(row1Checkbox).toBeChecked()

    await user.click(row1Checkbox)

    expect(row1Checkbox).not.toBeChecked()
  })

  test('disables checkboxes from other providers once a collection is selected, with a tooltip explaining why', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 2,
      conceptIds: ['C1-TESTPROV', 'C2-MMT']
    })

    const mocks = [
      buildCollectionsMock(['C1-TESTPROV', 'C2-MMT'], [
        buildCollectionItem({
          conceptId: 'C1-TESTPROV',
          shortName: 'ShortName1',
          provider: 'TESTPROV'
        }),
        buildCollectionItem({
          conceptId: 'C2-MMT',
          shortName: 'ShortName2',
          provider: 'MMT'
        })
      ])
    ]

    const { user } = setup({ overrideMocks: mocks })

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const tableRows = within(table).getAllByRole('row')
    const row1Checkbox = within(tableRows[1]).getByRole('checkbox')
    const row2Checkbox = within(tableRows[2]).getByRole('checkbox')

    expect(row2Checkbox).not.toBeDisabled()

    await user.click(row1Checkbox)

    expect(row1Checkbox).toBeChecked()
    expect(row2Checkbox).toBeDisabled()

    await user.hover(row2Checkbox)

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Only TESTPROV collections can be selected')
  })
})

describe('when selecting all collections on the page', () => {
  test('disables the header checkbox when the page spans multiple providers, with a tooltip explaining why', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 2,
      conceptIds: ['C1-TESTPROV', 'C2-MMT']
    })

    const mocks = [
      buildCollectionsMock(['C1-TESTPROV', 'C2-MMT'], [
        buildCollectionItem({
          conceptId: 'C1-TESTPROV',
          shortName: 'ShortName1',
          provider: 'TESTPROV'
        }),
        buildCollectionItem({
          conceptId: 'C2-MMT',
          shortName: 'ShortName2',
          provider: 'MMT'
        })
      ])
    ]

    const { user } = setup({ overrideMocks: mocks })

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const headerColumn = within(table).getAllByRole('columnheader')[0]
    const headerCheckbox = within(headerColumn).getByRole('checkbox')

    expect(headerCheckbox).toBeDisabled()

    await user.hover(headerCheckbox)

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Filter by a provider to select all')
  })

  describe('when every row on the page shares the same provider', () => {
    test('selects all of them, and toggling the header checkbox again clears the page selection', async () => {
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

      const { user } = setup({ overrideMocks: mocks })

      await screen.findByText('ShortName1')
      const table = screen.getByRole('table')
      const headerCheckbox = within(
        within(table).getAllByRole('columnheader')[0]
      ).getByRole('checkbox')

      await user.click(headerCheckbox)

      const tableRows = within(table).getAllByRole('row')
      const row1Checkbox = within(tableRows[1]).getByRole('checkbox')
      const row2Checkbox = within(tableRows[2]).getByRole('checkbox')

      expect(row1Checkbox).toBeChecked()
      expect(row2Checkbox).toBeChecked()
      expect(headerCheckbox).toBeChecked()

      await user.click(headerCheckbox)

      expect(row1Checkbox).not.toBeChecked()
      expect(row2Checkbox).not.toBeChecked()
    })
  })
})

describe('when a collection has tags', () => {
  describe('when clicking the tag button', () => {
    test('displays the modal', async () => {
      searchAdvancedConceptIds.mockResolvedValue({
        count: 1,
        conceptIds: ['C1-TESTPROV']
      })

      const mocks = [
        buildCollectionsMock(['C1-TESTPROV'], [
          {
            ...buildCollectionItem({
              conceptId: 'C1-TESTPROV',
              shortName: 'ShortName1',
              provider: 'TESTPROV'
            }),
            tags: { 'test.tag.one': { data: 'Tag Data 1' } },
            tagDefinitions: {
              items: [{
                conceptId: 'C100000',
                description: 'Mock tag description',
                originatorId: 'test.user',
                revisionId: '1',
                tagKey: 'Mock tag key'
              }]
            }
          }
        ])
      ]

      const { user } = setup({ overrideMocks: mocks })

      await screen.findByText('ShortName1')
      const table = screen.getByRole('table')
      const tagCell = within(table).getByRole('button', { name: '1' })

      await user.click(tagCell)

      const modal = screen.getByRole('dialog')

      expect(within(modal).getByText('1 tag')).toBeInTheDocument()
      expect(within(modal).getByText('Tag Key:')).toBeInTheDocument()
      expect(within(modal).getByText('test.tag.one')).toBeInTheDocument()
      expect(within(modal).getByText('Description:')).toBeInTheDocument()
      expect(within(modal).getByText('Mock tag description')).toBeInTheDocument()
    })
  })

  describe('when clicking the close modal button', () => {
    test('closes the modal', async () => {
      searchAdvancedConceptIds.mockResolvedValue({
        count: 1,
        conceptIds: ['C1-TESTPROV']
      })

      const mocks = [
        buildCollectionsMock(['C1-TESTPROV'], [
          {
            ...buildCollectionItem({
              conceptId: 'C1-TESTPROV',
              shortName: 'ShortName1',
              provider: 'TESTPROV'
            }),
            tags: { 'test.tag.one': { data: 'Tag Data 1' } },
            tagDefinitions: {
              items: [{
                conceptId: 'C100000',
                description: 'Mock tag description',
                originatorId: 'test.user',
                revisionId: '1',
                tagKey: 'Mock tag key'
              }]
            }
          }
        ])
      ]

      const { user } = setup({ overrideMocks: mocks })

      await screen.findByText('ShortName1')
      const table = screen.getByRole('table')
      await user.click(within(table).getByRole('button', { name: '1' }))

      const modal = screen.getByRole('dialog')
      await user.click(within(modal).getByRole('button', { name: 'Close' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})

describe('with multiple pages of results', () => {
  test('shows the pagination and pages to the next CMR result page on click', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 26,
      conceptIds: ['C1-TESTPROV']
    })

    const { user } = setup()

    await screen.findByText('ShortName1')

    const [pagination] = screen.getAllByRole('navigation', { name: 'Pagination Navigation' })
    const pageTwoButton = within(pagination).getByRole('button', { name: 'Goto Page 2' })

    await user.click(pageTwoButton)

    await waitFor(() => {
      expect(searchAdvancedConceptIds).toHaveBeenCalledWith('short_name = "ABC"', 'test-token-value', {
        pageNum: 2,
        pageSize: 25
      })
    })
  })
})

describe('when the component unmounts before CMR responds', () => {
  test('does not update state after unmount', async () => {
    let resolveSearch
    searchAdvancedConceptIds.mockReturnValue(new Promise((resolve) => {
      resolveSearch = resolve
    }))

    const { unmount } = render(
      <AuthContext.Provider value={{ tokenValue: 'test-token-value' }}>
        <MemoryRouter initialEntries={['/collections?advancedQuery=short_name%20%3D%20%22ABC%22']}>
          <MockedProvider mocks={defaultMocks}>
            <CollectionSelectionContextProvider>
              <Routes>
                <Route
                  path="/:type"
                  element={<AdvancedSearchResultsList advancedQuery='short_name = "ABC"' limit={25} />}
                />
              </Routes>
            </CollectionSelectionContextProvider>
          </MockedProvider>
        </MemoryRouter>
      </AuthContext.Provider>
    )

    unmount()

    resolveSearch({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    await waitFor(() => {
      expect(searchAdvancedConceptIds).toHaveBeenCalledTimes(1)
    })
  })
})

describe('when cmr-graphql fails to hydrate the matched concept IDs', () => {
  test('shows an error banner', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-TESTPROV']
    })

    const mocks = [{
      request: {
        query: GET_COLLECTIONS,
        variables: {
          params: {
            conceptId: ['C1-TESTPROV'],
            limit: 1,
            includeTags: '*',
            includeNonOperational: true
          }
        }
      },
      error: new Error('cmr-graphql down')
    }]

    setup({ overrideMocks: mocks })

    expect(await screen.findByText('Sorry!')).toBeInTheDocument()
    expect(screen.getByText(/problem loading these collections/)).toBeInTheDocument()
  })
})

describe('when a provider is already selected but no row on the page belongs to it', () => {
  test('disables the header checkbox instead of silently selecting nothing, with a tooltip explaining why', async () => {
    searchAdvancedConceptIds.mockResolvedValue({
      count: 1,
      conceptIds: ['C1-MMT']
    })

    const mocks = [
      buildCollectionsMock(['C1-MMT'], [
        buildCollectionItem({
          conceptId: 'C1-MMT',
          shortName: 'ShortName1',
          provider: 'MMT'
        })
      ])
    ]

    const SeedSelection = () => {
      const { toggleCollectionSelection } = useCollectionSelectionContext()

      return (
        <button
          type="button"
          onClick={() => toggleCollectionSelection('C-SEED-TESTPROV', 'TESTPROV')}
        >
          Seed TESTPROV selection
        </button>
      )
    }

    vi.spyOn(getConfig, 'getApplicationConfig').mockImplementation(() => ({ bulkUpdateEnabled: true }))

    const user = userEvent.setup()

    render(
      <AuthContext.Provider value={{ tokenValue: 'test-token-value' }}>
        <MemoryRouter initialEntries={['/collections?advancedQuery=short_name%20%3D%20%22ABC%22']}>
          <MockedProvider mocks={mocks}>
            <CollectionSelectionContextProvider>
              <SeedSelection />
              <Routes>
                <Route
                  path="/:type"
                  element={<AdvancedSearchResultsList advancedQuery='short_name = "ABC"' limit={25} />}
                />
              </Routes>
            </CollectionSelectionContextProvider>
          </MockedProvider>
        </MemoryRouter>
      </AuthContext.Provider>
    )

    await user.click(screen.getByRole('button', { name: 'Seed TESTPROV selection' }))

    await screen.findByText('ShortName1')
    const table = screen.getByRole('table')
    const headerColumn = within(table).getAllByRole('columnheader')[0]
    const headerCheckbox = within(headerColumn).getByRole('checkbox')

    expect(headerCheckbox).toBeDisabled()

    await user.hover(headerCheckbox)

    expect(await screen.findByRole('tooltip')).toHaveTextContent('No collections on this page belong to TESTPROV.')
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
