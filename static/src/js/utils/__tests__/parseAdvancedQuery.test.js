import parseAdvancedQuery from '../parseAdvancedQuery'

describe('parseAdvancedQuery', () => {
  describe('when given a single comparison', () => {
    test('parses a scalar field into its plain-string shorthand', () => {
      expect(parseAdvancedQuery('short_name = "ABC"')).toEqual({
        condition: { short_name: 'ABC' }
      })
    })

    test('parses a nested field subfield into its object shape', () => {
      expect(parseAdvancedQuery('platform.short_name = "ERF"')).toEqual({
        condition: { platform: { short_name: 'ERF' } }
      })
    })

    test('is case-insensitive and whitespace-tolerant around tokens', () => {
      expect(parseAdvancedQuery('  short_name="ABC"  ')).toEqual({
        condition: { short_name: 'ABC' }
      })
    })

    test('unescapes \\" and \\\\ inside a quoted string', () => {
      expect(parseAdvancedQuery('short_name = "A\\"B"')).toEqual({
        condition: { short_name: 'A"B' }
      })
    })

    test('allows a pattern-only field like concept_id without ~=', () => {
      expect(parseAdvancedQuery('concept_id = "C1-PROV"')).toEqual({
        condition: { concept_id: 'C1-PROV' }
      })
    })
  })

  describe('when given and/or/not combinations', () => {
    test('combines comparisons at the same level into an and array', () => {
      expect(parseAdvancedQuery(
        'platform.short_name = "ERF" and short_name = "ABC" and not keyword = "XYZ"'
      )).toEqual({
        condition: {
          and: [
            { platform: { short_name: 'ERF' } },
            { short_name: 'ABC' },
            { not: { keyword: 'XYZ' } }
          ]
        }
      })
    })

    test('combines comparisons with or into an or array', () => {
      expect(parseAdvancedQuery('short_name = "ABC" or short_name = "DEF"')).toEqual({
        condition: {
          or: [
            { short_name: 'ABC' },
            { short_name: 'DEF' }
          ]
        }
      })
    })

    test('gives and higher precedence than or', () => {
      expect(parseAdvancedQuery('short_name = "A" or short_name = "B" and provider = "P"')).toEqual({
        condition: {
          or: [
            { short_name: 'A' },
            {
              and: [
                { short_name: 'B' },
                { provider: 'P' }
              ]
            }
          ]
        }
      })
    })

    test('respects parentheses to override precedence', () => {
      expect(parseAdvancedQuery('(short_name = "A" or short_name = "B") and provider = "P"')).toEqual({
        condition: {
          and: [
            {
              or: [
                { short_name: 'A' },
                { short_name: 'B' }
              ]
            },
            { provider: 'P' }
          ]
        }
      })
    })

    test('applies not to a parenthesized group', () => {
      expect(parseAdvancedQuery('not (short_name = "A" or short_name = "B")')).toEqual({
        condition: {
          not: {
            or: [
              { short_name: 'A' },
              { short_name: 'B' }
            ]
          }
        }
      })
    })

    test('stacks repeated not', () => {
      expect(parseAdvancedQuery('not not short_name = "A"')).toEqual({
        condition: { not: { not: { short_name: 'A' } } }
      })
    })
  })

  describe('when and-ing multiple subfields of the same nested field', () => {
    test('merges them into one object instead of two and-ed conditions', () => {
      expect(parseAdvancedQuery(
        'platform.short_name = "A" and platform.long_name = "Alpha"'
      )).toEqual({
        condition: {
          platform: {
            short_name: 'A',
            long_name: 'Alpha'
          }
        }
      })
    })

    test('throws when a bare option subfield is given conflicting values', () => {
      // Unlike a comparison leaf (short_name, long_name, ...), a bare option leaf carries no
      // field value of its own to attach to a separate entry, so there's no "different entry"
      // interpretation available here -- it's a genuine, unresolvable contradiction.
      expect(() => parseAdvancedQuery(
        'platform.pattern = true and platform.pattern = false'
      )).toThrow(/Conflicting value for 'platform.pattern'/)
    })

    test('does not merge across an or', () => {
      expect(parseAdvancedQuery(
        'platform.short_name = "A" or platform.short_name = "B"'
      )).toEqual({
        condition: {
          or: [
            { platform: { short_name: 'A' } },
            { platform: { short_name: 'B' } }
          ]
        }
      })
    })

    test('keeps conflicting values on the same subfield as separate entries instead of merging them', () => {
      // CMR's nested-array fields (platform, instrument, ...) can have more than one matching
      // entry on a collection, so this means "has a platform named A AND a platform named B" --
      // confirmed against CMR directly: this condition returns real (non-zero) hits.
      expect(parseAdvancedQuery(
        'platform.short_name = "A" and platform.short_name = "B"'
      )).toEqual({
        condition: {
          and: [
            { platform: { short_name: 'A' } },
            { platform: { short_name: 'B' } }
          ]
        }
      })
    })

    test('still keeps a conflicting value as a separate entry even when an incompatible-option leaf is interleaved between them', () => {
      expect(parseAdvancedQuery(
        'platform.short_name = "A" and platform.long_name ~= "X*" and platform.short_name = "B"'
      )).toEqual({
        condition: {
          and: [
            { platform: { short_name: 'A' } },
            {
              platform: {
                long_name: 'X*',
                pattern: true
              }
            },
            { platform: { short_name: 'B' } }
          ]
        }
      })
    })

    test('still merges into an earlier compatible candidate even when an incompatible-option leaf comes between them', () => {
      expect(parseAdvancedQuery(
        'platform.short_name = "A" and platform.long_name ~= "X*" and platform.category = "B"'
      )).toEqual({
        condition: {
          and: [
            {
              platform: {
                short_name: 'A',
                category: 'B'
              }
            },
            {
              platform: {
                long_name: 'X*',
                pattern: true
              }
            }
          ]
        }
      })
    })

    test('merges across a parenthesized and group with an outer sibling, not just at the same level', () => {
      expect(parseAdvancedQuery(
        '(bounding_box.west = -45 and short_name = "X") and bounding_box.south = 15 and bounding_box.east = 0 and bounding_box.north = 25'
      )).toEqual({
        condition: {
          and: [
            {
              bounding_box: {
                west: -45,
                south: 15,
                east: 0,
                north: 25
              }
            },
            { short_name: 'X' }
          ]
        }
      })
    })

    test('does not merge a nested field out of a parenthesized or group', () => {
      expect(parseAdvancedQuery(
        '(platform.short_name = "A" or short_name = "X") and platform.long_name = "B"'
      )).toEqual({
        condition: {
          and: [
            {
              or: [
                { platform: { short_name: 'A' } },
                { short_name: 'X' }
              ]
            },
            { platform: { long_name: 'B' } }
          ]
        }
      })
    })

    test('does not merge a nested field out of a parenthesized not group', () => {
      expect(parseAdvancedQuery(
        'not (platform.short_name = "A" and short_name = "X")'
      )).toEqual({
        condition: {
          not: {
            and: [
              { platform: { short_name: 'A' } },
              { short_name: 'X' }
            ]
          }
        }
      })
    })

    test('throws when a nested field path goes deeper than one subfield', () => {
      expect(() => parseAdvancedQuery('platform.short_name.extra = "A"')).toThrow(/is too deep/)
    })

    test('throws when a boolean subfield is given a non-boolean value', () => {
      expect(() => parseAdvancedQuery('platform.pattern = "notbool"')).toThrow(/expects a 'true'\/'false' value/)
    })

    test('throws when a non-boolean subfield is given a non-string value', () => {
      expect(() => parseAdvancedQuery('platform.short_name = 5')).toThrow(/expects a quoted string value/)
    })
  })

  describe('when using pattern and ignore_case options', () => {
    test('maps the ~= operator to pattern:true on a scalar field', () => {
      expect(parseAdvancedQuery('short_name ~= "AB*"')).toEqual({
        condition: {
          short_name: {
            value: 'AB*',
            pattern: true
          }
        }
      })
    })

    test('applies bracket options to a scalar field', () => {
      expect(parseAdvancedQuery('short_name = "ABC" [ignore_case=false]')).toEqual({
        condition: {
          short_name: {
            value: 'ABC',
            ignore_case: false
          }
        }
      })
    })

    test('combines multiple bracket options', () => {
      expect(parseAdvancedQuery('short_name = "AB*" [pattern=true, ignore_case=false]')).toEqual({
        condition: {
          short_name: {
            value: 'AB*',
            pattern: true,
            ignore_case: false
          }
        }
      })
    })

    test('sets a nested field option via its dotted subfield', () => {
      expect(parseAdvancedQuery(
        'platform.short_name = "A" and platform.pattern = true'
      )).toEqual({
        condition: {
          platform: {
            short_name: 'A',
            pattern: true
          }
        }
      })
    })

    test('keeps a dotted option declared inside parentheses applying to an outer sibling, same as writing it flat', () => {
      const expected = {
        condition: {
          platform: {
            short_name: 'A*',
            pattern: true,
            long_name: 'Alpha'
          }
        }
      }

      expect(parseAdvancedQuery(
        '(platform.short_name = "A*" and platform.pattern = true) and platform.long_name = "Alpha"'
      )).toEqual(expected)

      expect(parseAdvancedQuery(
        'platform.short_name = "A*" and platform.pattern = true and platform.long_name = "Alpha"'
      )).toEqual(expected)
    })

    test('maps ~= directly on a nested field subfield, same as the dotted .pattern form', () => {
      expect(parseAdvancedQuery('platform.short_name ~= "A*"')).toEqual({
        condition: {
          platform: {
            short_name: 'A*',
            pattern: true
          }
        }
      })
    })

    test('applies bracket options directly on a nested field subfield', () => {
      expect(parseAdvancedQuery('platform.short_name = "A*" [pattern=true, ignore_case=false]')).toEqual({
        condition: {
          platform: {
            short_name: 'A*',
            pattern: true,
            ignore_case: false
          }
        }
      })
    })

    test('does not merge a ~= nested comparison into a sibling subfield with no options, so the option does not spread to it', () => {
      expect(parseAdvancedQuery(
        'platform.short_name ~= "A*" and platform.long_name = "Alpha"'
      )).toEqual({
        condition: {
          and: [
            {
              platform: {
                short_name: 'A*',
                pattern: true
              }
            },
            { platform: { long_name: 'Alpha' } }
          ]
        }
      })
    })

    test('merges a ~= nested comparison with a sibling subfield that carries the same pattern option', () => {
      expect(parseAdvancedQuery(
        'platform.short_name ~= "A*" and platform.long_name ~= "B*"'
      )).toEqual({
        condition: {
          platform: {
            short_name: 'A*',
            long_name: 'B*',
            pattern: true
          }
        }
      })
    })

    test('does not merge a bracket ignore_case option into a sibling subfield with no options', () => {
      expect(parseAdvancedQuery(
        'platform.short_name = "aqua" and platform.any = "Aqua" [ignore_case=false]'
      )).toEqual({
        condition: {
          and: [
            { platform: { short_name: 'aqua' } },
            {
              platform: {
                any: 'Aqua',
                ignore_case: false
              }
            }
          ]
        }
      })
    })

    test('merges a bracket ignore_case=true into a sibling with no options, since true is the documented default', () => {
      expect(parseAdvancedQuery(
        'platform.short_name = "aqua" and platform.any = "Aqua" [ignore_case=true]'
      )).toEqual({
        condition: {
          platform: {
            short_name: 'aqua',
            any: 'Aqua',
            ignore_case: true
          }
        }
      })
    })

    test('keeps two conflicting patterns on the same subfield as separate and conditions instead of throwing', () => {
      expect(parseAdvancedQuery(
        'platform.short_name ~= "A*" and platform.short_name ~= "*a"'
      )).toEqual({
        condition: {
          and: [
            {
              platform: {
                short_name: 'A*',
                pattern: true
              }
            },
            {
              platform: {
                short_name: '*a',
                pattern: true
              }
            }
          ]
        }
      })
    })

    test('allows pattern directly on tag (which has no ignore_case subfield) but rejects ignore_case', () => {
      expect(parseAdvancedQuery('tag.tag_key ~= "gov.nasa.*"')).toEqual({
        condition: {
          tag: {
            tag_key: 'gov.nasa.*',
            pattern: true
          }
        }
      })

      expect(() => parseAdvancedQuery('tag.tag_key = "gov.nasa.earthdata.good_tag" [ignore_case=true]'))
        .toThrow(/'tag' doesn't support 'ignore_case'/)
    })

    test('rejects ~=/bracket options on a boolean subfield like .pattern itself', () => {
      expect(() => parseAdvancedQuery('platform.pattern ~= true'))
        .toThrow(/doesn't support pattern\/ignore_case options/)
    })

    test('rejects a nested field leaf left with only an option and no searchable subfield', () => {
      expect(() => parseAdvancedQuery('platform.pattern = true'))
        .toThrow(/'platform' needs a searchable subfield/)

      expect(() => parseAdvancedQuery('platform.pattern = true and short_name = "X"'))
        .toThrow(/'platform' needs a searchable subfield/)

      expect(() => parseAdvancedQuery('not platform.ignore_case = true'))
        .toThrow(/'platform' needs a searchable subfield/)

      expect(() => parseAdvancedQuery('platform.short_name = "A" or platform.pattern = true'))
        .toThrow(/'platform' needs a searchable subfield/)
    })

    test('allows a nested field leaf once a searchable subfield merges with the option', () => {
      expect(parseAdvancedQuery('platform.short_name = "A" and platform.pattern = true')).toEqual({
        condition: {
          platform: {
            short_name: 'A',
            pattern: true
          }
        }
      })
    })

    test('allows pattern on concept_id but rejects ignore_case', () => {
      expect(parseAdvancedQuery('concept_id ~= "C123*"')).toEqual({
        condition: {
          concept_id: {
            value: 'C123*',
            pattern: true
          }
        }
      })

      expect(() => parseAdvancedQuery('concept_id = "C123" [ignore_case=false]'))
        .toThrow(/case sensitive/)
    })

    test('throws when ~= and an explicit [pattern=false] disagree', () => {
      expect(() => parseAdvancedQuery('short_name ~= "A*" [pattern=false]'))
        .toThrow(/implies pattern:true/)
    })

    test('throws when the same bracket option is repeated with conflicting values', () => {
      expect(() => parseAdvancedQuery('short_name = "ABC" [pattern=true, pattern=false]'))
        .toThrow(/'pattern' is given conflicting values/)
    })

    test('allows the same bracket option repeated with the same value', () => {
      expect(parseAdvancedQuery('short_name = "ABC" [pattern=true, pattern=true]')).toEqual({
        condition: {
          short_name: {
            value: 'ABC',
            pattern: true
          }
        }
      })
    })
  })

  describe('when given a bounding_box condition', () => {
    test('parses the 4-number array form', () => {
      expect(parseAdvancedQuery('bounding_box = [-45, 15, 0, 25]')).toEqual({
        condition: { bounding_box: [-45, 15, 0, 25] }
      })
    })

    test('parses and merges named corner subfields', () => {
      expect(parseAdvancedQuery(
        'bounding_box.west = -45 and bounding_box.south = 15 and bounding_box.east = 0 and bounding_box.north = 25'
      )).toEqual({
        condition: {
          bounding_box: {
            west: -45,
            south: 15,
            east: 0,
            north: 25
          }
        }
      })
    })

    test('throws on conflicting values for the same corner, unlike a true nested-array field', () => {
      // A collection has exactly one bounding_box, not an array of them, so (unlike
      // platform/instrument) there's no "separate entry" to fall back to here.
      expect(() => parseAdvancedQuery(
        'bounding_box.west = -45 and bounding_box.west = -90'
      )).toThrow(/Conflicting value for 'bounding_box.west'/)
    })

    test('combines with other conditions via and', () => {
      expect(parseAdvancedQuery(
        'bounding_box = [-45, 15, 0, 25] and science_keywords.category = "EARTH SCIENCE"'
      )).toEqual({
        condition: {
          and: [
            { bounding_box: [-45, 15, 0, 25] },
            { science_keywords: { category: 'EARTH SCIENCE' } }
          ]
        }
      })
    })

    test('throws when the array does not have exactly 4 numbers', () => {
      expect(() => parseAdvancedQuery('bounding_box = [-45, 15, 0]')).toThrow(/exactly 4 numbers/)
    })

    test('throws when a latitude is out of range', () => {
      expect(() => parseAdvancedQuery('bounding_box = [-45, 150, 0, 25]')).toThrow(/between -90 and 90/)
    })

    test('throws when south is greater than north, in either form', () => {
      expect(() => parseAdvancedQuery('bounding_box = [-45, 25, 0, 15]'))
        .toThrow(/south \(25\) less than or equal to north \(15\)/)

      expect(() => parseAdvancedQuery(
        'bounding_box.west = -45 and bounding_box.south = 25 and bounding_box.east = 0 and bounding_box.north = 15'
      )).toThrow(/south \(25\) less than or equal to north \(15\)/)
    })

    test('allows west > east, since longitude (unlike latitude) wraps across the antimeridian', () => {
      expect(parseAdvancedQuery('bounding_box = [170, 10, -170, 25]')).toEqual({
        condition: { bounding_box: [170, 10, -170, 25] }
      })
    })

    test('throws when a longitude subfield is out of range', () => {
      expect(() => parseAdvancedQuery('bounding_box.west = -200')).toThrow(/between -180 and 180/)
    })

    test('throws when given pattern/ignore_case options', () => {
      expect(() => parseAdvancedQuery('bounding_box = [-45, 15, 0, 25] [pattern=true]'))
        .toThrow(/doesn't support pattern\/ignore_case options/)
    })

    test('throws when the named-subfield form is missing one or more corners', () => {
      expect(() => parseAdvancedQuery('bounding_box.west = -45'))
        .toThrow(/needs all of north, south, east, and west together \(missing: south, east, north\)/)

      expect(() => parseAdvancedQuery('bounding_box.west = -45 and bounding_box.south = 15'))
        .toThrow(/missing: east, north/)
    })

    test('still throws for an incomplete box split across a parenthesized or or not group', () => {
      expect(() => parseAdvancedQuery('(bounding_box.west = -45 or short_name = "X") and bounding_box.south = 15'))
        .toThrow(/needs all of north, south, east, and west/)

      expect(() => parseAdvancedQuery('not bounding_box.west = -45')).toThrow(/needs all of north, south, east, and west/)
    })

    test('throws when the bare form is given a non-array value', () => {
      expect(() => parseAdvancedQuery('bounding_box = "ABC"')).toThrow(/expects either/)
    })

    test('throws when a subfield path goes deeper than one level', () => {
      expect(() => parseAdvancedQuery('bounding_box.north.extra = 5')).toThrow(/is too deep/)
    })

    test('throws for an unknown subfield', () => {
      expect(() => parseAdvancedQuery('bounding_box.middle = 5')).toThrow(/Unknown subfield 'middle'/)
    })

    test('throws when a subfield is given a non-number value', () => {
      expect(() => parseAdvancedQuery('bounding_box.north = "ABC"')).toThrow(/expects a number/)
    })
  })

  describe('when given a temporal condition', () => {
    test('parses and merges start_date/end_date subfields', () => {
      expect(parseAdvancedQuery(
        'temporal.start_date = "2020-01-01T00:00:00Z" and temporal.end_date = "2020-12-31T23:59:59Z"'
      )).toEqual({
        condition: {
          temporal: {
            start_date: '2020-01-01T00:00:00Z',
            end_date: '2020-12-31T23:59:59Z'
          }
        }
      })
    })

    test('parses recurring day and exclude_boundary subfields with their native types', () => {
      expect(parseAdvancedQuery(
        'temporal.recurring_start_day = 1 and temporal.recurring_end_day = 365 and temporal.exclude_boundary = true'
      )).toEqual({
        condition: {
          temporal: {
            recurring_start_day: 1,
            recurring_end_day: 365,
            exclude_boundary: true
          }
        }
      })
    })

    test('throws when a recurring day is out of range', () => {
      expect(() => parseAdvancedQuery('temporal.recurring_start_day = 400')).toThrow(/between 0 and 366/)
    })

    test('throws when a recurring day is not an integer', () => {
      expect(() => parseAdvancedQuery('temporal.recurring_start_day = 1.5')).toThrow(/must be an integer/)
      expect(() => parseAdvancedQuery('temporal.recurring_end_day = 2.1')).toThrow(/must be an integer/)
    })

    test('throws when a date subfield is given a non-string value', () => {
      expect(() => parseAdvancedQuery('temporal.start_date = true')).toThrow(/expects a quoted string/)
    })

    test('throws when a date subfield is a date-only string, since CMR requires a full timestamp', () => {
      expect(() => parseAdvancedQuery('temporal.start_date = "2020-01-01"')).toThrow(/expects a full date-time/)
      expect(() => parseAdvancedQuery('temporal.end_date = "2020-12-31"')).toThrow(/expects a full date-time/)
    })

    test('accepts a one-sided temporal query with an offset or fractional seconds', () => {
      expect(parseAdvancedQuery('temporal.start_date = "2020-01-01T00:00:00+05:00"')).toEqual({
        condition: { temporal: { start_date: '2020-01-01T00:00:00+05:00' } }
      })

      expect(parseAdvancedQuery('temporal.end_date = "2020-12-31T23:59:59.123Z"')).toEqual({
        condition: { temporal: { end_date: '2020-12-31T23:59:59.123Z' } }
      })
    })

    test('throws when used without a subfield', () => {
      expect(() => parseAdvancedQuery('temporal = "2020-01-01"')).toThrow(/requires a subfield/)
    })

    test('throws when a subfield path goes deeper than one level', () => {
      expect(() => parseAdvancedQuery('temporal.start_date.extra = "2020-01-01"')).toThrow(/is too deep/)
    })

    test('throws for an unknown subfield', () => {
      expect(() => parseAdvancedQuery('temporal.middle = "2020-01-01"')).toThrow(/Unknown subfield 'middle'/)
    })

    test('throws when given pattern/ignore_case options', () => {
      expect(() => parseAdvancedQuery('temporal.start_date ~= "2020-01-01"'))
        .toThrow(/doesn't support pattern\/ignore_case options/)
    })
  })

  describe('when given an updated_since condition', () => {
    test('parses a full date-time', () => {
      expect(parseAdvancedQuery('updated_since = "2020-01-01T00:00:00Z"')).toEqual({
        condition: { updated_since: '2020-01-01T00:00:00Z' }
      })
    })

    test('throws when given a date-only string, since CMR requires a full timestamp', () => {
      expect(() => parseAdvancedQuery('updated_since = "2020-01-01"')).toThrow(/expects a full date-time/)
    })

    test('throws when given the pattern operator, since updated_since doesn\'t support it', () => {
      expect(() => parseAdvancedQuery('updated_since ~= "2020-01-01T00:00:00Z"'))
        .toThrow(/doesn't support pattern\/ignore_case options/)
    })

    test('throws when given a bracketed option, since updated_since doesn\'t support it', () => {
      expect(() => parseAdvancedQuery('updated_since = "2020-01-01T00:00:00Z" [ignore_case=false]'))
        .toThrow(/doesn't support pattern\/ignore_case options/)
    })
  })

  describe('when the query text is invalid', () => {
    test('throws for an empty string', () => {
      expect(() => parseAdvancedQuery('')).toThrow(/non-empty string/)
    })

    test('throws for an unknown field', () => {
      expect(() => parseAdvancedQuery('not_a_field = "A"')).toThrow(/Unknown field 'not_a_field'/)
    })

    test('throws for a field name inherited from Object.prototype instead of treating it as a known field', () => {
      expect(() => parseAdvancedQuery('toString = "X"')).toThrow(/Unknown field 'toString'/)
      expect(() => parseAdvancedQuery('constructor = "X"')).toThrow(/Unknown field 'constructor'/)
      expect(() => parseAdvancedQuery('hasOwnProperty = "X"')).toThrow(/Unknown field 'hasOwnProperty'/)
    })

    test('throws for an unsupported field', () => {
      expect(() => parseAdvancedQuery('additional_attribute_name = "A"')).toThrow(/isn't supported/)
    })

    test('throws for a nested field used without a subfield', () => {
      expect(() => parseAdvancedQuery('platform = "A"')).toThrow(/requires a subfield/)
    })

    test('throws for an unknown nested subfield', () => {
      expect(() => parseAdvancedQuery('platform.foo = "A"')).toThrow(/Unknown subfield 'foo'/)
    })

    test('throws for a scalar field given a subfield', () => {
      expect(() => parseAdvancedQuery('short_name.foo = "A"')).toThrow(/doesn't take a subfield/)
    })

    test('throws for a malformed dotted field path', () => {
      expect(() => parseAdvancedQuery('platform..short_name = "A"')).toThrow(/Invalid field path/)
    })

    test('throws for a scalar field given a non-string value', () => {
      expect(() => parseAdvancedQuery('short_name = 5')).toThrow(/expects a quoted string value/)
    })

    test('throws when a plain scalar field is given pattern/ignore_case options', () => {
      expect(() => parseAdvancedQuery('keyword ~= "ABC"')).toThrow(/doesn't support pattern\/ignore_case options/)
    })

    test('throws for an unterminated string', () => {
      expect(() => parseAdvancedQuery('short_name = "A')).toThrow(/Unterminated string literal/)
    })

    test('throws for a dangling operator with no trailing expression', () => {
      expect(() => parseAdvancedQuery('short_name = "A" and')).toThrow(/Expected a field name/)
    })

    test('throws for trailing tokens after a complete expression', () => {
      expect(() => parseAdvancedQuery('short_name = "A" short_name = "B"')).toThrow(/Unexpected/)
    })

    test('throws for an unexpected character', () => {
      expect(() => parseAdvancedQuery('short_name = "A" $ short_name = "B"')).toThrow(/Unexpected character '\$'/)
    })

    test('throws for a dangling minus sign with no digits', () => {
      expect(() => parseAdvancedQuery('provider = -')).toThrow(/Invalid number/)
    })

    test('throws for an unknown bracket option', () => {
      expect(() => parseAdvancedQuery('short_name = "A" [foo=true]')).toThrow(/Unknown option 'foo'/)
    })

    test('throws when a comparison is missing its value', () => {
      expect(() => parseAdvancedQuery('short_name = )')).toThrow(/Expected a value for 'short_name'/)
    })

    test('describes a quoted string in the error when a field name was expected', () => {
      expect(() => parseAdvancedQuery('"ABC" = "X"')).toThrow(/found "ABC"/)
    })

    test('describes a boolean/number literal in the error when a field name was expected', () => {
      expect(() => parseAdvancedQuery('true = "X"')).toThrow(/found true/)
      expect(() => parseAdvancedQuery('5 = "X"')).toThrow(/found 5/)
    })

    test('describes a keyword token in the error when a field name was expected', () => {
      expect(() => parseAdvancedQuery('and short_name = "A"')).toThrow(/found 'and'/)
    })
  })
})
