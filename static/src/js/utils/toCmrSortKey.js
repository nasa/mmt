const CMR_SORT_KEYS_BY_UI_KEY = {
  shortName: 'short_name',
  entryTitle: 'entry_title',
  provider: 'provider',
  revisionDate: 'revision_date'
}

/**
 * Translates the UI's camelCase `sortKey` (e.g. `-entryTitle`) into CMR's snake_case
 * form (e.g. `-entry_title`) -- cmr-graphql normally does this, but Advanced Search
 * sends `sort_key` straight to CMR's REST API, bypassing cmr-graphql.
 * @param {String} [uiSortKey] The URL's `sortKey` param value.
 * @returns {String|undefined} The matching CMR sort key, or undefined if unmatched/falsy.
 * @example
 * toCmrSortKey('-entryTitle') // => '-entry_title'
 */
const toCmrSortKey = (uiSortKey) => {
  if (!uiSortKey) return undefined

  const isDescending = uiSortKey.startsWith('-')
  const key = isDescending ? uiSortKey.slice(1) : uiSortKey

  const cmrKey = CMR_SORT_KEYS_BY_UI_KEY[key]

  if (!cmrKey) return undefined

  return isDescending ? `-${cmrKey}` : cmrKey
}

export default toCmrSortKey
