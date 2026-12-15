import React, {
  Suspense,
  useCallback,
  useEffect,
  useState
} from 'react'
import {
  useNavigate,
  useParams,
  useSearchParams
} from 'react-router'
import {
  capitalize,
  isNil,
  omitBy,
  orderBy
} from 'lodash-es'
import PropTypes from 'prop-types'

import {
  FaSearch,
  FaExclamationCircle,
  FaSlidersH
} from 'react-icons/fa'

import Alert from 'react-bootstrap/Alert'
import ButtonGroup from 'react-bootstrap/ButtonGroup'
import Dropdown from 'react-bootstrap/Dropdown'
import DropdownMenu from 'react-bootstrap/DropdownMenu'
import Form from 'react-bootstrap/Form'
import FormControl from 'react-bootstrap/FormControl'
import FormGroup from 'react-bootstrap/FormGroup'
import FormLabel from 'react-bootstrap/FormLabel'
import FormSelect from 'react-bootstrap/FormSelect'
import InputGroup from 'react-bootstrap/InputGroup'
import OverlayTrigger from 'react-bootstrap/OverlayTrigger'
import Spinner from 'react-bootstrap/Spinner'
import Tooltip from 'react-bootstrap/Tooltip'

import { useQuery } from '@apollo/client'
import { GET_PROVIDERS } from '@/js/operations/queries/getProviders'
import AdvancedSearchModal from '@/js/components/AdvancedSearchModal/AdvancedSearchModal'
import Button from '@/js/components/Button/Button'
import For from '@/js/components/For/For'
import getHumanizedNameFromTypeParam from '../../utils/getHumanizedNameFromTypeParam'

import ErrorBoundary from '../../components/ErrorBoundary/ErrorBoundary'
import LoadingTable from '../../components/LoadingTable/LoadingTable'
import Page from '../../components/Page/Page'
import PageHeader from '../../components/PageHeader/PageHeader'
import SearchList from '../SearchList/SearchList'

const SearchBar = ({ showAdvancedSearchModal, toggleAdvancedSearchModal }) => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { type: searchTypeFromPath } = useParams()
  const [searchProvider, setSearchProvider] = useState()
  // Set the input with the value from the keyword search param if one exists
  const [searchKeyword, setSearchKeyword] = useState(searchParams.get('keyword') || '')

  const isCollectionSearch = searchTypeFromPath === 'collections'

  const placeholderText = searchTypeFromPath.toLowerCase() === 'citations'
    ? 'Search by science keyword'
    : 'Enter a search term'

  const keywordParam = searchParams.get('keyword') || ''
  const providerParam = searchParams.get('provider') || undefined
  const advancedQueryParam = searchParams.get('advancedQuery')

  // Keeps the standard keyword/provider inputs in sync with the URL, including
  // resetting them when Advanced Search takes over. Depends only on the actual filter
  // values and advanced mode, so an unsubmitted draft survives a sort/page-only change.
  useEffect(() => {
    setSearchKeyword(keywordParam)
    setSearchProvider(providerParam)
  }, [keywordParam, providerParam, advancedQueryParam])

  const {
    data: providersData,
    loading: providersLoading,
    error: providersError
  } = useQuery(GET_PROVIDERS)

  // Callback for the search input change
  const onSearchChange = (e) => {
    const { target: { value } } = e
    setSearchKeyword(value)
  }

  // Callback for submitting the search form
  const onSearchSubmit = () => {
    const allParams = {
      keyword: searchKeyword,
      provider: searchProvider
    }

    // Remove any null search params
    const prunedParams = omitBy(allParams, isNil)
    const params = new URLSearchParams(prunedParams)
    // Navigate to the search params with any of the defined params in the url
    navigate(`/${searchTypeFromPath}?${params.toString()}`)
  }

  // Callback for changing the provider select value
  const onSearchProviderChange = useCallback((e) => {
    setSearchProvider(e.target.value)
  }, [])

  return (
    <div>
      <Form
        className="d-flex flex-row"
        onSubmit={
          (e) => {
            onSearchSubmit()
            e.preventDefault()
          }
        }
      >
        <FormGroup>
          <InputGroup>
            <FormLabel className="visually-hidden" htmlFor="search_mmt">
              Search
            </FormLabel>
            <FormControl
              id="search_mmt"
              style={
                {
                  width: '16rem'
                }
              }
              className="rounded-start-1"
              type="text"
              placeholder={placeholderText}
              value={searchKeyword}
              onChange={onSearchChange}
            />
            <Dropdown align="end" as={ButtonGroup}>
              <Button
                className="d-flex align-items-center"
                variant="primary"
                onClick={onSearchSubmit}
                type="submit"
              >
                <FaSearch className="me-2" />
                Search
              </Button>
              <Dropdown.Toggle
                split
                variant="primary"
                id="search-options-dropdown"
                aria-label="Search Options"
              />
              <DropdownMenu
                id="search-options-dropdown"
                className="bg-light-dark p-3 shadow"
              >
                <div style={{ width: '15rem ' }}>
                  <FormLabel className="d-block mb-1 small">
                    Select a provider
                  </FormLabel>
                  {
                    providersLoading && (
                      <div className="d-flex align-items-center gap-2">
                        <Spinner size="sm" />
                        Loading available providers...
                      </div>
                    )
                  }
                  {
                    !providersLoading && providersError && (
                      <Alert
                        className="d-flex align-items-center gap-2 mb-0"
                        variant="danger"
                      >
                        <FaExclamationCircle title="An exclamation point in a circle" />
                        There was an error loading available providers
                      </Alert>
                    )
                  }
                  {
                    !providersLoading && !providersError && (
                      <FormSelect
                        name="provider"
                        value={searchProvider || ''}
                        onChange={onSearchProviderChange}
                      >
                        <option value="">Search all providers</option>
                        {
                          !providersLoading && !providersError && (
                            <For
                              each={
                                orderBy(
                                  providersData.providers.items,
                                  ['providerId'],
                                  ['asc']
                                )
                              }
                            >
                              {
                                ({ providerId, shortName }) => (
                                  <option key={shortName} value={providerId}>
                                    {providerId}
                                  </option>
                                )
                              }
                            </For>
                          )
                        }
                      </FormSelect>
                    )
                  }
                </div>
              </DropdownMenu>
            </Dropdown>
          </InputGroup>
        </FormGroup>
        {
          isCollectionSearch && (
            <OverlayTrigger
              overlay={
                // eslint-disable-next-line react/no-unstable-nested-components
                (overlayProps) => (
                  <Tooltip id="advanced-search-filters-tooltip" {...overlayProps}>
                    Build an advanced query to filter collections
                  </Tooltip>
                )
              }
              placement="top"
              trigger={['hover']}
            >
              <span
                className="d-flex align-items-center flex-shrink-0 ms-1"
                style={
                  {
                    width: '2.625rem',
                    height: '2.625rem'
                  }
                }
              >
                <Button
                  className="justify-content-center w-100 h-100"
                  variant="primary"
                  onClick={() => toggleAdvancedSearchModal(true)}
                  Icon={FaSlidersH}
                  iconTitle="Advanced search filters"
                  iconOnly
                >
                  Advanced search filters
                </Button>
              </span>
            </OverlayTrigger>
          )
        }
      </Form>
      {
        isCollectionSearch && (
          <AdvancedSearchModal
            show={showAdvancedSearchModal}
            toggleModal={toggleAdvancedSearchModal}
          />
        )
      }
    </div>
  )
}

SearchBar.propTypes = {
  showAdvancedSearchModal: PropTypes.bool.isRequired,
  toggleAdvancedSearchModal: PropTypes.func.isRequired
}

/**
 * Renders a SearchPageHeader component
 *
 * @component
 * @example <caption>Render a SearchPageHeader</caption>
 * return (
 *   <SearchPageHeader />
 * )
 */

const SearchPageHeader = ({ showAdvancedSearchModal, toggleAdvancedSearchModal }) => {
  const { type: conceptType } = useParams()

  return (
    <PageHeader
      title={`All ${capitalize(getHumanizedNameFromTypeParam(conceptType))}s`}
      pageType="secondary"
      beforeActions={
        (
          <SearchBar
            showAdvancedSearchModal={showAdvancedSearchModal}
            toggleAdvancedSearchModal={toggleAdvancedSearchModal}
          />
        )
      }
      breadcrumbs={
        [
          {
            label: `${capitalize(getHumanizedNameFromTypeParam(conceptType))}s`,
            active: true
          }
        ]
      }
    />
  )
}

SearchPageHeader.propTypes = {
  showAdvancedSearchModal: PropTypes.bool.isRequired,
  toggleAdvancedSearchModal: PropTypes.func.isRequired
}

/**
 * Renders a `SearchPage` component
 *
 * Owns the Advanced Search modal's open state so both the header's filter button and the
 * results list's "Edit" control (on an already-active advanced query) can open the same modal.
 *
 * @component
 * @example <caption>Renders a `SearchPage` component</caption>
 * return (
 *   <SearchPage />
 * )
 */
const SearchPage = () => {
  const [showAdvancedSearchModal, setShowAdvancedSearchModal] = useState(false)

  const toggleAdvancedSearchModal = (nextState) => setShowAdvancedSearchModal(nextState)

  return (
    <Page
      pageType="secondary"
      header={
        (
          <SearchPageHeader
            showAdvancedSearchModal={showAdvancedSearchModal}
            toggleAdvancedSearchModal={toggleAdvancedSearchModal}
          />
        )
      }
    >
      <ErrorBoundary>
        <Suspense fallback={<LoadingTable />}>
          <SearchList toggleAdvancedSearchModal={toggleAdvancedSearchModal} />
        </Suspense>
      </ErrorBoundary>
    </Page>
  )
}

export default SearchPage
