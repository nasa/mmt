const FIELD_KIND = {
  SCALAR_BOTH: 'scalarBoth',
  SCALAR_PATTERN_ONLY: 'scalarPatternOnly',
  SCALAR_PLAIN: 'scalarPlain',
  SCALAR_DATE_TIME: 'scalarDateTime',
  NESTED: 'nested',
  BOUNDING_BOX: 'boundingBox',
  TEMPORAL: 'temporal',
  UNSUPPORTED: 'unsupported'
}

const FIELD_DEFINITIONS = {
  entry_title: FIELD_KIND.SCALAR_BOTH,
  entry_id: FIELD_KIND.SCALAR_BOTH,
  provider: FIELD_KIND.SCALAR_BOTH,
  short_name: FIELD_KIND.SCALAR_BOTH,
  updated_since: FIELD_KIND.SCALAR_DATE_TIME,
  version: FIELD_KIND.SCALAR_BOTH,
  processing_level_id: FIELD_KIND.SCALAR_BOTH,
  concept_id: FIELD_KIND.SCALAR_PATTERN_ONLY,
  tag: FIELD_KIND.NESTED,
  platform: FIELD_KIND.NESTED,
  instrument: FIELD_KIND.NESTED,
  sensor: FIELD_KIND.SCALAR_BOTH,
  project: FIELD_KIND.SCALAR_BOTH,
  data_center: FIELD_KIND.NESTED,
  archive_center: FIELD_KIND.NESTED,
  spatial_keyword: FIELD_KIND.SCALAR_BOTH,
  location_keyword: FIELD_KIND.NESTED,
  two_d_coordinate_system_name: FIELD_KIND.SCALAR_BOTH,
  horizontal_data_resolution_range: FIELD_KIND.SCALAR_PLAIN,
  keyword: FIELD_KIND.SCALAR_PLAIN,
  science_keywords: FIELD_KIND.NESTED,
  bounding_box: FIELD_KIND.BOUNDING_BOX,
  doi: FIELD_KIND.SCALAR_BOTH,
  temporal: FIELD_KIND.TEMPORAL,
  additional_attribute_name: FIELD_KIND.UNSUPPORTED,
  additional_attribute_value: FIELD_KIND.UNSUPPORTED,
  additional_attribute_range: FIELD_KIND.UNSUPPORTED
}

const NESTED_SUBFIELDS = {
  platform: ['category', 'series_entity', 'short_name', 'long_name', 'uuid', 'ignore_case', 'pattern', 'any'],
  instrument: ['category', 'class', 'type', 'subtype', 'short_name', 'long_name', 'uuid', 'ignore_case', 'pattern', 'any'],
  data_center: ['level_0', 'level_1', 'level_2', 'level_3', 'short_name', 'long_name', 'url', 'uuid', 'ignore_case', 'pattern', 'any'],
  archive_center: ['level_0', 'level_1', 'level_2', 'level_3', 'short_name', 'long_name', 'url', 'uuid', 'ignore_case', 'pattern', 'any'],
  location_keyword: ['category', 'type', 'subregion_1', 'subregion_2', 'subregion_3', 'uuid', 'detailed_location', 'ignore_case', 'pattern', 'any'],
  science_keywords: ['category', 'topic', 'term', 'variable_level_1', 'variable_level_2', 'variable_level_3', 'detailed_variable', 'uuid', 'ignore_case', 'pattern', 'any'],
  tag: ['tag_key', 'originator_id', 'pattern'],
  bounding_box: ['north', 'south', 'east', 'west'],
  temporal: ['start_date', 'end_date', 'recurring_start_day', 'recurring_end_day', 'exclude_boundary']
}

const BOUNDING_BOX_ARRAY_ORDER = ['west', 'south', 'east', 'north']

const TEMPORAL_SUBFIELD_TYPES = {
  start_date: 'dateTime',
  end_date: 'dateTime',
  recurring_start_day: 'number',
  recurring_end_day: 'number',
  exclude_boundary: 'boolean'
}

const BOOLEAN_SUBFIELDS = new Set(['ignore_case', 'pattern'])

const TOKEN_LABELS = {
  AND: "'and'",
  OR: "'or'",
  NOT: "'not'",
  LPAREN: "'('",
  RPAREN: "')'",
  LBRACKET: "'['",
  RBRACKET: "']'",
  COMMA: "','",
  EQ: "'='",
  PATTERN_EQ: "'~='",
  FIELD: 'a field name',
  STRING: 'a quoted string',
  BOOLEAN: "'true' or 'false'",
  NUMBER: 'a number'
}

// Formats a token for an error message, e.g. "Expected ')' but found 'and'." Falls back
// to TOKEN_LABELS for token types that don't carry their own value.
// Example: describeToken({ type: 'STRING', value: 'ABC' }) => '"ABC"'
const describeToken = (token) => {
  if (!token) return 'end of input'
  if (token.type === 'STRING') return `"${token.value}"`
  if (token.type === 'FIELD') return `'${token.value}'`
  if (token.type === 'BOOLEAN' || token.type === 'NUMBER') return String(token.value)

  return TOKEN_LABELS[token.type] || token.type
}

const SINGLE_CHAR_TOKENS = {
  '(': 'LPAREN',
  ')': 'RPAREN',
  '[': 'LBRACKET',
  ']': 'RBRACKET',
  ',': 'COMMA'
}

// Reads the quoted string starting at `input[start]` (the opening quote). Returns the
// unescaped value and the index just past the closing quote.
// Example: readStringLiteral('short_name = "AB\\"C"', 13) => { value: 'AB"C', end: 20 }
const readStringLiteral = (input, start) => {
  const { length } = input
  let j = start + 1
  let value = ''
  let closed = false

  while (j < length && !closed) {
    const current = input[j]

    if (current === '\\' && (input[j + 1] === '"' || input[j + 1] === '\\')) {
      value += input[j + 1]
      j += 2
    } else if (current === '"') {
      closed = true
      j += 1
    } else {
      value += current
      j += 1
    }
  }

  if (!closed) {
    throw new Error(`Unterminated string literal starting at position ${start}.`)
  }

  return {
    value,
    end: j
  }
}

// Reads the word (keyword, boolean, or field path) starting at `input[start]`. Returns
// its token and the index just past it.
// Example: readWord('and short_name = "A"', 0) => { token: { type: 'AND' }, end: 3 }
const readWord = (input, start) => {
  const { length } = input
  let j = start + 1
  while (j < length && /[A-Za-z0-9_.]/.test(input[j])) {
    j += 1
  }

  const word = input.slice(start, j)
  if (/^\.|\.$|\.\./.test(word)) {
    throw new Error(`Invalid field path '${word}'.`)
  }

  const lower = word.toLowerCase()
  let token
  if (lower === 'and') token = { type: 'AND' }
  else if (lower === 'or') token = { type: 'OR' }
  else if (lower === 'not') token = { type: 'NOT' }
  else if (lower === 'true') {
    token = {
      type: 'BOOLEAN',
      value: true
    }
  } else if (lower === 'false') {
    token = {
      type: 'BOOLEAN',
      value: false
    }
  } else {
    token = {
      type: 'FIELD',
      value: word
    }
  }

  return {
    token,
    end: j
  }
}

const NUMBER_REGEX = /^-?\d+(?:\.\d+)?/

// Reads the number starting at `input[start]`. Returns its token and the index just past it.
// Example: readNumber('-45, 15]', 0) => { token: { type: 'NUMBER', value: -45 }, end: 3 }
const readNumber = (input, start) => {
  const match = NUMBER_REGEX.exec(input.slice(start))
  if (!match) {
    throw new Error(`Invalid number at position ${start}.`)
  }

  return {
    token: {
      type: 'NUMBER',
      value: Number(match[0])
    },
    end: start + match[0].length
  }
}

// Splits query text into AND/OR/NOT/TRUE/FALSE/FIELD/STRING/NUMBER tokens plus ( ) [ ] , = ~=.
// Example: tokenize('short_name ~= "A*"')
// => [{ type: 'FIELD', value: 'short_name' }, { type: 'PATTERN_EQ' }, { type: 'STRING', value: 'A*' }]
const tokenize = (input) => {
  const tokens = []
  const { length } = input
  let i = 0

  while (i < length) {
    const char = input[i]

    if (/\s/.test(char)) {
      i += 1
    } else if (SINGLE_CHAR_TOKENS[char]) {
      tokens.push({ type: SINGLE_CHAR_TOKENS[char] })
      i += 1
    } else if (char === '~' && input[i + 1] === '=') {
      tokens.push({ type: 'PATTERN_EQ' })
      i += 2
    } else if (char === '=') {
      tokens.push({ type: 'EQ' })
      i += 1
    } else if (char === '"') {
      const { value, end } = readStringLiteral(input, i)
      tokens.push({
        type: 'STRING',
        value
      })

      i = end
    } else if (/[A-Za-z_]/.test(char)) {
      const { token, end } = readWord(input, i)
      tokens.push(token)
      i = end
    } else if (char === '-' || /[0-9]/.test(char)) {
      const { token, end } = readNumber(input, i)
      tokens.push(token)
      i = end
    } else {
      throw new Error(`Unexpected character '${char}' at position ${i}.`)
    }
  }

  return tokens
}

// Throws if a bounding_box component is out of its valid range (longitudes +/-180,
// latitudes +/-90).
// Example: validateBoundingBoxComponent('west', -200) throws "'west' must be between -180 and 180, got -200."
const validateBoundingBoxComponent = (name, value) => {
  const isLongitude = name === 'west' || name === 'east'
  const min = isLongitude ? -180 : -90
  const max = isLongitude ? 180 : 90

  if (value < min || value > max) {
    throw new Error(`'${name}' must be between ${min} and ${max}, got ${value}.`)
  }
}

// Throws if a bounding_box's south latitude exceeds its north -- unlike longitude, which
// legitimately wraps across the antimeridian (west > east is a valid box), latitude never
// wraps, so south > north can only describe an empty, inverted box.
// Example: validateBoundingBoxLatitudeOrder(25, 15) throws "'bounding_box' needs south (25) less than or equal to north (15)."
const validateBoundingBoxLatitudeOrder = (south, north) => {
  if (south > north) {
    throw new Error(`'bounding_box' needs south (${south}) less than or equal to north (${north}).`)
  }
}

const DATE_TIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/

// True for a full date-time CMR's schema accepts (date + time + offset) for
// start_date/end_date/updated_since -- a date-only string like '2020-01-01' passes the
// grammar but CMR rejects it, so this catches that before the query ever reaches CMR.
// Example: isValidDateTimeString('2020-01-01T00:00:00.123+05:00') => true; isValidDateTimeString('2020-01-01') => false
const isValidDateTimeString = (value) => DATE_TIME_REGEX.test(value)

// Reconciles '~=' and an explicit '[pattern=...]' into one value (or throws if they
// disagree); undefined means neither was used, so callers can omit 'pattern' entirely.
// Example: resolvePattern(true, { pattern: false }) throws "'~=' implies pattern:true, which conflicts with '[pattern=false]'."
const resolvePattern = (isPatternOperator, options) => {
  if (options.pattern !== undefined) {
    if (isPatternOperator && options.pattern !== true) {
      throw new Error(`'~=' implies pattern:true, which conflicts with '[pattern=${options.pattern}]'.`)
    }

    return options.pattern
  }

  return isPatternOperator ? true : undefined
}

// Resolves one parsed comparison into its CollectionJSONQueryLanguage condition fragment.
// Example: buildLeafCondition({ fieldPath: 'platform.short_name', isPatternOperator: true, value: 'A*', valueType: 'string', options: {} })
// => { platform: { short_name: 'A*', pattern: true } }
const buildLeafCondition = ({
  fieldPath,
  isPatternOperator,
  value,
  valueType,
  options
}) => {
  const [topField, subField, ...rest] = fieldPath.split('.')

  if (!Object.hasOwn(FIELD_DEFINITIONS, topField)) {
    throw new Error(`Unknown field '${topField}'.`)
  }

  const kind = FIELD_DEFINITIONS[topField]

  if (kind === FIELD_KIND.UNSUPPORTED) {
    throw new Error(`Field '${topField}' isn't supported by this parser (its CMR query shape needs more than a simple equality match).`)
  }

  if (kind === FIELD_KIND.BOUNDING_BOX) {
    if (isPatternOperator || Object.keys(options).length > 0) {
      throw new Error(`'${topField}' doesn't support pattern/ignore_case options.`)
    }

    if (!subField) {
      if (rest.length > 0 || valueType !== 'numberArray') {
        throw new Error(`'${topField}' expects either '${topField} = [west, south, east, north]' or a subfield like '${topField}.north'.`)
      }

      if (value.length !== 4) {
        throw new Error(`'${topField} = [...]' needs exactly 4 numbers: west, south, east, north (got ${value.length}).`)
      }

      value.forEach((component, index) => (
        validateBoundingBoxComponent(BOUNDING_BOX_ARRAY_ORDER[index], component)
      ))

      const [, south,, north] = value
      validateBoundingBoxLatitudeOrder(south, north)

      return { [topField]: value }
    }

    if (rest.length > 0) {
      throw new Error(`Field path '${fieldPath}' is too deep — '${topField}' only takes one subfield, e.g. '${topField}.north'.`)
    }

    const allowedBoxSubfields = NESTED_SUBFIELDS[topField]
    if (!allowedBoxSubfields.includes(subField)) {
      throw new Error(`Unknown subfield '${subField}' for '${topField}'. Expected one of: ${allowedBoxSubfields.join(', ')}.`)
    }

    if (valueType !== 'number') {
      throw new Error(`'${fieldPath}' expects a number.`)
    }

    validateBoundingBoxComponent(subField, value)

    return { [topField]: { [subField]: value } }
  }

  if (kind === FIELD_KIND.TEMPORAL) {
    if (rest.length > 0) {
      throw new Error(`Field path '${fieldPath}' is too deep — '${topField}' only takes one subfield, e.g. '${topField}.start_date'.`)
    }

    if (!subField) {
      throw new Error(`Field '${topField}' requires a subfield, e.g. '${topField}.start_date'.`)
    }

    const allowedTemporalSubfields = NESTED_SUBFIELDS[topField]
    if (!allowedTemporalSubfields.includes(subField)) {
      throw new Error(`Unknown subfield '${subField}' for '${topField}'. Expected one of: ${allowedTemporalSubfields.join(', ')}.`)
    }

    if (isPatternOperator || Object.keys(options).length > 0) {
      throw new Error(`'${topField}' doesn't support pattern/ignore_case options.`)
    }

    const expectedType = TEMPORAL_SUBFIELD_TYPES[subField]
    const isDateTime = expectedType === 'dateTime'
    const expectedValueType = isDateTime ? 'string' : expectedType

    if (valueType !== expectedValueType) {
      throw new Error(`'${fieldPath}' expects a ${expectedValueType === 'string' ? 'quoted string' : expectedValueType}.`)
    }

    if (isDateTime && !isValidDateTimeString(value)) {
      throw new Error(`'${fieldPath}' expects a full date-time like '2020-01-01T00:00:00Z', got '${value}'.`)
    }

    const isRecurringDay = subField === 'recurring_start_day' || subField === 'recurring_end_day'
    if (isRecurringDay && (!Number.isInteger(value) || value < 0 || value > 366)) {
      throw new Error(`'${fieldPath}' must be an integer between 0 and 366, got ${value}.`)
    }

    return { [topField]: { [subField]: value } }
  }

  if (kind === FIELD_KIND.NESTED) {
    if (rest.length > 0) {
      throw new Error(`Field path '${fieldPath}' is too deep — '${topField}' only takes one subfield, e.g. '${topField}.short_name'.`)
    }

    if (!subField) {
      throw new Error(`Field '${topField}' requires a subfield, e.g. '${topField}.short_name'.`)
    }

    const allowedSubfields = NESTED_SUBFIELDS[topField]
    if (!allowedSubfields.includes(subField)) {
      throw new Error(`Unknown subfield '${subField}' for '${topField}'. Expected one of: ${allowedSubfields.join(', ')}.`)
    }

    const expectsBoolean = BOOLEAN_SUBFIELDS.has(subField)

    if (expectsBoolean) {
      if (isPatternOperator || Object.keys(options).length > 0) {
        throw new Error(`'${fieldPath}' doesn't support pattern/ignore_case options.`)
      }

      if (valueType !== 'boolean') {
        throw new Error(`'${fieldPath}' expects a 'true'/'false' value.`)
      }

      return { [topField]: { [subField]: value } }
    }

    if (valueType !== 'string') {
      throw new Error(`'${fieldPath}' expects a quoted string value.`)
    }

    if (options.ignore_case !== undefined && !allowedSubfields.includes('ignore_case')) {
      throw new Error(`'${topField}' doesn't support 'ignore_case' (its subfields are: ${allowedSubfields.join(', ')}).`)
    }

    // `~=`/bracket options apply as sibling keys on the same nested object -- e.g.
    // `platform.short_name ~= "A*"` merges to { platform: { short_name: "A*", pattern: true } },
    // the same shape as writing `platform.short_name = "A*" and platform.pattern = true`.
    const pattern = resolvePattern(isPatternOperator, options)
    const { ignore_case: ignoreCase } = options

    if (pattern === undefined && ignoreCase === undefined) {
      return { [topField]: { [subField]: value } }
    }

    const subFieldCondition = { [subField]: value }
    if (pattern !== undefined) subFieldCondition.pattern = pattern
    if (ignoreCase !== undefined) subFieldCondition.ignore_case = ignoreCase

    return { [topField]: subFieldCondition }
  }

  if (subField) {
    throw new Error(`Field '${topField}' doesn't take a subfield ('${fieldPath}').`)
  }

  if (valueType !== 'string') {
    throw new Error(`'${topField}' expects a quoted string value.`)
  }

  if (kind === FIELD_KIND.SCALAR_PLAIN) {
    if (isPatternOperator || Object.keys(options).length > 0) {
      throw new Error(`'${topField}' doesn't support pattern/ignore_case options.`)
    }

    return { [topField]: value }
  }

  if (kind === FIELD_KIND.SCALAR_DATE_TIME) {
    if (isPatternOperator || Object.keys(options).length > 0) {
      throw new Error(`'${topField}' doesn't support pattern/ignore_case options.`)
    }

    if (!isValidDateTimeString(value)) {
      throw new Error(`'${topField}' expects a full date-time like '2020-01-01T00:00:00Z', got '${value}'.`)
    }

    return { [topField]: value }
  }

  if (kind === FIELD_KIND.SCALAR_PATTERN_ONLY) {
    if (options.ignore_case !== undefined) {
      throw new Error(`'${topField}' searches are always case sensitive — 'ignore_case' isn't supported.`)
    }

    const pattern = resolvePattern(isPatternOperator, options)
    if (pattern === undefined) {
      return { [topField]: value }
    }

    return {
      [topField]: {
        value,
        pattern
      }
    }
  }

  // FIELD_KIND.SCALAR_BOTH
  const pattern = resolvePattern(isPatternOperator, options)
  const { ignore_case: ignoreCase } = options

  if (pattern === undefined && ignoreCase === undefined) {
    return { [topField]: value }
  }

  const condition = { value }
  if (pattern !== undefined) condition.pattern = pattern
  if (ignoreCase !== undefined) condition.ignore_case = ignoreCase

  return { [topField]: condition }
}

// Flattens nested `and` wrapper nodes (never `or`/`not`) so a parenthesized AND group's
// pieces can still merge with outer siblings -- AND is associative, so this is safe.
// Example: flattenAndNodes([{ and: [a, b] }, c]) => [a, b, c]
const flattenAndNodes = (items) => items.flatMap((item) => {
  const keys = Object.keys(item)

  return (keys.length === 1 && keys[0] === 'and' && Array.isArray(item.and))
    ? flattenAndNodes(item.and)
    : [item]
})

const OPTION_KEYS = ['pattern', 'ignore_case']

// CMR's own defaults when an option is omitted (CollectionJSONQueryLanguage.json):
// ignore_case defaults to true, pattern has no explicit default but is off unless set.
const OPTION_DEFAULTS = {
  pattern: false,
  ignore_case: true
}

// A nested leaf is a pure option leaf when all its subfield keys are 'pattern'/'ignore_case'
// (e.g. 'platform.pattern = true' alone), unlike one riding along via '~=' or a bracket option.
// Example: isPureOptionLeaf({ pattern: true }) => true; isPureOptionLeaf({ short_name: 'A', pattern: true }) => false
const isPureOptionLeaf = (props) => {
  const keys = Object.keys(props)

  return keys.length > 0 && keys.every((key) => BOOLEAN_SUBFIELDS.has(key))
}

// Tracks which pattern/ignore_case keys a pure option leaf declared group-wide, keyed by
// object identity so a parenthesized AND group's merge result keeps that provenance when
// it later merges with an outer group (parenthesizing must not change an AND's result).
const declaredOptionsByProps = new WeakMap()

const getDeclaredOptions = (props) => declaredOptionsByProps.get(props) || {}

// Merges sibling `and` leaves on a nested field, gated on matching options so one leaf's
// option doesn't spread to a sibling that didn't ask for it. A field keeps every candidate
// object (not just the latest), so a same-subfield conflict starts a new one instead of hiding it.
// Example: mergeAndSiblings([{ platform: { short_name: 'A' } }, { platform: { long_name: 'Alpha' } }]) => [{ platform: { short_name: 'A', long_name: 'Alpha' } }]
const mergeAndSiblings = (items) => {
  const merged = []
  const candidatesByField = new Map()

  flattenAndNodes(items).forEach((item) => {
    const [field] = Object.keys(item)
    const isNestedLeaf = Object.keys(item).length === 1
      && !!NESTED_SUBFIELDS[field]
      && typeof item[field] === 'object'
      && !Array.isArray(item[field])

    if (!isNestedLeaf) {
      merged.push(item)

      return
    }

    const newProps = item[field]
    const isPureOption = isPureOptionLeaf(newProps)
    const candidates = candidatesByField.get(field)

    if (!candidates) {
      const declaredOptions = isPureOption ? { ...newProps } : getDeclaredOptions(newProps)

      candidatesByField.set(field, [{
        index: merged.length,
        declaredOptions
      }])

      declaredOptionsByProps.set(newProps, declaredOptions)
      merged.push(item)

      return
    }

    // A pure option leaf (e.g. 'platform.pattern = true' alone) applies group-wide, so
    // it always merges into the most recently touched candidate.
    if (isPureOption) {
      const candidate = candidates[candidates.length - 1]
      const existingProps = merged[candidate.index][field]

      Object.entries(newProps).forEach(([key, value]) => {
        if (key in existingProps && existingProps[key] !== value) {
          throw new Error(`Conflicting value for '${field}.${key}' in an 'and' expression — use 'or' instead if either value should match.`)
        }

        existingProps[key] = value
        candidate.declaredOptions[key] = value
      })

      return
    }

    const mergedIntoCandidate = candidates.some((candidate) => {
      const existingProps = merged[candidate.index][field]
      const { declaredOptions } = candidate

      const optionsCompatible = OPTION_KEYS.every((key) => {
        const incoming = key in newProps ? newProps[key] : declaredOptions[key]
        const existing = existingProps[key]

        const effectiveIncoming = incoming === undefined ? OPTION_DEFAULTS[key] : incoming
        const effectiveExisting = existing === undefined ? OPTION_DEFAULTS[key] : existing

        return effectiveIncoming === effectiveExisting
      })

      if (!optionsCompatible) return false

      const conflictingKey = Object.keys(newProps).find((key) => (
        key in existingProps && existingProps[key] !== newProps[key]
      ))

      if (!conflictingKey) {
        Object.assign(existingProps, newProps)

        return true
      }

      // A multi-valued CMR nested field (platform, instrument, ...) can have more than one
      // matching entry, so a same-subfield conflict here means a new entry, not an error --
      // unlike bounding_box/temporal, which aren't arrays and can't be split that way.
      if (existingProps.pattern !== true && FIELD_DEFINITIONS[field] !== FIELD_KIND.NESTED) {
        throw new Error(`Conflicting value for '${field}.${conflictingKey}' in an 'and' expression — use 'or' instead if either value should match.`)
      }

      return false
    })

    if (mergedIntoCandidate) return

    const declaredOptions = getDeclaredOptions(newProps)

    candidates.push({
      index: merged.length,
      declaredOptions
    })

    declaredOptionsByProps.set(newProps, declaredOptions)
    merged.push(item)
  })

  return merged
}

// Walks the final condition tree and throws on any object-shaped `bounding_box` leaf
// missing a corner -- the array form is already checked for exactly 4 numbers at parse time.
// Example: validateBoundingBoxCompleteness({ bounding_box: { west: -45 } }) throws "'bounding_box' needs all of north, south, east, and west together (missing: north, south, east)."
const validateBoundingBoxCompleteness = (node) => {
  const keys = Object.keys(node)
  const [key] = keys

  if (keys.length !== 1) return

  if ((key === 'and' || key === 'or') && Array.isArray(node[key])) {
    node[key].forEach(validateBoundingBoxCompleteness)
  } else if (key === 'not') {
    validateBoundingBoxCompleteness(node.not)
  } else if (key === 'bounding_box' && typeof node.bounding_box === 'object' && !Array.isArray(node.bounding_box)) {
    const missing = BOUNDING_BOX_ARRAY_ORDER.filter((corner) => !(corner in node.bounding_box))
    if (missing.length > 0) {
      throw new Error(`'bounding_box' needs all of north, south, east, and west together (missing: ${missing.join(', ')}).`)
    }

    const { south, north } = node.bounding_box
    validateBoundingBoxLatitudeOrder(south, north)
  }
}

// Walks the final (post-merge) condition tree and throws on a nested field leaf left
// with nothing but pattern/ignore_case -- those don't specify what to match on their own.
// Example: validateNestedLeafHasSubfield({ platform: { pattern: true } }) throws "'platform' needs a searchable subfield..."
const validateNestedLeafHasSubfield = (node) => {
  const keys = Object.keys(node)
  const [key] = keys

  if (keys.length !== 1) return

  if ((key === 'and' || key === 'or') && Array.isArray(node[key])) {
    node[key].forEach(validateNestedLeafHasSubfield)
  } else if (key === 'not') {
    validateNestedLeafHasSubfield(node.not)
  } else if (
    NESTED_SUBFIELDS[key]
    && typeof node[key] === 'object'
    && !Array.isArray(node[key])
    && isPureOptionLeaf(node[key])
  ) {
    throw new Error(`'${key}' needs a searchable subfield (e.g. '${key}.short_name') alongside its pattern/ignore_case option -- an option alone doesn't specify what to match.`)
  }
}

/**
 * Parses a simple text query into a CMR CollectionJSONQueryLanguage document
 * (https://cmr.earthdata.nasa.gov/search/site/CollectionJSONQueryLanguage.json).
 *
 * Supported grammar:
 *   expr       := orExpr
 *   orExpr     := andExpr ('or' andExpr)*
 *   andExpr    := notExpr ('and' notExpr)*
 *   notExpr    := 'not' notExpr | primary
 *   primary    := '(' orExpr ')' | comparison
 *   comparison := fieldPath ('=' | '~=') value ('[' option (',' option)* ']')?
 *   value      := string | 'true' | 'false' | number | '[' number (',' number)* ']'
 *   fieldPath  := identifier ('.' identifier)*
 *   option     := ('pattern' | 'ignore_case') '=' ('true' | 'false')
 *
 * `fieldPath` may be a top-level scalar field (e.g. `short_name`) or a nested field's
 * subfield (e.g. `platform.short_name`, `platform.any`, `platform.pattern`,
 * `temporal.start_date`, `bounding_box.north`). `~=` is shorthand for `[pattern=true]`.
 * `bounding_box` also takes its schema's 4-number array form directly, e.g.
 * `bounding_box = [-45, 15, 0, 25]` (west, south, east, north).
 * 'and'/'or'/'not'/'true'/'false' are case-insensitive.
 *
 * Not supported (the schema needs more than a single equality comparison for these):
 * additional_attribute_name/value/range.
 *
 * @example
 * parseAdvancedQuery('platform.short_name = "ERF" and short_name = "ABC" and not keyword = "XYZ"')
 * // => { condition: { and: [{ platform: { short_name: 'ERF' } }, { short_name: 'ABC' }, { not: { keyword: 'XYZ' } }] } }
 * @example
 * parseAdvancedQuery('bounding_box = [-45, 15, 0, 25] and science_keywords.category = "EARTH SCIENCE"')
 * // => { condition: { and: [{ bounding_box: [-45, 15, 0, 25] }, { science_keywords: { category: 'EARTH SCIENCE' } }] } }
 * @param {string} input The query text to parse.
 * @returns {{ condition: Object }} A document matching the CollectionJSONQueryLanguage schema.
 */
const parseAdvancedQuery = (input) => {
  if (typeof input !== 'string' || !input.trim()) {
    throw new Error('Query text must be a non-empty string.')
  }

  const tokens = tokenize(input)
  let pos = 0

  // Looks at the type of the next unconsumed token without consuming it, so the grammar
  // rules below can decide which production to take.
  // Example: with tokens [{ type: 'FIELD' }, { type: 'EQ' }] and pos 1, peekType() => 'EQ'
  const peekType = () => (tokens[pos] ? tokens[pos].type : 'EOF')

  // Consumes the next token if it matches `type`, advancing `pos`; otherwise throws a
  // "Expected X but found Y." parse error.
  // Example: with tokens [{ type: 'AND' }] and pos 0, consume('EQ') throws "Expected '=' but found 'and'."
  const consume = (type) => {
    const token = tokens[pos]
    if (!token || token.type !== type) {
      throw new Error(`Expected ${TOKEN_LABELS[type] || type} but found ${describeToken(token)}.`)
    }

    pos += 1

    return token
  }

  // Recursive-descent parser. Methods are hung off `parse` (rather than being separate
  // function declarations) purely so the mutual recursion below (or -> and -> not ->
  // primary -> (or | comparison)) doesn't trip no-use-before-define.
  const parse = {}

  // Grammar rule orExpr := andExpr ('or' andExpr)* -- binds loosest, e.g. 'a and b or c'
  // groups as '(a and b) or c'.
  // Example: parse.or() over 'a or b' => { or: [a, b] }
  parse.or = () => {
    const items = [parse.and()]
    while (peekType() === 'OR') {
      consume('OR')
      items.push(parse.and())
    }

    return items.length === 1 ? items[0] : { or: items }
  }

  // Grammar rule andExpr := notExpr ('and' notExpr)* -- binds tighter than 'or'. Adjacent
  // `and` leaves on the same nested field are folded by `mergeAndSiblings`.
  // Example: parse.and() over 'a and b' => { and: [a, b] }
  parse.and = () => {
    const items = [parse.not()]
    while (peekType() === 'AND') {
      consume('AND')
      items.push(parse.not())
    }

    const merged = mergeAndSiblings(items)

    return merged.length === 1 ? merged[0] : { and: merged }
  }

  // Grammar rule notExpr := 'not' notExpr | primary -- recursive, so 'not not x' parses
  // (as a double negation) rather than being rejected.
  // Example: parse.not() over 'not short_name = "A"' => { not: { short_name: 'A' } }
  parse.not = () => {
    if (peekType() === 'NOT') {
      consume('NOT')

      return { not: parse.not() }
    }

    return parse.primary()
  }

  // Grammar rule primary := '(' orExpr ')' | comparison -- '(...)' re-enters at `or` (the
  // loosest rule), so a group can contain a full and/or/not expression.
  // Example: parse.primary() over '(a or b)' => { or: [a, b] }
  parse.primary = () => {
    if (peekType() === 'LPAREN') {
      consume('LPAREN')
      const node = parse.or()
      consume('RPAREN')

      return node
    }

    return parse.comparison()
  }

  // Grammar rule option := ('pattern' | 'ignore_case') '=' ('true' | 'false') -- the
  // bracketed, comma-separated option list following a comparison's value, e.g. '[pattern=true]'.
  // Example: parse.options() over '[pattern=true, ignore_case=false]' => { pattern: true, ignore_case: false }
  parse.options = () => {
    const options = {}

    consume('LBRACKET')

    let more = true
    while (more) {
      const optionField = consume('FIELD')
      if (optionField.value !== 'pattern' && optionField.value !== 'ignore_case') {
        throw new Error(`Unknown option '${optionField.value}' — expected 'pattern' or 'ignore_case'.`)
      }

      consume('EQ')
      const optionValue = consume('BOOLEAN')

      if (optionField.value in options && options[optionField.value] !== optionValue.value) {
        throw new Error(`'${optionField.value}' is given conflicting values '${options[optionField.value]}' and '${optionValue.value}' in the same option list.`)
      }

      options[optionField.value] = optionValue.value

      if (peekType() === 'COMMA') {
        consume('COMMA')
      } else {
        more = false
      }
    }

    consume('RBRACKET')

    return options
  }

  // A bracketed, comma-separated list of numbers (bounding_box's array form). Only
  // reached when a comparison's value itself starts with '[', never for options.
  // Example: parse.numberArray() over '[-45, 15, 0, 25]' => [-45, 15, 0, 25]
  parse.numberArray = () => {
    consume('LBRACKET')

    const values = [consume('NUMBER').value]
    while (peekType() === 'COMMA') {
      consume('COMMA')
      values.push(consume('NUMBER').value)
    }

    consume('RBRACKET')

    return values
  }

  // Grammar rule comparison := fieldPath ('=' | '~=') value (options)? -- the grammar's
  // leaf; delegates to `buildLeafCondition` for the actual condition fragment.
  // Example: parse.comparison() over 'short_name ~= "A*"' => { short_name: { value: 'A*', pattern: true } }
  parse.comparison = () => {
    const fieldToken = consume('FIELD')

    let isPatternOperator = false
    if (peekType() === 'PATTERN_EQ') {
      consume('PATTERN_EQ')
      isPatternOperator = true
    } else {
      consume('EQ')
    }

    let value
    let valueType

    if (peekType() === 'LBRACKET') {
      value = parse.numberArray()
      valueType = 'numberArray'
    } else {
      const valueToken = tokens[pos]
      const validValueTypes = ['STRING', 'BOOLEAN', 'NUMBER']
      if (!valueToken || !validValueTypes.includes(valueToken.type)) {
        throw new Error(`Expected a value for '${fieldToken.value}' but found ${describeToken(valueToken)}.`)
      }

      pos += 1
      value = valueToken.value
      valueType = {
        STRING: 'string',
        BOOLEAN: 'boolean',
        NUMBER: 'number'
      }[valueToken.type]
    }

    const options = peekType() === 'LBRACKET' ? parse.options() : {}

    return buildLeafCondition({
      fieldPath: fieldToken.value,
      isPatternOperator,
      value,
      valueType,
      options
    })
  }

  const condition = parse.or()

  if (pos !== tokens.length) {
    throw new Error(`Unexpected ${describeToken(tokens[pos])} after a complete expression.`)
  }

  validateBoundingBoxCompleteness(condition)
  validateNestedLeafHasSubfield(condition)

  return { condition }
}

export default parseAdvancedQuery
