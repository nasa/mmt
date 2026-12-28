import { isEqual, kebabCase } from 'lodash-es'
import { useMutation, useSuspenseQuery } from '@apollo/client'
import {
  useNavigate,
  useParams,
  useSearchParams
} from 'react-router'
import Col from 'react-bootstrap/Col'
import Container from 'react-bootstrap/Container'
import Form from '@rjsf/core'
import pluralize from 'pluralize'
import React, {
  useEffect,
  useRef,
  useState
} from 'react'
import Row from 'react-bootstrap/Row'
import validator from '@rjsf/validator-ajv8'
import { v4 as uuidv4 } from 'uuid'

import BoundingRectangleField from '@/js/components/BoundingRectangleField/BoundingRectangleField'
import CustomArrayTemplate from '@/js/components/CustomArrayFieldTemplate/CustomArrayFieldTemplate'
import CustomCountrySelectWidget from '@/js/components/CustomCountrySelectWidget/CustomCountrySelectWidget'
import CustomDateTimeWidget from '@/js/components/CustomDateTimeWidget/CustomDateTimeWidget'
import CustomFieldTemplate from '@/js/components/CustomFieldTemplate/CustomFieldTemplate'
import CustomRadioWidget from '@/js/components/CustomRadioWidget/CustomRadioWidget'
import CustomSelectWidget from '@/js/components/CustomSelectWidget/CustomSelectWidget'
import CustomTextareaWidget from '@/js/components/CustomTextareaWidget/CustomTextareaWidget'
import CustomTextWidget from '@/js/components/CustomTextWidget/CustomTextWidget'
import CustomTitleField from '@/js/components/CustomTitleField/CustomTitleField'
import CustomTitleFieldTemplate from '@/js/components/CustomTitleFieldTemplate/CustomTitleFieldTemplate'
import FormNavigation from '@/js/components/FormNavigation/FormNavigation'
import GridLayout from '@/js/components/GridLayout/GridLayout'
import JsonPreview from '@/js/components/JsonPreview/JsonPreview'
import KeywordPicker from '@/js/components/KeywordPicker/KeywordPicker'
import OneOfField from '@/js/components/OneOfField/OneOfField'
import StreetAddressField from '@/js/components/StreetAddressField/StreetAddressField'
import UniqueItemsArray from '@/js/components/UniqueItemsArray/UniqueItemsArray'

import formConfigurations from '@/js/schemas/uiForms'

import conceptTypeDraftQueries from '@/js/constants/conceptTypeDraftQueries'
import saveTypes from '@/js/constants/saveTypes'
import urlValueTypeToConceptTypeStringMap from '@/js/constants/urlValueToConceptStringMap'

import useAppContext from '@/js/hooks/useAppContext'
import useNotificationsContext from '@/js/hooks/useNotificationsContext'

import { INGEST_DRAFT } from '@/js/operations/mutations/ingestDraft'

import checkForCMRFetchDraftLag from '@/js/utils/checkForCMRFetchDraftLag'
import errorLogger from '@/js/utils/errorLogger'
import getConceptTypeByDraftConceptId from '@/js/utils/getConceptTypeByDraftConceptId'
import getFormSchema from '@/js/utils/getFormSchema'
import getNextFormName from '@/js/utils/getNextFormName'
import getUiSchema from '@/js/utils/getUiSchema'
import getUmmSchema from '@/js/utils/getUmmSchema'
import getUmmVersion from '@/js/utils/getUmmVersion'
import { wasRecentlyPublished } from '@/js/utils/recentlyPublishedDrafts'
import removeEmpty from '@/js/utils/removeEmpty'
import toKebabCase from '@/js/utils/toKebabCase'

import usePublishMutation from '@/js/hooks/usePublishMutation'

import './MetadataForm.scss'

const MetadataForm = () => {
  const {
    conceptId = 'new',
    draftType,
    fieldName,
    sectionName
  } = useParams()
  const navigate = useNavigate()
  const {
    draft,
    originalDraft,
    providerId,
    setDraft,
    setOriginalDraft,
    setSavedDraft
  } = useAppContext()

  const { addNotification } = useNotificationsContext()
  let derivedConceptType

  if (conceptId !== 'new') {
    derivedConceptType = getConceptTypeByDraftConceptId(conceptId)
  } else {
    derivedConceptType = urlValueTypeToConceptTypeStringMap[draftType]
  }

  const {
    publishMutation,
    publishDraft,
    error: publishDraftError
  } = usePublishMutation(pluralize(derivedConceptType).toLowerCase())

  useEffect(() => {
    if (conceptId === 'new') {
      setDraft({})
      setOriginalDraft({})
    }
  }, [conceptId])

  const [visitedFields, setVisitedFields] = useState([])
  const [focusField, setFocusField] = useState(null)
  const [searchParams] = useSearchParams()

  // True once the user edits a field (set in handleChange). A ref, not state,
  // since handleChange's setDraft call already triggers a re-render.
  const hasFormDataChangedRef = useRef(false)

  // Counts edits. handleSave snapshots it so its completion handler (which runs
  // later, after the mutation resolves) can detect a newer edit made in the
  // meantime and skip clearing hasFormDataChangedRef.
  const editGenerationRef = useRef(0)

  // Compare normalized (empty-property-stripped) copies, since `@rjsf/core`
  // can leave behind empty properties (e.g. typing into a field, then
  // deleting it) that make the raw draft and originalDraft objects unequal
  // even though the metadata they represent is the same.
  const hasPendingChanges = hasFormDataChangedRef.current
    && !isEqual(removeEmpty(draft), removeEmpty(originalDraft))

  const revisionIdAtIngest = searchParams.get('revisionId') || null

  // On load, set the focused field and redirect if a field name was present
  useEffect(() => {
    // If fieldName was pulled from the URL, set it to the focusField
    if (fieldName) setFocusField(fieldName)

    // If a fieldName was pulled from the URL, then remove it from the URL. This will happen after the field is focused.
    if (fieldName && sectionName) navigate(`/drafts/${draftType}/${conceptId}/${sectionName}`, { replace: true })
  }, [])

  const [ingestDraftMutation, {
    loading: ingestDraftLoading
  }] = useMutation(INGEST_DRAFT)

  // Snapshot once per mount: a publish just before this mount (e.g. browser Back
  // after Save & Publish) leaves the cached draft holding the pre-publish
  // revision, so this one read needs to bypass it and hit the network instead.
  const [forceNetworkFetch] = useState(() => wasRecentlyPublished(conceptId))

  const { data } = useSuspenseQuery(conceptTypeDraftQueries[derivedConceptType], {
    skip: conceptId === 'new',
    fetchPolicy: forceNetworkFetch ? 'network-only' : undefined,
    variables: {
      params: {
        conceptId,
        conceptType: derivedConceptType
      }
    }
  })

  useEffect(() => {
    const { draft: fetchedDraft } = data || {}
    const { revisionId: cmrRetrievedRevisionId } = fetchedDraft || ''

    checkForCMRFetchDraftLag(cmrRetrievedRevisionId, revisionIdAtIngest)

    // A later fetch of this same query (e.g. the refetch forced by a save's own
    // cache eviction) can land while the user has unsaved edits in flight. Syncing
    // draft/originalDraft from it then would silently overwrite that unsaved work.
    if (hasFormDataChangedRef.current) return

    setOriginalDraft(fetchedDraft)
    setDraft(fetchedDraft)
  }, [data])

  const {
    nativeId: existingNativeId,
    providerId: fetchedMetadataProviderId,
    ummMetadata = {}
  } = draft || {}

  const nativeId = existingNativeId || (
    // Add '-draft' to the end of nativeId if it doesn't already end with it.
    // Can be removed after CMR-10545 is complete
    derivedConceptType === 'Visualization' || derivedConceptType === 'Citation'
      ? `MMT_${uuidv4()}-draft`
      : `MMT_${uuidv4()}`
  )

  const schema = getUmmSchema(derivedConceptType)
  const formSections = formConfigurations[derivedConceptType]
  const [firstFormSection] = formSections
  const firstSectionName = kebabCase(firstFormSection.displayName)
  const currentSection = sectionName || firstSectionName
  const uiSchemaType = getUiSchema(derivedConceptType)
  const uiSchema = uiSchemaType[currentSection] || {}

  // Limit the schema to only the fields present in the displayed form section
  const formSchema = getFormSchema({
    fullSchema: schema,
    formConfigurations: formSections,
    formName: currentSection
  })

  const fields = {
    BoundingRectangle: BoundingRectangleField,
    keywordPicker: KeywordPicker,
    layout: GridLayout,
    OneOfField,
    streetAddresses: StreetAddressField,
    TitleField: CustomTitleField
  }
  const widgets = {
    CheckboxWidget: CustomRadioWidget,
    CountrySelectWidget: CustomCountrySelectWidget,
    DateTimeWidget: CustomDateTimeWidget,
    RadioWidget: CustomRadioWidget,
    SelectWidget: CustomSelectWidget,
    TextareaWidget: CustomTextareaWidget,
    TextWidget: CustomTextWidget,
    UniqueItemsArrayWidget: UniqueItemsArray
  }
  const templates = {
    ArrayFieldTemplate: CustomArrayTemplate,
    FieldTemplate: CustomFieldTemplate,
    TitleFieldTemplate: CustomTitleFieldTemplate
  }

  const handleSave = (type) => {
    // Snapshot the edit count - the user may edit again before this resolves.
    const submittedGeneration = editGenerationRef.current

    // Save the draft
    ingestDraftMutation({
      variables: {
        conceptType: derivedConceptType,
        metadata: removeEmpty(ummMetadata),
        nativeId,
        providerId: fetchedMetadataProviderId || providerId,
        ummVersion: getUmmVersion(derivedConceptType)
      },
      // Scoped to this call (not the hook), so a later save started before this
      // one resolves can't change which cache policy this mutation applies.
      update: (cache) => {
        cache.modify({
          fields: {
            // Remove the list of drafts from the cache. This ensures that if the user returns to the list page they will see the correct data.
            drafts: () => {},
            draft(existingDraftsRef, { DELETE }) {
              // Skip on publish: this page navigates away once publish completes, and
              // forcing a draft refetch here races the publish mutation and CMR's
              // indexing lag, intermittently returning draft: null.
              if (type === saveTypes.saveAndPublish) {
                return existingDraftsRef
              }

              const { __ref: draftRef = '' } = existingDraftsRef || {}

              // If the ref includes this conceptId, delete it to force a refetch of the data
              if (draftRef.includes(conceptId)) {
                return DELETE
              }

              return existingDraftsRef
            }

          }
        })
      },
      onCompleted: (mutationData) => {
        const { ingestDraft } = mutationData
        const { conceptId: savedConceptId, revisionId: savedRevisionId } = ingestDraft

        // Update the original draft with the newly saved draft
        setOriginalDraft({
          ...draft,
          conceptId: savedConceptId,
          name: ummMetadata.Name || ummMetadata.ShortName,
          longName: ummMetadata.LongName || ummMetadata.EntryTitle,
          nativeId
        })

        // Functional update so a newer edit (made while this mutation was in
        // flight) isn't overwritten by the stale `draft` closed over above.
        // conceptId/nativeId are applied unconditionally, even with a newer edit
        // racing in: they're system-managed, not user-edited, so they never
        // conflict with it. For a brand-new draft, this is the only place
        // nativeId lands in state if a racing edit makes the [data] effect above
        // skip its own sync -- without it, the next save would never see this
        // draft's real nativeId and would ingest a second, separate draft
        // instead of a new revision of this one.
        setDraft((prevDraft) => ({
          ...prevDraft,
          conceptId: savedConceptId,
          name: ummMetadata.Name || ummMetadata.ShortName,
          longName: ummMetadata.LongName || ummMetadata.EntryTitle,
          nativeId
        }))

        // Set savedDraft so the preview page can request the correct version
        setSavedDraft(ingestDraft)

        // Only clear pending-changes if no newer edit arrived mid-save.
        if (editGenerationRef.current === submittedGeneration) hasFormDataChangedRef.current = false

        // Add a success notification
        addNotification({
          message: 'Draft saved successfully',
          variant: 'success'
        })

        if (type === saveTypes.save) {
          if (currentSection) navigate(`/drafts/${draftType}/${savedConceptId}/${currentSection}?revisionId=${savedRevisionId}`, { replace: true })

          window.scroll(0, 0)
        }

        if (type === saveTypes.saveAndContinue) {
          // Navigate to next form (using formSections), maybe scroll top too
          const nextFormName = getNextFormName(formSections, currentSection)
          navigate(`/drafts/${draftType}/${savedConceptId}/${toKebabCase(nextFormName)}?revisionId=${savedRevisionId}`)

          window.scroll(0, 0)
        }

        if (type === saveTypes.saveAndPreview) {
          // Navigate to preview page
          window.scroll(0, 0)
          navigate(`/drafts/${draftType}/${savedConceptId}?revisionId=${savedRevisionId}`)
        }

        if (type === saveTypes.saveAndPublish) {
          publishMutation(derivedConceptType, nativeId)
        }
      },
      onError: (ingestError) => {
        // Add an error notification
        addNotification({
          message: 'Error saving draft',
          variant: 'danger'
        })

        // Send the error to the errorLogger
        errorLogger(ingestError, 'MetadataForm: ingestDraftMutation')
      }
    })
  }

  useEffect(() => {
    if (publishDraft) {
      const { conceptId: publishConceptId } = publishDraft

      addNotification({
        message: `${publishConceptId} Published`,
        variant: 'success'
      })

      navigate(`/${pluralize(derivedConceptType).toLowerCase()}/${publishConceptId}`)
    }

    if (publishDraftError) {
      const { message } = publishDraftError
      const parseErr = message.split(',')
      parseErr.map((err) => (
        addNotification({
          message: err,
          variant: 'danger'
        })
      ))

      errorLogger(publishDraftError, 'MetadataForm: publishMutation', message)
    }
  }, [publishDraft, publishDraftError])

  // Handle the cancel button. Reset the form to the last time we fetched the draft from CMR
  const handleCancel = () => {
    setDraft(originalDraft)
    setVisitedFields([])
    hasFormDataChangedRef.current = false
  }

  // Handle form changes
  const handleChange = (event, id) => {
    const { formData } = event

    setDraft({
      ...draft,
      ummMetadata: formData
    })

    // `id` is set only for real edits, not rjsf's own default-filling (e.g. on load).
    if (id !== undefined) {
      hasFormDataChangedRef.current = true
      editGenerationRef.current += 1
    }
  }

  // Handle bluring fields within the form
  const handleBlur = (fieldId) => {
    setVisitedFields([...new Set([
      ...visitedFields,
      fieldId
    ])])
  }

  // Handle JSON edits applied via JsonPreview, which sets the draft directly
  // instead of going through handleChange
  const handleJsonApply = () => {
    hasFormDataChangedRef.current = true
    editGenerationRef.current += 1
  }

  return (
    <Container className="metadata-form__container mx-0" fluid>
      <Row className="metadata-form__row">
        <Col
          className="mb-5"
          xs="auto"
          md={
            {
              span: 5,
              order: 2
            }
          }
          lg={
            {
              span: 4,
              order: 2
            }
          }
        >
          <div className="metadata-form__navigation sticky-top p-0 ps-md-3 ps-lg-5 top-0 pt-md-3">
            <FormNavigation
              draft={ummMetadata}
              formSections={formSections}
              hasPendingChanges={hasPendingChanges}
              loading={ingestDraftLoading}
              onCancel={handleCancel}
              onSave={handleSave}
              schema={schema}
              setFocusField={setFocusField}
              visitedFields={visitedFields}
            />
          </div>
        </Col>
        <Col
          xs="auto"
          md={
            {
              span: 7,
              order: 1
            }
          }
          lg={
            {
              span: 8,
              order: 1
            }
          }
          className="p-md-0"
        >
          <Form
            fields={fields}
            formContext={
              {
                focusField,
                setFocusField
              }
            }
            formData={ummMetadata}
            onBlur={handleBlur}
            onChange={handleChange}
            schema={formSchema}
            templates={templates}
            uiSchema={uiSchema}
            validator={validator}
            widgets={widgets}
          >
            {/* Pass an empty fragment as a child to hide the submit button */}
            {/* eslint-disable-next-line react/jsx-no-useless-fragment */}
            <></>
          </Form>
        </Col>
      </Row>

      <Row className="json-view">
        <Col sm={8}>
          <JsonPreview onApply={handleJsonApply} schema={schema} />
        </Col>
      </Row>
    </Container>
  )
}

export default MetadataForm
