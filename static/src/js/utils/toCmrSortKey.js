const CMR_SORT_KEYS_BY_UI_KEY = {
  shortName: 'short_name',
  entryTitle: 'entry_title',
  provider: 'provider',
  revisionDate: 'revision_date'
}

/**
 * Translates the UI's camelCase `sortKey` into CMR's snake_case form -- cmr-graphql
 * normally does this, but Advanced Search bypasses it. Also inverts the leading `-`,
 * since the UI treats it as ascending (`Table.jsx`), the opposite of CMR's convention.
 * @param {String} [uiSortKey] The URL's `sortKey` param value.
 * @returns {String|undefined} The matching CMR sort key, or undefined if unmatched/falsy.
 * @example
 * toCmrSortKey('-entryTitle') // => 'entry_title'
 */
const toCmrSortKey = (uiSortKey) => {
  if (!uiSortKey) return undefined

  const isUiAscending = uiSortKey.startsWith('-')
  const key = isUiAscending ? uiSortKey.slice(1) : uiSortKey

  if (!Object.hasOwn(CMR_SORT_KEYS_BY_UI_KEY, key)) return undefined

  const cmrKey = CMR_SORT_KEYS_BY_UI_KEY[key]

  return isUiAscending ? cmrKey : `-${cmrKey}`
}

export default toCmrSortKey
