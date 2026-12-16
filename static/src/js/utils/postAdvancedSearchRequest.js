import { getApplicationConfig } from '../../../../sharedUtils/getConfig'

/**
 * POSTs a parsed `parseAdvancedQuery` condition to CMR's `/search/collections`. CMR
 * accepts `page_num`/`page_size`/`sort_key` on the URL alongside the condition body --
 * unlike flat filters like `has_granules`, which it rejects in that combination.
 * @param {{ condition: Object }} parsedQuery The parsed query to search with.
 * @param {String} accept The `Accept` header to send.
 * @param {String} [tokenValue] The user's EDL token.
 * @param {{ pageNum?: Number, pageSize?: Number, sortKey?: String }} [paging] Paging/sort params.
 * @returns {Promise<Response>} The raw fetch Response.
 * @example
 * await postAdvancedSearchRequest({ condition: { short_name: 'ABC' } }, 'application/json', token, { pageNum: 1, pageSize: 25 })
 */
const postAdvancedSearchRequest = (parsedQuery, accept, tokenValue, paging = {}) => {
  const { cmrHost, env } = getApplicationConfig()
  const isLocalDev = env === 'development'

  const headers = {
    'Content-Type': 'application/json',
    Accept: accept,
    'Client-Id': `eed-mmt-${env}`
  }

  if (tokenValue) {
    headers.Authorization = isLocalDev ? tokenValue : `Bearer ${tokenValue}`
  }

  const { pageNum, pageSize, sortKey } = paging
  const searchParams = new URLSearchParams()
  if (pageNum) searchParams.set('page_num', pageNum)
  if (pageSize) searchParams.set('page_size', pageSize)
  if (sortKey) searchParams.set('sort_key', sortKey)

  const queryString = searchParams.toString()
  const url = `${cmrHost}/search/collections${queryString ? `?${queryString}` : ''}`

  return fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(parsedQuery)
  })
}

export default postAdvancedSearchRequest
