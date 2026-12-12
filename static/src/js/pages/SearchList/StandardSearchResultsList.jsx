import { capitalize, startCase } from 'lodash-es'
import Col from 'react-bootstrap/Col'
import ListGroup from 'react-bootstrap/ListGroup'
import ListGroupItem from 'react-bootstrap/ListGroupItem'
import OverlayTrigger from 'react-bootstrap/OverlayTrigger'
import Row from 'react-bootstrap/Row'
import Tooltip from 'react-bootstrap/Tooltip'
import moment from 'moment'
import pluralize from 'pluralize'
import PropTypes from 'prop-types'
import React, { useCallback, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'

import { useSuspenseQuery } from '@apollo/client'

import { getApplicationConfig } from 'sharedUtils/getConfig'

import handleSort from '@/js/utils/handleSort'

import { DATE_FORMAT } from '../../constants/dateFormat'
import conceptTypeQueries from '../../constants/conceptTypeQueries'
import conceptTypes from '../../constants/conceptTypes'

import Button from '../../components/Button/Button'
import ControlledPaginatedContent from '../../components/ControlledPaginatedContent/ControlledPaginatedContent'
import CustomModal from '../../components/CustomModal/CustomModal'
import EllipsisLink from '../../components/EllipsisLink/EllipsisLink'
import EllipsisText from '../../components/EllipsisText/EllipsisText'
import For from '../../components/For/For'
import SelectAllCheckbox from '../../components/SelectAllCheckbox/SelectAllCheckbox'
import Table from '../../components/Table/Table'

import useCollectionSelectionContext from '../../hooks/useCollectionSelectionContext'

import getTagCount from '../../utils/getTagCount'

/**
 * Renders a `StandardSearchResultsList` component
 *
 * The normal keyword/provider/sort-driven collection (and other concept type) list,
 * fetched entirely through cmr-graphql via Apollo. See `SearchList` for the dispatcher
 * that chooses between this and `AdvancedSearchResultsList`.
 *
 * @component
 * @example <caption>Renders a `StandardSearchResultsList` component</caption>
 * return (
 *   <StandardSearchResultsList limit={25} />
 * )
 */
const StandardSearchResultsList = ({ limit }) => {
  const { bulkUpdateEnabled } = getApplicationConfig()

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

  const { type: conceptType } = useParams()
  const keywordParam = searchParams.get('keyword')
  const sortKeyParam = searchParams.get('sortKey')
  const providerParam = searchParams.get('provider')
  const formattedType = capitalize(conceptType)
  const activePage = parseInt(searchParams.get('page'), 10) || 1
  const offset = (activePage - 1) * limit

  let params = {
    keyword: keywordParam,
    limit,
    offset,
    provider: providerParam,
    sortKey: sortKeyParam
  }

  if (formattedType === conceptTypes.Collections) {
    params = {
      ...params,
      includeTags: '*',
      includeNonOperational: true
    }
  }

  const { data } = useSuspenseQuery(conceptTypeQueries[formattedType], {
    variables: {
      params
    }
  })

  const setPage = (nextPage) => {
    setSearchParams((currentParams) => {
      currentParams.set('page', nextPage)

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

  const { [conceptType]: concept } = data
  const { count, items } = concept
  const pageItems = items ?? []

  const selectablePageConceptIds = pageItems
    .filter(({ provider }) => !selectedProvider || provider === selectedProvider)
    .map(({ conceptId }) => conceptId)
  const selectedOnPageCount = selectablePageConceptIds.filter(
    (conceptId) => selectedCollections.includes(conceptId)
  ).length
  const allOnPageSelected = selectablePageConceptIds.length > 0
    && selectedOnPageCount === selectablePageConceptIds.length
  const someOnPageSelected = selectedOnPageCount > 0 && !allOnPageSelected

  const pageProviderCount = new Set(pageItems.map(({ provider }) => provider)).size

  // With nothing selected, a multi-provider page is ambiguous. Once a provider is locked
  // in, a page with nothing selectable on it (every row belongs to a different provider)
  // is just as unusable, even though it isn't ambiguous.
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

    // `selectCollections` only adds candidates matching the locked provider (or locks to the
    // first candidate's provider when nothing is selected yet), so passing every page item is
    // safe even when the page spans multiple providers.
    selectCollections(pageItems.map(({ conceptId, provider }) => (
      {
        conceptId,
        provider
      }
    )))
  }

  const buildEllipsisLinkCell = useCallback((cellData, rowData) => {
    const { conceptId } = rowData

    return (
      <EllipsisLink to={`/${conceptType}/${conceptId}`}>
        {cellData}
      </EllipsisLink>
    )
  }, [conceptType])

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

  const getColumnState = () => {
    if (formattedType === conceptTypes.Collections) {
      return [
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
    }

    if (formattedType === conceptTypes.Visualizations || formattedType === conceptTypes.Citations) {
      return [
        {
          className: 'col-auto',
          dataAccessorFn: buildEllipsisLinkCell,
          dataKey: 'name',
          sortFn,
          title: 'Short Name'
        },
        {
          align: 'center',
          className: 'col-auto text-nowrap',
          dataKey: 'providerId',
          sortFn,
          title: 'Provider'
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
    }

    return [
      {
        className: 'col-auto',
        dataAccessorFn: buildEllipsisLinkCell,
        dataKey: 'name',
        sortFn,
        title: 'Name'
      },
      {
        className: 'col-auto',
        dataAccessorFn: buildEllipsisTextCell,
        dataKey: 'longName',
        sortFn,
        title: 'Long Name'
      },
      {
        align: 'center',
        className: 'col-auto text-nowrap',
        dataKey: 'providerId',
        sortFn,
        title: 'Provider'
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
  }

  const columns = getColumnState()

  const activeTagModalCollection = items?.find((item) => (
    item.conceptId === tagModalActiveCollection
  ))

  let queryMessages = []

  if (keywordParam) {
    queryMessages = [...queryMessages, `Keyword: “${keywordParam}”`]
  }

  if (providerParam) {
    queryMessages = [...queryMessages, `Provider “${providerParam}”`]
  }

  if (sortKeyParam) {
    const isAscending = sortKeyParam.includes('-')
    queryMessages = [...queryMessages, `sorted by “${startCase(sortKeyParam.replace('-', ''))}” ${isAscending ? '(ascending)' : ''}`]
  }

  const secondaryTitle = queryMessages.join(', ')

  return (
    <>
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
                // Checks to see if any filters are provided so that they display in the pagination message
                const hasFilter = !!keywordParam || !!sortKeyParam

                const paginationMessage = `${totalPages > 1 ? `${firstResultPosition}-${lastResultPosition} of` : ''} ${count} `
                    + `${hasFilter ? 'matching ' : ''}${pluralize(conceptType, concept.count)}`
                    + `${secondaryTitle ? ` for: ${secondaryTitle}` : ''}`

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
                      count={count}
                      data={items}
                      generateCellKey={({ conceptId }, dataKey) => `column_${dataKey}_${conceptId}`}
                      generateRowKey={({ conceptId }) => `row_${conceptId}`}
                      id="search-results-table"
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
              <>
                <h3 className="fw-bolder h5">{}</h3>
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
              </>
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

StandardSearchResultsList.defaultProps = {
  limit: 25
}

StandardSearchResultsList.propTypes = {
  limit: PropTypes.number
}

export default StandardSearchResultsList
