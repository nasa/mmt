# Writing advanced search queries for collections

This covers a simple text syntax for searching NASA Earthdata collections. Each query
is turned into a CMR
[Collection JSON Query Language](https://cmr.earthdata.nasa.gov/search/site/CollectionJSONQueryLanguage.json)
document — the `condition` tree CMR expects when searching `https://cmr.earthdata.nasa.gov/search/collections`.

**Query**
```
platform.short_name = "ERF" and short_name = "ABC" and not keyword = "XYZ"
```

**Result**
```json
{
  "condition": {
    "and": [
      { "platform": { "short_name": "ERF" } },
      { "short_name": "ABC" },
      { "not": { "keyword": "XYZ" } }
    ]
  }
}
```

A query that doesn't follow this syntax, or names a field/subfield that isn't
recognized, is rejected with a message naming the problem (see [Errors](#errors) below)
rather than silently producing the wrong search.

## Basic comparisons

A comparison is `field = "value"`. Field names are case-sensitive; the `and`/`or`/`not`/
`true`/`false` keywords are case-insensitive; string values keep whatever case you quote
them with.

```
short_name = "ABC"
entry_title = "A Collection Title"
provider = "LARC"
```

## Combining with and / or / not, and parentheses

`and` binds tighter than `or`, matching the usual reading of a query — exactly like a
typical `WHERE` clause:

```
short_name = "A" or short_name = "B" and provider = "P"
```
reads as `short_name = "A" or (short_name = "B" and provider = "P")`.

Use parentheses to override that, and `not` to negate anything — a single comparison or a
whole parenthesized group:

```
(short_name = "A" or short_name = "B") and provider = "P"

not (short_name = "A" or short_name = "B")
```

## Nested fields

Some CMR fields are objects with several searchable subfields — `platform`, `instrument`,
`data_center`, `archive_center`, `location_keyword`, `science_keywords`, and `tag`. Write
these as `field.subfield = "value"`:

```
platform.short_name = "ERF"
instrument.long_name = "Airborne Topographic Mapper"
data_center.level_0 = "GOVERNMENT AGENCIES-U.S."
location_keyword.category = "CONTINENT"
science_keywords.topic = "ATMOSPHERE"
tag.tag_key = "gov.nasa.earthdata.good_tag"
```

**`and`-ing two subfields of the *same* nested field merges them into one object**, instead
of two separately-ANDed conditions — because multiple subfields on one nested-field
object describe *one* platform/instrument/etc. entry, not two different ones that each
merely need to exist somewhere on the collection:

**Query**
```
platform.short_name = "A" and platform.long_name = "Alpha"
```

**Result**
```json
{ "condition": { "platform": { "short_name": "A", "long_name": "Alpha" } } }
```

This only happens across `and`. Written with `or`, they stay separate (as they must — an
`or` can't express "either of these subfields, on the same object"):

**Query**
```
platform.short_name = "A" or platform.short_name = "B"
```

**Result**
```json
{
  "condition": {
    "or": [
      { "platform": { "short_name": "A" } },
      { "platform": { "short_name": "B" } }
    ]
  }
}
```

`and`-ing the *same* subfield with two different values, by contrast, can't describe one
entry (a single platform can't be both "Aqua" and "Terra"), so each value becomes its own
separate entry instead — "has a platform named Aqua *and* a platform named Terra":

**Query**
```
platform.short_name = "Aqua" and platform.short_name = "Terra"
```

**Result**
```json
{
  "condition": {
    "and": [
      { "platform": { "short_name": "Aqua" } },
      { "platform": { "short_name": "Terra" } }
    ]
  }
}
```

Each nested field's allowed subfields are listed in [Field reference](#field-reference)
below. `any` matches against any of that field's subfields — e.g. `platform.any = "ERF"`
instead of naming `short_name` specifically.

With nested fields in hand, here's a more realistic example mixing `and`/`or`/`not` with a
plain field and two different nested fields — collections on Aqua or Terra, carrying a
MODIS instrument, about atmospheric science, excluding one specific short name:

**Query**
```
(platform.short_name = "Aqua" or platform.short_name = "Terra")
and instrument.short_name = "MODIS"
and science_keywords.topic = "ATMOSPHERE"
and not short_name = "MOD000"
```

**Result**
```json
{
  "condition": {
    "and": [
      {
        "or": [
          { "platform": { "short_name": "Aqua" } },
          { "platform": { "short_name": "Terra" } }
        ]
      },
      { "instrument": { "short_name": "MODIS" } },
      { "science_keywords": { "topic": "ATMOSPHERE" } },
      { "not": { "short_name": "MOD000" } }
    ]
  }
}
```

## Wildcards and case sensitivity

Every field's search is case-insensitive and exact-match by default. Two options change
that — `pattern` (treat `*`/`?` in the value as wildcards) and `ignore_case` (set to
`false` for a case-sensitive match) — and there are three ways to set them, all producing
the same result:

1. `~=` instead of `=` — shorthand for `[pattern=true]`, nothing more.
2. Bracket options after the comparison — `[pattern=true]`, `[ignore_case=false]`, or both.
3. On a nested field only, as its own dotted `.pattern`/`.ignore_case` subfield, `and`-merged
   with the rest of that object.

**1. `~=`** — `*` matches zero or more characters, `?` matches any one character. Works
the same whether the field is a top-level scalar or a nested field's subfield; on a
nested field, it sets `pattern` as a sibling key on that object — exactly as if you'd
written `platform.short_name = "A*" and platform.pattern = true` (see
[Nested fields](#nested-fields) above for why that `and` merges into one object instead
of staying separate):

```
short_name ~= "MOD*"
entry_title ~= "*aerosol*"
platform.short_name ~= "A*"
```

**Query**
```
platform.short_name ~= "A*"
```

**Result**
```json
{ "condition": { "platform": { "short_name": "A*", "pattern": true } } }
```

**2. Bracket options** — works on any comparison, top-level or nested; useful when you
want `ignore_case=false` or want both options together:

```
entry_title = "aerosol optical" [ignore_case=true]
short_name = "ABC" [ignore_case=false]
short_name = "AB*" [pattern=true, ignore_case=false]
platform.short_name = "A*" [pattern=true, ignore_case=false]
```

**3. A nested field's dotted subfield** — handy when you want the option without
touching an existing subfield's own comparison:

**Query**
```
platform.short_name = "A" and platform.pattern = true
```

**Result**
```json
{ "condition": { "platform": { "short_name": "A", "pattern": true } } }
```

`concept_id` and `tag` searches are always case-sensitive in CMR, so they only accept
`pattern`, not `ignore_case`:

```
concept_id ~= "C123*"                              -- OK
concept_id = "C123" [ignore_case=false]            -- rejected: concept_id searches are always case sensitive
tag.tag_key ~= "gov.nasa.*"                        -- OK
tag.tag_key = "gov.nasa.good_tag" [ignore_case=true]  -- rejected: 'tag' doesn't support 'ignore_case'
```

## Spatial: bounding_box

Either the schema's 4-number array form — `[west, south, east, north]` — or named
subfields, which `and`-merge the same way nested fields do:

**Query**
```
bounding_box = [-45, 15, 0, 25]
```

**Result**
```json
{ "condition": { "bounding_box": [-45, 15, 0, 25] } }
```

**Query**
```
bounding_box.west = -45 and bounding_box.south = 15 and bounding_box.east = 0 and bounding_box.north = 25
```

**Result**
```json
{ "condition": { "bounding_box": { "west": -45, "south": 15, "east": 0, "north": 25 } } }
```

Both forms produce an equivalent search — use the array form for a quick literal box, or
named subfields when you're building the box up one side at a time (e.g. combining with
`and`/`or` on individual sides) or want the more explicit `{ west, south, east, north }`
shape. Longitudes (`west`/`east`) must be between -180 and 180; latitudes (`south`/`north`)
between -90 and 90.

The named-subfield form must still end up with all four sides specified somewhere, even
across `and`/parentheses — CMR rejects a partial box outright. `bounding_box.west = -45`
alone, or split across an `or`/`not`, is rejected with a clear error rather than sent to CMR.

Combine with other conditions the usual way:

**Query**
```
bounding_box = [-45, 15, 0, 25] and science_keywords.category = "EARTH SCIENCE"
```

**Result**
```json
{
  "condition": {
    "and": [
      { "bounding_box": [-45, 15, 0, 25] },
      { "science_keywords": { "category": "EARTH SCIENCE" } }
    ]
  }
}
```

**Query**
```
not (provider = "TEST" or (project = "test-project" and platform.short_name = "mars-satellite"))
and bounding_box = [-45, 15, 0, 25] and short_name = "Short_name 1"
```

**Result**
```json
{
  "condition": {
    "and": [
      {
        "not": {
          "or": [
            { "provider": "TEST" },
            { "and": [{ "project": "test-project" }, { "platform": { "short_name": "mars-satellite" } }] }
          ]
        }
      },
      { "bounding_box": [-45, 15, 0, 25] },
      { "short_name": "Short_name 1" }
    ]
  }
}
```

## Temporal

Always written via subfields, `and`-merged into one object:

**Query**
```
temporal.start_date = "2020-01-01T00:00:00Z" and temporal.end_date = "2020-12-31T23:59:59Z"
```

**Result**
```json
{ "condition": { "temporal": { "start_date": "2020-01-01T00:00:00Z", "end_date": "2020-12-31T23:59:59Z" } } }
```

**Query**
```
temporal.recurring_start_day = 1 and temporal.recurring_end_day = 365
```

**Result**
```json
{ "condition": { "temporal": { "recurring_start_day": 1, "recurring_end_day": 365 } } }
```

**Query**
```
temporal.start_date = "2020-01-01T00:00:00Z" and temporal.end_date = "2020-12-31T23:59:59Z" and temporal.exclude_boundary = true
```

**Result**
```json
{
  "condition": {
    "temporal": {
      "start_date": "2020-01-01T00:00:00Z",
      "end_date": "2020-12-31T23:59:59Z",
      "exclude_boundary": true
    }
  }
}
```

| Subfield | Type |
|---|---|
| `start_date`, `end_date` | quoted date-time string |
| `recurring_start_day`, `recurring_end_day` | integer, 0–366 |
| `exclude_boundary` | `true` / `false` |

Combined with a non-temporal condition:

**Query**
```
provider = "NSIDC_ECS" and temporal.start_date = "2020-01-01T00:00:00Z"
```

**Result**
```json
{
  "condition": {
    "and": [
      { "provider": "NSIDC_ECS" },
      { "temporal": { "start_date": "2020-01-01T00:00:00Z" } }
    ]
  }
}
```

## Field reference

Every CMR collection search field, based on the
[Collection JSON Query Language schema](https://cmr.earthdata.nasa.gov/search/site/CollectionJSONQueryLanguage.json),
and what this syntax supports for each:

| Field | Kind | Subfields | `~=` / `[pattern=...]` | `[ignore_case=...]` |
|---|---|---|---|---|
| `entry_title`, `entry_id`, `provider`, `short_name`, `version`, `processing_level_id`, `sensor`, `project`, `spatial_keyword`, `two_d_coordinate_system_name`, `doi` | Scalar | — | yes | yes |
| `concept_id` | Scalar | — | yes | no — always case-sensitive |
| `updated_since` | Scalar | — | no | no |
| `horizontal_data_resolution_range` | Scalar | — | no | no |
| `keyword` | Scalar | — | no — see note below | no — always case-insensitive |
| `platform` | Nested | `category`, `series_entity`, `short_name`, `long_name`, `uuid`, `any` | yes | yes |
| `instrument` | Nested | `category`, `class`, `type`, `subtype`, `short_name`, `long_name`, `uuid`, `any` | yes | yes |
| `data_center`, `archive_center` | Nested | `level_0`, `level_1`, `level_2`, `level_3`, `short_name`, `long_name`, `url`, `uuid`, `any` | yes | yes |
| `location_keyword` | Nested | `category`, `type`, `subregion_1`, `subregion_2`, `subregion_3`, `uuid`, `detailed_location`, `any` | yes | yes |
| `science_keywords` | Nested | `category`, `topic`, `term`, `variable_level_1`, `variable_level_2`, `variable_level_3`, `detailed_variable`, `uuid`, `any` | yes | yes |
| `tag` | Nested | `tag_key`, `originator_id` | yes | no |
| `bounding_box` | Spatial | `north`, `south`, `east`, `west` (or the 4-number array form) | n/a | n/a |
| `temporal` | Temporal | `start_date`, `end_date`, `recurring_start_day`, `recurring_end_day`, `exclude_boundary` | n/a | n/a |
| `additional_attribute_name`, `additional_attribute_value`, `additional_attribute_range` | **Not supported** | — | — | — |

`updated_since` takes a date-time string; `horizontal_data_resolution_range` and `keyword`
take plain strings. `keyword` free-texts across most searchable fields (see CMR's search
API docs for exactly which) and, per the schema itself, already treats `*`/`?` in its
value as wildcards automatically — confirmed live against CMR (`keyword = "MOD*"` matches
far more collections than the literal string `"MOD*"` would) — so it needs no `~=` or
`[pattern=...]` of its own.

The three `additional_attribute_*` fields aren't implemented — their schema shape
(`name`/`group`/`type` plus an exact value or a min/max range) doesn't fit the
`field.subfield = value` syntax above. Using any of them is rejected with a clear error
rather than producing the wrong search.

## Errors

A few examples of what gets rejected, and why:

| Query | Rejected because |
|---|---|
| `platform = "ERF"` | Field 'platform' requires a subfield, e.g. 'platform.short_name'. |
| `platform.foo = "ERF"` | Unknown subfield 'foo' for 'platform'. Expected one of: category, series_entity, ... |
| `short_name.foo = "ABC"` | Field 'short_name' doesn't take a subfield ('short_name.foo'). |
| `bounding_box = [-45, 15, 0]` | 'bounding_box = [...]' needs exactly 4 numbers: west, south, east, north (got 3). |
| `bounding_box.west = -45 and bounding_box.west = -90` | Conflicting value for 'bounding_box.west' in an 'and' expression — use 'or' instead if either value should match. |
| `additional_attribute_name = "foo"` | Field 'additional_attribute_name' isn't supported ... |


