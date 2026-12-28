import { useMutation } from '@apollo/client'
import { useCallback, useState } from 'react'
import { useParams } from 'react-router'
import { PUBLISH_DRAFT } from '../operations/mutations/publishDraft'

import getUmmVersion from '../utils/getUmmVersion'
import getHumanizedNameFromTypeParam from '../utils/getHumanizedNameFromTypeParam'
import { markRecentlyPublished } from '../utils/recentlyPublishedDrafts'

const usePublishMutation = (queryName) => {
  const [error, setError] = useState()
  const [loading, setLoading] = useState()
  const [publishDraft, setPublishDraft] = useState()

  const { conceptId } = useParams()

  const [publishDraftMutation] = useMutation(PUBLISH_DRAFT, {
    update: (cache) => {
      cache.modify({
        fields: {
          // Remove the list of drafts from the cache. This ensures that if the user returns to the list page they will see the correct data.
          drafts: () => {},
          // Remove the list of published concepts from the cache. This ensures that if the user returns to the list page they will see the correct data.
          [queryName]: () => {},
          // Remove the list of published concept from the cache. This ensures that if the user returns to the preview page they will see the correct data.
          [getHumanizedNameFromTypeParam(queryName)]: () => {}
        }
      })
    }
  })

  const publishMutation = useCallback(async (
    conceptType,
    nativeId
  ) => {
    // Can be removed once CMR-10545 is complete
    let publishNativeId = nativeId

    if (conceptType === 'Visualization' || conceptType === 'Citation') {
      // Remove '-draft' from the end of nativeId if it exists
      publishNativeId = nativeId.endsWith('-draft')
        ? nativeId.slice(0, -6)
        : nativeId
    }

    await publishDraftMutation({
      variables: {
        draftConceptId: conceptId,
        nativeId: publishNativeId,
        ummVersion: getUmmVersion(conceptType)
      },
      onCompleted: (getPublishedData) => {
        const { publishDraft: publishedDraftResponse } = getPublishedData
        setPublishDraft(publishedDraftResponse)
        setLoading(false)

        // The cached draft entry for conceptId still holds the pre-publish
        // revision, and evicting it here can't be done safely: MetadataForm/
        // MetadataFormPageHeader (or DraftPage's own header/preview) are still
        // mounted and subscribed to that same query at this point, so evicting
        // now would broadcast immediately, triggering a live refetch that races
        // CMR's indexing lag -- the exact bug this hook was written to avoid.
        // Marking it here instead lets each of those queries force a network
        // fetch the next time it mounts, with no assumption about when (or
        // whether) this publish's navigation actually unmounts them.
        markRecentlyPublished(conceptId)
      },
      onError: (getError) => {
        setLoading(true)
        setError(getError)
        setLoading(false)
      }
    }, [publishDraftMutation])
  })

  return {
    error,
    loading,
    publishDraft,
    publishMutation
  }
}

export default usePublishMutation
