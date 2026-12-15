import Col from 'react-bootstrap/Col'
import ListGroup from 'react-bootstrap/ListGroup'
import ListGroupItem from 'react-bootstrap/ListGroupItem'
import OverlayTrigger from 'react-bootstrap/OverlayTrigger'
import Row from 'react-bootstrap/Row'
import Tooltip from 'react-bootstrap/Tooltip'
import moment from 'moment'
import pluralize from 'pluralize'
import PropTypes from 'prop-types'
import React, {
  useCallback,
  useEffect,
  useState
} from 'react'
import { useSearchParams } from 'react-router'
import { FaPen } from 'react-icons/fa'

import { useQuery } from '@apollo/client'

import { getApplicationConfig } from 'sharedUtils/getConfig'

import handleSort from '@/js/utils/handleSort'

import { DATE_FORMAT } from '../../constants/dateFormat'

import { GET_COLLECTIONS } from '../../operations/queries/getCollections'

import Button from '../../components/Button/Button'
import ControlledPaginatedContent from '../../components/ControlledPaginatedContent/ControlledPaginatedContent'
import CustomModal from '../../components/CustomModal/CustomModal'
import EllipsisLink from '../../components/EllipsisLink/EllipsisLink'
import EllipsisText from '../../components/EllipsisText/EllipsisText'
import ErrorBanner from '../../components/ErrorBanner/ErrorBanner'
import For from '../../components/For/For'
import LoadingTable from '../../components/LoadingTable/LoadingTable'
import SelectAllCheckbox from '../../components/SelectAllCheckbox/SelectAllCheckbox'
import Table from '../../components/Table/Table'

import useAuthContext from '../../hooks/useAuthContext'
import useCollectionSelectionContext from '../../hooks/useCollectionSelectionContext'

import getTagCount from '../../utils/getTagCount'
import searchAdvancedConceptIds from '../../utils/searchAdvancedConceptIds'
import toCmrSortKey from '../../utils/toCmrSortKey'

import './AdvancedSearchResultsList.scss'

/**
 * Renders an `AdvancedSearchResultsList` component
 *
 * Filters the collection list by a `parseAdvancedQuery` and/or/not query (the Advanced
 * Search modal's `?advancedQuery=` param), which cmr-graphql can't express. CMR owns
 * paging/ranking/sorting: `searchAdvancedConceptIds` asks CMR for the current page's
 * concept IDs and total count (translating the UI's `sortKey` to CMR's snake_case form
 * via `toCmrSortKey`), then cmr-graphql's `collections(params: { conceptId })` fetches
 * full row data for just those IDs -- re-sorted client-side since that lookup doesn't
 * preserve input order -- so this reuses the standard table, just sourced differently.
 *
 * @component
 * @example <caption>Renders an `AdvancedSearchResultsList` component</caption>
 * return (
 *   <AdvancedSearchResultsList advancedQuery='short_name = "ABC"' limit={25} />
 * )
 */
const AdvancedSearchResultsList = ({ advancedQuery, limit, onEditQuery }) => {
  const { bulkUpdateEnabled } = getApplicationConfig()
  const { tokenValue } = useAuthContext()

  const [searchParams, setSearchParams] = useSearchParams()
  const [showTagModal, setShowTagModal] = useState(false)
  const [tagModalActiveCollection, setTagModalActiveCollection] = useState(null)

  const {
    deselectCollections,
    selectCollections,
    selectedCollections,
    selectedProvider,
    toggleCollectionSelection
  } = useCollectionSelectionContext()

  const activePage = parseInt(searchParams.get('page'), 10) || 1
  const sortKeyParam = searchParams.get('sortKey')
  const cmrSortKey = toCmrSortKey(sortKeyParam)

  const [idsState, setIdsState] = useState({
    status: 'loading',
    count: 0,
    conceptIds: [],
    errorMessage: null,
    key: null
  })

  // Identifies which request idsState belongs to, so a render with new inputs (e.g. a
  // just-changed advancedQuery) but not-yet-updated idsState is treated as loading
  // instead of showing the previous query's results under the new query's label.
  const requestKey = [advancedQuery, activePage, limit, tokenValue, cmrSortKey].join('|')

  useEffect(() => {
    let cancelled = false

    setIdsState((previous) => ({
      ...previous,
      status: 'loading',
      key: requestKey
    }))

    searchAdvancedConceptIds(advancedQuery, tokenValue, {
      pageNum: activePage,
      pageSize: limit,
      sortKey: cmrSortKey
    })
      .then((result) => {
        if (cancelled) return

        if (!result) {
          setIdsState({
            status: 'error',
            count: 0,
            conceptIds: [],
            errorMessage: 'There was a problem searching CMR. Please try again.',
            key: requestKey
          })

          return
        }

        setIdsState({
          status: 'success',
          count: result.count,
          conceptIds: result.conceptIds,
          errorMessage: null,
          key: requestKey
        })
      })
      .catch((error) => {
        if (cancelled) return

        setIdsState({
          status: 'error',
          count: 0,
          conceptIds: [],
          errorMessage: error.message,
          key: requestKey
        })
      })

    return () => {
      cancelled = true
    }
  }, [advancedQuery, activePage, limit, tokenValue, cmrSortKey])

  const { conceptIds } = idsState
  const skipCollectionsQuery = idsState.status !== 'success' || conceptIds.length === 0

  const {
    data,
    loading: collectionsLoading,
    error: collectionsError
  } = useQuery(GET_COLLECTIONS, {
    variables: {
      params: {
        conceptId: conceptIds,
        limit: conceptIds.length || 1,
        includeTags: '*',
        includeNonOperational: true
      }
    },
    skip: skipCollectionsQuery
  })

  const setPage = (nextPage) => {
    setSearchParams((currentParams) => {
      currentParams.set('page', nextPage)

      return Object.fromEntries(currentParams)
    })
  }

  const clearAdvancedQuery = () => {
    setSearchParams((currentParams) => {
      currentParams.delete('advancedQuery')
      currentParams.delete('page')

      return Object.fromEntries(currentParams)
    })
  }

  const toggleTagModal = (show, conceptId) => {
    if (show) {
      setShowTagModal(true)
      setTagModalActiveCollection(conceptId)

      return
    }

    setShowTagModal(false)
    setTagModalActiveCollection(null)
  }

  const buildEllipsisLinkCell = useCallback((cellData, rowData) => {
    const { conceptId } = rowData

    return (
      <EllipsisLink to={`/collections/${conceptId}`}>
        {cellData}
      </EllipsisLink>
    )
  }, [])

  const buildCheckboxCell = useCallback((cellData, rowData) => {
    const { conceptId, provider } = rowData
    const isSelected = selectedCollections.includes(conceptId)
    const isDisabled = !!selectedProvider && selectedProvider !== provider

    return (
      <OverlayTrigger
        overlay={
          // eslint-disable-next-line react/no-unstable-nested-components
          (overlayProps) => (
            <Tooltip id="collection-checkbox-tooltip" {...overlayProps}>
              {`Only ${selectedProvider} collections can be selected`}
            </Tooltip>
          )
        }
        placement="top"
        trigger={isDisabled ? ['hover', 'focus'] : []}
      >
        <span>
          <input
            aria-label={`Select collection ${conceptId}`}
            checked={isSelected}
            className="form-check-input"
            disabled={isDisabled}
            onChange={() => toggleCollectionSelection(conceptId, provider)}
            type="checkbox"
          />
        </span>
      </OverlayTrigger>
    )
  }, [selectedCollections, selectedProvider, toggleCollectionSelection])

  const buildEllipsisTextCell = useCallback((cellData) => (
    <EllipsisText>
      {cellData}
    </EllipsisText>
  ), [])

  const sortFn = useCallback((key, order) => {
    // Must be captured before going into handleSort which automatically deletes these
    const currentSearchParams = new URLSearchParams(window.location.search)
    const currentProviderParam = currentSearchParams.get('provider')
    const currentPageParam = currentSearchParams.get('page')
    const currentKeywordParam = currentSearchParams.get('keyword')
    handleSort(
      currentProviderParam,
      currentPageParam,
      currentKeywordParam,
      setSearchParams,
      key,
      order
    )
  }, [])

  const buildTagCell = useCallback((cellData, rowData) => {
    const tagCount = getTagCount(cellData)

    if (!tagCount) return <span className="p-1 d-block text-end w-100">0</span>

    return (
      <Button
        className="p-1 fw-bold w-100 justify-content-end text-end"
        naked
        variant="link"
        onClick={
          () => {
            toggleTagModal(true, rowData.conceptId)
          }
        }
      >
        {`${tagCount}`}
      </Button>
    )
  }, [])

  const isRequestStale = idsState.key !== requestKey
  const loading = idsState.status === 'loading' || isRequestStale || (!skipCollectionsQuery && collectionsLoading)
  const errorMessage = idsState.status === 'error'
    ? idsState.errorMessage
    : (collectionsError && 'There was a problem loading these collections. Please try again.')

  // Rendered above the loading/error/results states alike -- the modal can't clear an
  // active query itself (an empty query is rejected as invalid), so Edit/Clear here are
  // the only way back into the modal or back to a standard search, even while loading or errored.
  const filterBar = (
    <Row className="mb-3">
      <Col>
        <div className="advanced-search-filter-bar bg-light-dark d-inline-flex align-items-start gap-3 border rounded px-3 py-2">
          <span className="advanced-search-filter-bar__label text-secondary small fw-bold text-nowrap pt-1">
            Advanced search
          </span>
          <span className="advanced-search-filter-bar__query bg-white border rounded font-monospace small px-2 py-1">
            {advancedQuery}
          </span>
          <Button
            className="flex-shrink-0"
            Icon={FaPen}
            iconTitle="Edit query"
            onClick={onEditQuery}
            size="sm"
            variant="primary"
          >
            Edit
          </Button>
          <Button
            className="flex-shrink-0"
            onClick={clearAdvancedQuery}
            size="sm"
            variant="outline-secondary"
          >
            Clear
          </Button>
        </div>
      </Col>
    </Row>
  )

  if (loading) {
    return (
      <>
        {filterBar}
        <LoadingTable />
      </>
    )
  }

  if (errorMessage) {
    return (
      <>
        {filterBar}
        <ErrorBanner message={errorMessage} />
      </>
    )
  }

  const graphqlItems = data?.collections?.items ?? []
  const orderIndex = new Map(conceptIds.map((conceptId, index) => [conceptId, index]))
  const items = [...graphqlItems].sort(
    (itemA, itemB) => orderIndex.get(itemA.conceptId) - orderIndex.get(itemB.conceptId)
  )

  const { count } = idsState

  const selectablePageConceptIds = items
    .filter(({ provider }) => !selectedProvider || provider === selectedProvider)
    .map(({ conceptId }) => conceptId)
  const selectedOnPageCount = selectablePageConceptIds.filter(
    (conceptId) => selectedCollections.includes(conceptId)
  ).length
  const allOnPageSelected = selectablePageConceptIds.length > 0
    && selectedOnPageCount === selectablePageConceptIds.length
  const someOnPageSelected = selectedOnPageCount > 0 && !allOnPageSelected

  const pageProviderCount = new Set(items.map(({ provider }) => provider)).size

  const selectAllDisabled = selectedProvider
    ? selectablePageConceptIds.length === 0
    : pageProviderCount > 1

  let selectAllDisabledReason = null

  if (selectAllDisabled) {
    selectAllDisabledReason = selectedProvider
      ? `No collections on this page belong to ${selectedProvider}.`
      : 'Filter by a provider to select all'
  }

  const handleSelectAllChange = () => {
    if (allOnPageSelected) {
      deselectCollections(selectablePageConceptIds)

      return
    }

    selectCollections(items.map(({ conceptId, provider }) => (
      {
        conceptId,
        provider
      }
    )))
  }

  const columns = [
    ...(bulkUpdateEnabled ? [{
      align: 'center',
      className: 'col-auto table__checkbox-column',
      dataAccessorFn: buildCheckboxCell,
      dataKey: 'conceptId',
      title: (
        <SelectAllCheckbox
          ariaLabel="Select all collections on this page"
          checked={allOnPageSelected}
          disabled={selectAllDisabled}
          indeterminate={someOnPageSelected}
          onChange={handleSelectAllChange}
          title={selectAllDisabledReason}
        />
      )
    }] : []),
    {
      className: 'col-auto',
      dataAccessorFn: buildEllipsisLinkCell,
      dataKey: 'shortName',
      sortFn,
      title: 'Short Name'
    },
    {
      align: 'end',
      className: 'col-auto text-nowrap',
      dataKey: 'version',
      title: 'Version'
    },
    {
      className: 'col-auto',
      dataAccessorFn: buildEllipsisTextCell,
      dataKey: 'title',
      sortFn,
      sortKey: 'entryTitle',
      title: 'Entry Title'
    },
    {
      align: 'center',
      className: 'col-auto text-nowrap',
      dataKey: 'provider',
      sortFn,
      title: 'Provider'
    },
    {
      align: 'end',
      className: 'col-auto text-nowrap',
      dataKey: 'granules.count',
      title: 'Granule Count'
    },
    {
      align: 'end',
      className: 'col-auto text-nowrap',
      dataAccessorFn: buildTagCell,
      dataKey: 'tagDefinitions',
      title: 'Tags'
    },
    {
      align: 'end',
      className: 'col-auto text-nowrap',
      dataAccessorFn: (cellData) => moment.utc(cellData).format(DATE_FORMAT),
      dataKey: 'revisionDate',
      sortFn,
      title: 'Last Modified (UTC)'
    }
  ]

  const activeTagModalCollection = items.find((item) => (
    item.conceptId === tagModalActiveCollection
  ))

  return (
    <>
      {filterBar}
      <Row>
        <Col sm={12}>
          <ControlledPaginatedContent
            activePage={activePage}
            count={count}
            limit={limit}
            setPage={setPage}
          >
            {
              ({
                firstResultPosition,
                lastResultPosition,
                pagination,
                totalPages
              }) => {
                const paginationMessage = `${totalPages > 1 ? `${firstResultPosition}-${lastResultPosition} of` : ''} ${count} `
                    + `matching ${pluralize('collection', count)}`

                return (
                  <>
                    <Row className="d-flex justify-content-between align-items-center mb-4">
                      <Col className="flex-grow-1" xs="auto">
                        {
                          !!count && (
                            <span className="text-secondary fw-bolder">{paginationMessage}</span>
                          )
                        }
                      </Col>
                      {
                        totalPages > 1 && (
                          <Col xs="auto">
                            {pagination}
                          </Col>
                        )
                      }
                    </Row>
                    <Table
                      columns={columns}
                      data={items}
                      generateCellKey={({ conceptId }, dataKey) => `column_${dataKey}_${conceptId}`}
                      generateRowKey={({ conceptId }) => `row_${conceptId}`}
                      id="advanced-search-results-table"
                      limit={limit}
                      noDataMessage="No results"
                      sortKey={sortKeyParam}
                    />
                    {
                      totalPages > 1 && (
                        <Row>
                          <Col xs="12" className="pt-4 d-flex align-items-center justify-content-center">
                            <div>
                              {pagination}
                            </div>
                          </Col>
                        </Row>
                      )
                    }
                  </>
                )
              }
            }
          </ControlledPaginatedContent>
        </Col>
      </Row>
      <CustomModal
        actions={
          [{
            label: 'Close',
            onClick: () => toggleTagModal(false),
            variant: 'primary'
          }]
        }
        header={activeTagModalCollection?.tags && `${Object.keys(activeTagModalCollection.tags).length} ${pluralize('tag', Object.keys(activeTagModalCollection.tags).length)}`}
        message={
          (
            activeTagModalCollection && (
              <ListGroup>
                <For each={Object.keys(activeTagModalCollection.tags)}>
                  {
                    (tagKey, index) => {
                      const { tagDefinitions } = activeTagModalCollection
                      const { items: tagItems } = tagDefinitions
                      const { description } = tagItems[index]

                      return (
                        <ListGroupItem key={tagKey}>
                          <dl>
                            <dt>Tag Key:</dt>
                            <dd>{tagKey}</dd>
                            <dt>Description:</dt>
                            <dd>
                              {description}
                            </dd>
                          </dl>
                        </ListGroupItem>
                      )
                    }
                  }
                </For>
              </ListGroup>
            )
          )
        }
        show={showTagModal}
        size="lg"
        toggleModal={toggleTagModal}
      />
    </>
  )
}

AdvancedSearchResultsList.defaultProps = {
  limit: 25,
  onEditQuery: () => {}
}

AdvancedSearchResultsList.propTypes = {
  advancedQuery: PropTypes.string.isRequired,
  limit: PropTypes.number,
  onEditQuery: PropTypes.func
}

export default AdvancedSearchResultsList
