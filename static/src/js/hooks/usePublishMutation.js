import { useMutation } from '@apollo/client'
import { useCallback, useState } from 'react'
import { useParams } from 'react-router'
import { PUBLISH_DRAFT } from '../operations/mutations/publishDraft'

import getUmmVersion from '../utils/getUmmVersion'
import getHumanizedNameFromTypeParam from '../utils/getHumanizedNameFromTypeParam'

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
          [getHumanizedNameFromTypeParam(queryName)]: () => {},
          // Evict the now-published draft's cache entry too, so navigating back to
          // its edit/preview page after publishing refetches the published revision
          // instead of showing the pre-publish one. `broadcast: false` keeps this
          // from notifying MetadataForm/MetadataFormPageHeader's still-mounted
          // useSuspenseQuery while they're navigating away -- that live refetch is
          // the CMR-indexing-lag race this hook's callers were written to avoid.
          // A later, fresh mount (e.g. browser Back) just finds the cache empty and
          // fetches over the network as normal.
          draft(existingDraftRef, { DELETE }) {
            const { __ref: draftRef = '' } = existingDraftRef || {}

            if (draftRef.includes(conceptId)) {
              return DELETE
            }

            return existingDraftRef
          }
        },
        broadcast: false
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
