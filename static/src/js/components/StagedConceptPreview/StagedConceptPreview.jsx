import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import Col from 'react-bootstrap/Col'
import Container from 'react-bootstrap/Container'
import Row from 'react-bootstrap/Row'
import camelcaseKeys from 'camelcase-keys'
import {
  FaFileImport,
  FaSave,
  FaTrash
} from 'react-icons/fa'
import { CollectionPreview } from '@edsc/metadata-preview'
import { v4 as uuidv4 } from 'uuid'

import { s3ConceptTypes } from 'sharedConstants/s3ConceptTypes'

import useAppContext from '@/js/hooks/useAppContext'
import useIngestDraftMutation from '@/js/hooks/useIngestDraftMutation'
import useMMTCookie from '@/js/hooks/useMMTCookie'
import useNotificationsContext from '@/js/hooks/useNotificationsContext'

import saveTypes from '@/js/constants/saveTypes'
import urlValueTypeToConceptTypeStringMap from '@/js/constants/urlValueToConceptStringMap'

import ChooseProviderModal from '@/js/components/ChooseProviderModal/ChooseProviderModal'
import CustomModal from '@/js/components/CustomModal/CustomModal'
import ErrorBanner from '@/js/components/ErrorBanner/ErrorBanner'
import MetadataPreviewPlaceholder from '@/js/components/MetadataPreviewPlaceholder/MetadataPreviewPlaceholder'
import Page from '@/js/components/Page/Page'
import PageHeader from '@/js/components/PageHeader/PageHeader'
import SaveAsDraftToExistingCollectionModal from '@/js/components/StagedConceptPreview/SaveAsDraftToExistingCollectionModal'

import deleteStagedConcept from '@/js/utils/deleteStagedConcept'
import errorLogger from '@/js/utils/errorLogger'
import getStagedConcept from '@/js/utils/getStagedConcept'

import '@edsc/metadata-preview/dist/style.min.css'
import './StagedConceptPreview.scss'

/**
 * Renders a StagedConceptPreview component
 *
 * @component
 * @example <caption>Render a StagedConceptPreview</caption>
 * return (
 *   <StagedConceptPreview />
 * )
 */
const StagedConceptPreview = () => {
  const { providerId } = useAppContext()
  const { mmtJwt } = useMMTCookie()

  const navigate = useNavigate()
  const { addNotification } = useNotificationsContext()
  const { id, type } = useParams()

  const conceptType = urlValueTypeToConceptTypeStringMap[type]

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState()
  const [metadata, setMetadata] = useState()
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showProviderModal, setShowProviderModal] = useState(false)
  const [showSaveToExistingModal, setShowSaveToExistingModal] = useState(false)

  const {
    ingestMutation,
    ingestDraft,
    error: ingestDraftError
  } = useIngestDraftMutation()

  const toggleShowDeleteModal = (nextState) => {
    setShowDeleteModal(nextState)
  }

  useEffect(() => {
    const fetchStagedConcept = async () => {
      try {
        const { concept } = await getStagedConcept(mmtJwt, type, id)

        if (!concept) {
          throw new Error('Staged metadata not found. It may have expired or already been saved as new draft.')
        }

        setMetadata(concept)
      } catch (fetchError) {
        errorLogger(fetchError, 'StagedConceptPreview: getStagedConcept')
        setError(fetchError)
      }

      setLoading(false)
    }

    setLoading(true)

    if (!s3ConceptTypes.includes(type)) {
      const unsupportedTypeError = new Error(`Unsupported staged concept type: ${type}`)
      setError(unsupportedTypeError)
      errorLogger(unsupportedTypeError, 'StagedConceptPreview: fetchStagedConcept', unsupportedTypeError.message)
      setLoading(false)

      return
    }

    fetchStagedConcept()
  }, [id, type])

  const handleCreateDraft = () => {
    ingestMutation(conceptType, metadata, `MMT_${uuidv4()}`, providerId)
  }

  const handleSaveToExistingCollection = (nativeId, existingProviderId) => {
    ingestMutation(conceptType, metadata, nativeId, existingProviderId)
  }

  const handleDelete = async () => {
    try {
      await deleteStagedConcept(mmtJwt, type, id)

      addNotification({
        message: 'Staged metadata deleted successfully',
        variant: 'success'
      })

      navigate(`/${type}`)
    } catch (deleteError) {
      addNotification({
        message: 'Error deleting staged metadata',
        variant: 'danger'
      })

      errorLogger(deleteError, 'StagedConceptPreview: deleteStagedConcept')
    }

    toggleShowDeleteModal(false)
  }

  useEffect(() => {
    if (ingestDraft) {
      const { ingestDraft: fetchedIngestDraft } = ingestDraft
      const { conceptId } = fetchedIngestDraft

      // Delete staged concept
      deleteStagedConcept(mmtJwt, type, id).catch((deleteError) => {
        errorLogger(deleteError, 'StagedConceptPreview: deleteStagedConcept')
      })

      navigate(`/drafts/${type}/${conceptId}`)
      addNotification({
        message: 'Draft created successfully',
        variant: 'success'
      })
    } else if (ingestDraftError) {
      const { message } = ingestDraftError
      errorLogger(ingestDraftError, 'StagedConceptPreview: ingestDraftMutation')
      addNotification({
        message: `Error creating draft: ${message}`,
        variant: 'danger'
      })
    }
  }, [ingestDraft, ingestDraftError])

  const { ShortName: pageTitle = '<Blank Name>' } = metadata || {}

  const pageHeader = (
    <PageHeader
      title={pageTitle}
      titleBadge="Staged"
      pageType="secondary"
      primaryActions={
        [
          {
            disabled: loading || !metadata,
            disabledTooltipText: 'Waiting for staged metadata to load',
            icon: FaSave,
            iconTitle: 'A save icon',
            onClick: () => setShowProviderModal(true),
            title: 'Save as New Draft',
            variant: 'primary'
          },
          {
            disabled: loading || !metadata,
            disabledTooltipText: 'Waiting for staged metadata to load',
            icon: FaFileImport,
            iconTitle: 'A file import icon',
            onClick: () => setShowSaveToExistingModal(true),
            title: `Save as Draft to Existing ${conceptType}`,
            variant: 'success'
          },
          {
            disabled: loading || !metadata,
            disabledTooltipText: 'Waiting for staged metadata to load',
            icon: FaTrash,
            iconTitle: 'A trash can icon',
            onClick: () => toggleShowDeleteModal(true),
            title: 'Delete',
            variant: 'danger'
          }
        ]
      }
    />
  )

  if (loading) {
    return (
      <Page
        pageType="secondary"
        header={pageHeader}
      >
        <MetadataPreviewPlaceholder />
      </Page>
    )
  }

  if (error) {
    return (
      <div className="m-4">
        <ErrorBanner message={error.message} />
      </div>
    )
  }

  return (
    <Page
      pageType="secondary"
      header={pageHeader}
    >
      <Container id="staged-concept-preview" className="px-0" fluid>
        <CustomModal
          message="Are you sure you want to delete this staged record? This cannot be undone."
          show={showDeleteModal}
          toggleModal={toggleShowDeleteModal}
          actions={
            [
              {
                label: 'No',
                variant: 'secondary',
                onClick: () => toggleShowDeleteModal(false)
              },
              {
                label: 'Yes',
                variant: 'primary',
                onClick: handleDelete
              }
            ]
          }
        />
        <ChooseProviderModal
          show={showProviderModal}
          toggleModal={() => setShowProviderModal(false)}
          type="draft"
          onSubmit={handleCreateDraft}
          primaryActionType={saveTypes.saveAndCreateDraft}
        />
        <SaveAsDraftToExistingCollectionModal
          show={showSaveToExistingModal}
          toggleModal={setShowSaveToExistingModal}
          metadata={metadata}
          conceptType={conceptType}
          onConfirm={handleSaveToExistingCollection}
        />
        <Row>
          <Col md={12} className="staged-concept-preview__preview">
            <CollectionPreview
              collection={
                {
                  ...camelcaseKeys(metadata, { deep: true }),
                  title: metadata.EntryTitle
                }
              }
              conceptId={id}
              conceptType={conceptType}
            />
          </Col>
        </Row>
      </Container>
    </Page>
  )
}

export default StagedConceptPreview
