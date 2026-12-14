import { capitalize } from 'lodash-es'
import PropTypes from 'prop-types'
import React from 'react'
import {
  Navigate,
  useParams,
  useSearchParams
} from 'react-router'

import conceptTypes from '../../constants/conceptTypes'
import typeParamToHumanizedStringMap from '../../constants/typeParamToHumanizedStringMap'

import AdvancedSearchResultsList from './AdvancedSearchResultsList'
import StandardSearchResultsList from './StandardSearchResultsList'

/**
 * Renders a `SearchList` component
 *
 * Dispatches to `AdvancedSearchResultsList` when a `?advancedQuery=` param is present
 * (set by `AdvancedSearchModal`) and the concept type is Collections -- cmr-graphql
 * can't express that query -- otherwise to `StandardSearchResultsList`.
 *
 * @component
 * @example <caption>Renders a `SearchList` component</caption>
 * return (
 *   <SearchList />
 * )
 */
const SearchList = ({ limit, toggleAdvancedSearchModal }) => {
  const { type: conceptType } = useParams()
  const [searchParams] = useSearchParams()

  if (!typeParamToHumanizedStringMap[conceptType]) {
    return (
      <Navigate to="/404" replace />
    )
  }

  const formattedType = capitalize(conceptType)
  const advancedQueryParam = searchParams.get('advancedQuery')

  if (advancedQueryParam && formattedType === conceptTypes.Collections) {
    return (
      <AdvancedSearchResultsList
        advancedQuery={advancedQueryParam}
        limit={limit}
        onEditQuery={() => toggleAdvancedSearchModal(true)}
      />
    )
  }

  return (
    <StandardSearchResultsList limit={limit} />
  )
}

SearchList.defaultProps = {
  limit: 25,
  toggleAdvancedSearchModal: () => {}
}

SearchList.propTypes = {
  limit: PropTypes.number,
  toggleAdvancedSearchModal: PropTypes.func
}

export default SearchList
