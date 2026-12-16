import React, { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import {
  useNavigate,
  useParams,
  useSearchParams
} from 'react-router'

import Alert from 'react-bootstrap/Alert'
import Collapse from 'react-bootstrap/Collapse'
import FormControl from 'react-bootstrap/FormControl'
import FormLabel from 'react-bootstrap/FormLabel'
import FormText from 'react-bootstrap/FormText'

import Button from '@/js/components/Button/Button'
import CustomModal from '@/js/components/CustomModal/CustomModal'
import parseAdvancedQuery from '@/js/utils/parseAdvancedQuery'

import './AdvancedSearchModal.scss'

const EXAMPLE_QUERIES = [
  {
    query: 'short_name = "ABC"',
    description: 'Exact match on a field'
  },
  {
    query: 'short_name ~= "ABC?23*"',
    description: 'Wildcard match ("*" for any run of characters, "?" for a single one)'
  },
  {
    query: 'platform.short_name = "Aqua" or platform.short_name = "Terra"',
    description: 'Match either value with or'
  },
  {
    query: '(platform.short_name = "Aqua" or platform.short_name = "Terra") and instrument.short_name = "MODIS" and not short_name ~= "*TEST*"',
    description: 'Combine fields with and/or/not, and parentheses to group'
  },
  {
    query: 'bounding_box = [-45, 15, 0, 25]',
    description: 'Spatial search (west, south, east, north)'
  },
  {
    query: 'temporal.start_date = "2020-01-01T00:00:00Z" and temporal.end_date = "2020-12-31T23:59:59Z"',
    description: 'Temporal range search'
  }
]

/**
 * @typedef {Object} AdvancedSearchModalProps
 * @property {Boolean} show Boolean that displays or hides the modal.
 * @property {Function} toggleModal A callback function called when the modal is closed with a boolean representing its next state.
 */

/**
 * Renders an `AdvancedSearchModal` component.
 *
 * Validates the query text against `parseAdvancedQuery`'s syntax, then navigates to
 * `?advancedQuery=<query>` so the main collection list searches and displays the results
 * -- this component doesn't search or render results itself. It re-reads that same URL
 * param each time it opens rather than owning the query text, so the main list's "Clear"
 * button blanks the field with no direct wiring needed.
 *
 * @param {AdvancedSearchModalProps} props
 * @component
 * @example <caption>Render an AdvancedSearchModal</caption>
 * return (
 *   <AdvancedSearchModal
 *      show={showAdvancedSearchModal}
 *      toggleModal={setShowAdvancedSearchModal}
 *   />
 * )
 */
const AdvancedSearchModal = ({ show, toggleModal }) => {
  const navigate = useNavigate()
  const { type: searchTypeFromPath } = useParams()
  const [searchParams] = useSearchParams()

  const [queryText, setQueryText] = useState('')
  const [searchError, setSearchError] = useState(null)
  const [showExamples, setShowExamples] = useState(false)

  useEffect(() => {
    if (show) {
      setQueryText(searchParams.get('advancedQuery') || '')
      setSearchError(null)
    }
  }, [show])

  const onQueryTextChange = (event) => {
    const { target: { value } } = event

    setQueryText(value)
    setSearchError(null)
  }

  const onSearchClick = () => {
    let parsedQuery

    try {
      parsedQuery = parseAdvancedQuery(queryText)
    } catch (error) {
      setSearchError(error.message)

      return
    }

    // eslint-disable-next-line no-console
    console.log('Parsed collection query:', JSON.stringify(parsedQuery, null, 2))

    setSearchError(null)
    navigate(`/${searchTypeFromPath}?advancedQuery=${encodeURIComponent(queryText)}`)
    toggleModal(false)
  }

  const onDismiss = () => {
    setSearchError(null)
    toggleModal(false)
  }

  return (
    <CustomModal
      show={show}
      toggleModal={onDismiss}
      header="Advanced Search"
      size="xl"
      message={
        (
          <>
            <FormLabel className="d-block mb-1 small fw-bold" htmlFor="advanced_search_query">
              Advanced search query
            </FormLabel>
            <FormControl
              id="advanced_search_query"
              as="textarea"
              rows={4}
              className="font-monospace advanced-search-modal__query-textarea"
              placeholder='short_name = "ABC"'
              value={queryText}
              onChange={onQueryTextChange}
            />
            <FormText muted className="d-block">
              {'Combine fields with and, or, not. '}
              <a
                href="https://wiki.earthdata.nasa.gov/spaces/CMR/pages/81072344/Metadata+Management+Tool+MMT+User+s+Guide#MetadataManagementTool(MMT)User'sGuide-AdvancedCollectionQuerySyntax"
                target="_blank"
                rel="noreferrer"
              >
                See query syntax in the User&apos;s Guide
              </a>
              {' · '}
              <Button
                className="advanced-search-modal__examples-toggle p-0 align-baseline"
                naked
                variant="link"
                onClick={() => setShowExamples(!showExamples)}
              >
                {showExamples ? 'Hide examples' : 'Show examples'}
              </Button>
            </FormText>
            <Collapse in={showExamples} unmountOnExit>
              <div className="mt-2">
                <dl className="advanced-search-modal__examples mb-0 small">
                  {
                    EXAMPLE_QUERIES.map(({ query, description }) => (
                      <React.Fragment key={query}>
                        <dt className="font-monospace">{query}</dt>
                        <dd className="text-secondary">{description}</dd>
                      </React.Fragment>
                    ))
                  }
                </dl>
              </div>
            </Collapse>
            {
              searchError && (
                <Alert className="mt-3 mb-0" variant="danger">
                  {searchError}
                </Alert>
              )
            }
          </>
        )
      }
      actions={
        [
          {
            label: 'Cancel',
            variant: 'light-dark',
            onClick: onDismiss
          },
          {
            label: 'Search',
            variant: 'primary',
            onClick: onSearchClick
          }
        ]
      }
    />
  )
}

AdvancedSearchModal.propTypes = {
  show: PropTypes.bool.isRequired,
  toggleModal: PropTypes.func.isRequired
}

export default AdvancedSearchModal
