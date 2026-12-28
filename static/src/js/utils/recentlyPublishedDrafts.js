// Drafts just published, with the server timestamp each was published at. Lets a
// draft query mounting shortly after -- e.g. MetadataForm/MetadataFormPageHeader
// on a browser Back, or DraftPage after a publish-from-preview -- force a network
// fetch instead of reading a cache entry that still holds the pre-publish revision.
//
// A query's own cache eviction can't do this safely: ingestDraftMutation/
// publishDraftMutation's cache.modify runs while those components are still
// mounted and subscribed, so evicting there broadcasts immediately and races
// CMR's indexing lag (see MMT-4070). Marking the draft here instead defers the
// decision to each query's own next mount, with no timing assumptions.
const RECENTLY_PUBLISHED_WINDOW_MS = 5000

const publishedAtByConceptId = new Map()

// Call once a draft's publish mutation succeeds.
export const markRecentlyPublished = (conceptId) => {
  publishedAtByConceptId.set(conceptId, Date.now())
}

// Read-only, so every subscriber mounting around the same time (a page's header
// and body both querying the same draft) sees the same answer -- checking this
// has no side effect, so it doesn't matter how many times or in what order it's
// called.
export const wasRecentlyPublished = (conceptId) => {
  const publishedAt = publishedAtByConceptId.get(conceptId)

  return !!publishedAt && (Date.now() - publishedAt) < RECENTLY_PUBLISHED_WINDOW_MS
}
