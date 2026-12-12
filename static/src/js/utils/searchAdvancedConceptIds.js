import errorLogger from './errorLogger'
import parseAdvancedQuery from './parseAdvancedQuery'
import postAdvancedSearchRequest from './postAdvancedSearchRequest'

/**
 * Searches CMR for one page of concept IDs matching a `parseAdvancedQuery` query --
 * CMR owns paging/ranking here, not cmr-graphql. A bad query throws (not returns null),
 * so callers can tell "didn't parse" apart from "network/CMR failure". CMR rejecting
 * the (valid-looking) query also throws, with CMR's own validation message, so callers
 * can tell "query CMR rejected" apart from "network/CMR failure" too.
 * @param {String} queryText A parseAdvancedQuery query string.
 * @param {String} [tokenValue] The user's EDL token.
 * @param {{ pageNum: Number, pageSize: Number, sortKey?: String }} paging Page, size, and optional CMR sort key.
 * @returns {Promise<{ count: Number, conceptIds: String[] }|null>} Total count + this page's IDs, or null on failure.
 * @example
 * await searchAdvancedConceptIds('short_name = "ABC"', token, { pageNum: 1, pageSize: 25 })
 * // => { count: 42, conceptIds: ['C1-PROV', 'C2-PROV'] }
 */
const searchAdvancedConceptIds = async (queryText, tokenValue, paging) => {
  const parsedQuery = parseAdvancedQuery(queryText)

  let response
  try {
    response = await postAdvancedSearchRequest(
      parsedQuery,
      'application/json',
      tokenValue,
      paging
    )
  } catch (error) {
    errorLogger(error, 'searchAdvancedConceptIds: fetchCollectionSearch')

    return null
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const cmrMessage = body?.errors?.join(' ')

    const error = new Error(cmrMessage || `CMR returned ${response.status} while searching collections`)
    errorLogger(error, 'searchAdvancedConceptIds: fetchCollectionSearch')

    throw error
  }

  try {
    const count = Number(response.headers.get('cmr-hits')) || 0
    const { feed } = await response.json()
    const { entry = [] } = feed

    return {
      count,
      conceptIds: entry.map(({ id }) => id)
    }
  } catch (error) {
    errorLogger(error, 'searchAdvancedConceptIds: fetchCollectionSearch')

    return null
  }
}

export default searchAdvancedConceptIds
