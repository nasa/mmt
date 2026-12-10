import errorLogger from './errorLogger'
import parseAdvancedQuery from './parseAdvancedQuery'
import postAdvancedSearchRequest from './postAdvancedSearchRequest'

/**
 * Gets the count of CMR collections matching a `parseAdvancedQuery` query, via the
 * `cmr-hits` response header -- no need to fetch the collections themselves. A bad
 * query throws (not returns null), distinguishing parse errors from network/CMR failures.
 * @param {String} queryText A parseAdvancedQuery query string.
 * @param {String} [tokenValue] The user's EDL token.
 * @returns {Promise<Number|null>} The match count, or null on failure.
 * @example
 * await getAdvancedSearchCount('short_name = "ABC"', token) // => 42
 */
const getAdvancedSearchCount = async (queryText, tokenValue) => {
  const parsedQuery = parseAdvancedQuery(queryText)

  try {
    const response = await postAdvancedSearchRequest(parsedQuery, 'application/json', tokenValue)

    if (!response.ok) {
      throw new Error(`CMR returned ${response.status} while counting collections`)
    }

    return Number(response.headers.get('cmr-hits')) || 0
  } catch (error) {
    errorLogger(error, 'getAdvancedSearchCount: fetchCollectionCount')

    return null
  }
}

export default getAdvancedSearchCount
