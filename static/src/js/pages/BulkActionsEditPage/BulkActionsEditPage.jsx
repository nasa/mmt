import React, {
  useEffect,
  useRef,
  useState
} from 'react'
import { useLazyQuery, useMutation } from '@apollo/client'
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams
} from 'react-router'
import Alert from 'react-bootstrap/Alert'
import Card from 'react-bootstrap/Card'
import Col from 'react-bootstrap/Col'
import Form from 'react-bootstrap/Form'
import OverlayTrigger from 'react-bootstrap/OverlayTrigger'
import Row from 'react-bootstrap/Row'
import Tooltip from 'react-bootstrap/Tooltip'
import { FaInfoCircle } from 'react-icons/fa'

import Button from '@/js/components/Button/Button'
import BulkActionsControlledValuePicker from '@/js/components/BulkActionsControlledValuePicker/BulkActionsControlledValuePicker'
import BulkActionsDetailedKeywordReviewModal from '@/js/components/BulkActionsDetailedKeywordReviewModal/BulkActionsDetailedKeywordReviewModal'
import BulkActionsEditNavigationGuard from '@/js/components/BulkActionsEditNavigationGuard/BulkActionsEditNavigationGuard'
import BulkActionsFindValueForm from '@/js/components/BulkActionsFindValueForm/BulkActionsFindValueForm'
import BulkActionsSelectedConcepts from '@/js/components/BulkActionsSelectedConcepts/BulkActionsSelectedConcepts'
import BulkActionsSubmittedModal from '@/js/components/BulkActionsSubmittedModal/BulkActionsSubmittedModal'
import BulkActionsUpdateValueEditor from '@/js/components/BulkActionsUpdateValueEditor/BulkActionsUpdateValueEditor'
import Page from '@/js/components/Page/Page'
import PageHeader from '@/js/components/PageHeader/PageHeader'

import {
  getBulkActionsSelectedListAdapter,
  getBulkUpdateFieldConfig,
  getBulkUpdateFields,
  getBulkUpdateTypeConfig,
  getBulkUpdateTypes,
  isBulkUpdateSupportedForConceptType,
  isUpdateTypeAvailableForField
} from '@/js/constants/bulkUpdateFields'

import useCollectionSelectionContext from '@/js/hooks/useCollectionSelectionContext'
import useNotificationsContext from '@/js/hooks/useNotificationsContext'

import {
  CREATE_BULK_UPDATE_COLLECTION_TASK
} from '@/js/operations/mutations/createBulkUpdateCollectionTask'
import {
  GET_COLLECTIONS_DETAILED_KEYWORDS
} from '@/js/operations/queries/getCollectionsDetailedKeywords'

import buildDataCenterHomePageUrlUpdateValue from '@/js/utils/buildDataCenterHomePageUrlUpdateValue'
import buildUpdateValueJsonSchema from '@/js/utils/buildUpdateValueJsonSchema'
import buildUpdateValueJsonSkeleton from '@/js/utils/buildUpdateValueJsonSkeleton'
import errorLogger from '@/js/utils/errorLogger'
import findDetailedKeywordLosses, {
  getDetailedKeywordFieldConfig,
  isDetailedKeywordCheckNeeded
} from '@/js/utils/findDetailedKeywordLosses'
import getUpdateValueJsonErrors from '@/js/utils/getUpdateValueJsonErrors'
import stripUnfilledUpdateValueFields from '@/js/utils/stripUnfilledUpdateValueFields'

const HOME_PAGE_URL_TYPE = 'FIND_AND_UPDATE_HOME_PAGE_URL'

// 2000 because that's CMR's own page_size limit -- this query's `limit` maps directly to
// it, and cmr-graphql silently truncates rather than erroring above it.
const CONCEPT_ID_CHUNK_SIZE = 2000

// Labeled per the actual effect of each update type, not just whether it needs a find value:
// ADD_TO_EXISTING adds; CLEAR_ALL_AND_REPLACE and FIND_AND_REPLACE replace the whole entry;
// FIND_AND_UPDATE only merges the fields present, leaving the rest of the entry alone.
const UPDATE_VALUE_SECTION_LABELS = {
  ADD_TO_EXISTING: 'Add',
  CLEAR_ALL_AND_REPLACE: 'Replace With',
  FIND_AND_REPLACE: 'Replace With',
  FIND_AND_UPDATE: 'Update With'
}

// Blank/deleted keys are dropped from ADD_TO_EXISTING and the two full-replace actions, but
// kept as-is under FIND_AND_UPDATE's partial merge. A required key (see
// buildUpdateValueJsonSchema) can never be set to null under any action type, though.
const UPDATE_VALUE_JSON_HELP_TEXT = {
  ADD_TO_EXISTING: "Delete a key or leave it blank to leave it out of the new entry. A key marked required can't be left blank or set to null.",
  CLEAR_ALL_AND_REPLACE: "This replaces the whole entry, so a key left blank or deleted is left out of it, not kept from the entry it's replacing. A key marked required can't be left blank or set to null.",
  FIND_AND_REPLACE: "This replaces the whole entry, so a key left blank or deleted is left out of it, not kept from the entry it's replacing. A key marked required can't be left blank or set to null.",
  FIND_AND_UPDATE: 'Delete a key or leave it blank to keep the existing value. Set it to null to remove it -- except a key marked required, which can never be set to null.'
}

/**
 * Renders a BulkActionsEditPage component.
 *
 * Lets the user review the collections selected for a bulk update (removing any with an
 * Undo-backed toast instead of a confirmation dialog), choose a target field and action
 * type, fill in the information CMR's native bulk-update endpoint needs for that
 * combination, and submit the bulk update. Reached from the sticky CollectionSelectionBar's
 * "Continue" button, which only renders when at least one collection is selected.
 *
 * @component
 * @example <caption>Render a BulkActionsEditPage</caption>
 * return (
 *   <BulkActionsEditPage />
 * )
 */
const BulkActionsEditPage = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { type: conceptType } = useParams()

  const { addNotification } = useNotificationsContext()

  const {
    clearCollectionSelections,
    deselectCollections,
    selectCollections,
    selectedCollections,
    selectedProvider
  } = useCollectionSelectionContext()

  const [updateField, setUpdateField] = useState('')
  const [updateType, setUpdateType] = useState('')
  const [findValue, setFindValue] = useState({})
  const [updateValueJson, setUpdateValueJson] = useState('{}')
  const [homePageUrl, setHomePageUrl] = useState('')
  const [taskId, setTaskId] = useState(null)
  // Captured alongside taskId at submission time, rather than read live from
  // selectedProvider when View Job Status is clicked -- selectedCollections (and so
  // selectedProvider) can still change while the submitted modal is showing (e.g. an Undo
  // toast from a pre-submit removal), which would otherwise risk navigating with a stale
  // or null providerId for a task that was actually submitted under a different one.
  const [submittedProviderId, setSubmittedProviderId] = useState(null)
  const [showSubmittedModal, setShowSubmittedModal] = useState(false)

  const [checking, setChecking] = useState(false)
  const [isStillChecking, setIsStillChecking] = useState(false)
  const [showsLongCheckHint, setShowsLongCheckHint] = useState(false)
  const [checkFailed, setCheckFailed] = useState(false)
  const [keywordLosses, setKeywordLosses] = useState(null)
  const [showReviewModal, setShowReviewModal] = useState(false)

  // The pre-submit check's two duration thresholds -- "Still Checking…" at 5s, and the
  // muted "large selections" hint at 10s, both reset once the check finishes.
  useEffect(() => {
    if (!checking) {
      setIsStillChecking(false)
      setShowsLongCheckHint(false)

      return undefined
    }

    const stillCheckingTimeout = setTimeout(() => setIsStillChecking(true), 5000)
    const longCheckHintTimeout = setTimeout(() => setShowsLongCheckHint(true), 10000)

    return () => {
      clearTimeout(stillCheckingTimeout)
      clearTimeout(longCheckHintTimeout)
    }
  }, [checking])

  // Read in the Undo action's onClick instead of closed over, so it reflects whatever
  // selection exists by the time the user clicks Undo rather than the one at remove time.
  const selectedCollectionsRef = useRef(selectedCollections)
  selectedCollectionsRef.current = selectedCollections

  // Set to true right before an already-confirmed exit (Cancel, or post-submit navigation)
  // so the navigation guard's blocker doesn't also warn -- it can't otherwise tell that
  // navigate() call apart from a sidebar link to the same place.
  const skipNavigationGuardRef = useRef(false)

  // The Undo toast (global, independent of this page) can outlive this page by several
  // seconds -- checked by the Undo action below so it doesn't resurrect a selection the
  // unmount cleanup just cleared, on whatever page the user has since moved to.
  const isUnmountedRef = useRef(false)

  // The detailed-keyword check's own mutation variables, captured once at the moment the
  // check starts -- nothing on this page is disabled while the (async, sometimes
  // multi-second) check is in flight, so Find/Update value/collection selection could all
  // change before the review modal's actions fire. Submit Anyway/Remove and submit must
  // still submit what was actually checked, not whatever's current by the time they're
  // clicked.
  const checkedSubmissionRef = useRef(null)

  // Once this page is left -- by any path -- the selection has served its purpose. Clearing
  // it here (not just on specific buttons) covers every exit uniformly, and avoids leaving
  // a stale selection for a later, unrelated visit to All Collections.
  useEffect(() => () => {
    isUnmountedRef.current = true
    clearCollectionSelections()
  }, [clearCollectionSelections])

  // Captured once on mount -- location.state isn't carried forward by this page's own
  // navigate() calls, so re-reading it on a later render would just see undefined.
  const retryRef = useRef(location.state?.retry ?? null)

  // "New Bulk Update from Failed" (BulkActionsTaskPage) lands here with the failed
  // collections and the original request's field/type/find/update values pre-filled, so
  // the user can fix whatever caused the failure instead of starting over.
  useEffect(() => {
    const retry = retryRef.current

    if (!retry) return

    const {
      conceptIds,
      providerId,
      updateField: retryField,
      updateType: retryType,
      findValue: retryFindValue,
      updateValue: retryUpdateValue
    } = retry

    clearCollectionSelections()
    selectCollections(conceptIds.map((conceptId) => (
      {
        conceptId,
        provider: providerId
      }
    )))

    const retryFieldConfig = getBulkUpdateFieldConfig(conceptType, retryField)
    const retryTypeConfig = getBulkUpdateTypeConfig(conceptType, retryType)

    // The field or type from the failed task may no longer exist (CMR's enum or this
    // page's own registry can change) -- tell the user rather than silently leaving
    // Target Field/Action Type blank with no explanation.
    if (!retryFieldConfig || !retryTypeConfig) {
      addNotification({
        message: "This job's update field or action type is no longer available -- choose a new one.",
        variant: 'danger'
      })

      return
    }

    setUpdateField(retryField)
    setUpdateType(retryType)

    setFindValue(
      Object.fromEntries(
        Object.entries(retryFindValue || {}).map(([key, value]) => [key, String(value)])
      )
    )

    if (retryType === HOME_PAGE_URL_TYPE) {
      setHomePageUrl(retryUpdateValue?.ContactInformation?.RelatedUrls?.[0]?.URL || '')
    } else {
      setUpdateValueJson(JSON.stringify(retryUpdateValue ?? {}, null, 2))
    }
    // Deliberately empty deps -- this is a one-time pre-fill from the captured ref, not a
    // reaction to any of these values changing afterward.
  }, [])

  const [createBulkUpdateCollectionTaskMutation, { loading: submitting }] = useMutation(
    CREATE_BULK_UPDATE_COLLECTION_TASK
  )

  const [getCollectionsDetailedKeywords] = useLazyQuery(GET_COLLECTIONS_DETAILED_KEYWORDS, {
    fetchPolicy: 'network-only'
  })

  const handleRemove = (conceptId) => {
    const removedCollection = {
      conceptId,
      provider: selectedProvider
    }

    deselectCollections([conceptId])

    addNotification({
      action: {
        label: 'Undo',
        onClick: () => {
          if (isUnmountedRef.current) return

          // Skip if already re-added since removal, to avoid adding it a second time.
          if (selectedCollectionsRef.current.includes(conceptId)) return

          selectCollections([removedCollection])
        }
      },
      message: 'Collection removed from selection',
      variant: 'success'
    })
  }

  const buildSkeletonJson = (nextFieldConfig, nextTypeConfig) => {
    const { updateValueFields } = nextFieldConfig || {}
    const {
      needsUpdateValue: nextNeedsUpdateValue,
      supportsMultipleUpdateValues: nextSupportsMultiple
    } = nextTypeConfig || {}

    if (!updateValueFields || !nextNeedsUpdateValue) return '{}'

    return buildUpdateValueJsonSkeleton(updateValueFields, !!nextSupportsMultiple)
  }

  const resetValues = (nextFieldConfig, nextTypeConfig) => {
    setFindValue({})
    setUpdateValueJson(buildSkeletonJson(nextFieldConfig, nextTypeConfig))
    setHomePageUrl('')
  }

  const fieldConfig = getBulkUpdateFieldConfig(conceptType, updateField)
  const typeConfig = getBulkUpdateTypeConfig(conceptType, updateType)
  const { needsFindValue, needsUpdateValue, supportsMultipleUpdateValues } = typeConfig || {}

  const handleFieldChange = (nextField) => {
    setUpdateField(nextField)

    // FIND_AND_UPDATE_HOME_PAGE_URL is only valid for DATA_CENTERS -- clear the selected
    // action type if it's no longer valid for the newly selected field.
    const nextType = (
      updateType && !isUpdateTypeAvailableForField(conceptType, updateType, nextField)
    )
      ? ''
      : updateType

    if (nextType !== updateType) setUpdateType(nextType)

    resetValues(
      getBulkUpdateFieldConfig(conceptType, nextField),
      getBulkUpdateTypeConfig(conceptType, nextType)
    )
  }

  const handleTypeChange = (nextType) => {
    setUpdateType(nextType)
    resetValues(fieldConfig, getBulkUpdateTypeConfig(conceptType, nextType))
  }

  const { query: selectedListQuery, columns: selectedListColumns } = (
    getBulkActionsSelectedListAdapter(conceptType)
  )

  const isHomePageUrlType = updateType === HOME_PAGE_URL_TYPE

  const updateValueSectionLabel = UPDATE_VALUE_SECTION_LABELS[updateType] || 'Update'

  const hasFilledEntry = (entries) => entries.some((entry) => Object.keys(entry).length > 0)

  let parsedUpdateValue
  let updateValueJsonErrors = []
  let isUpdateValueUnfilled = false

  if (fieldConfig && needsUpdateValue && !isHomePageUrlType) {
    const updateValueSchema = buildUpdateValueJsonSchema(
      fieldConfig.updateValueFields,
      !!supportsMultipleUpdateValues
    )

    updateValueJsonErrors = getUpdateValueJsonErrors(updateValueJson, updateValueSchema)

    if (updateValueJsonErrors.length === 0) {
      parsedUpdateValue = JSON.parse(updateValueJson)

      // Comparing against the pristine skeleton (as this used to) misses e.g. adding then
      // removing a controlled-picker entry from a multi-value list -- that leaves the JSON
      // as `[]`, not the skeleton's `[{blank placeholder}]`. Stripping it the same way the
      // submission itself does and checking whether anything real survives covers both shapes.
      const effectiveUpdateValue = stripUnfilledUpdateValueFields(parsedUpdateValue)

      isUpdateValueUnfilled = Array.isArray(effectiveUpdateValue)
        ? effectiveUpdateValue.length === 0
        : Object.keys(effectiveUpdateValue).length === 0
    }
  }

  const getEffectiveUpdateValue = () => {
    if (!needsUpdateValue) return undefined

    if (isHomePageUrlType) return buildDataCenterHomePageUrlUpdateValue(homePageUrl)

    // Strip untouched skeleton placeholders ('' or []) before submitting -- the editor
    // prepopulates every field with one so the user can see what's available, but CMR should
    // only ever get the fields actually filled in (an explicit `null` still goes through, as
    // the user's way of saying "remove this field"; a number field explicitly set to 0 also
    // goes through, since 0 is itself a real value, not that field's unfilled placeholder).
    return stripUnfilledUpdateValueFields(parsedUpdateValue)
  }

  const canSubmit = (
    selectedCollections.length > 0
    && !!fieldConfig
    && !!typeConfig
    && (!needsFindValue || hasFilledEntry([findValue]))
    // Leaving the home page URL blank is a valid, intentional "remove it" request, so it
    // skips both the schema and the unfilled-skeleton check below.
    && (
      !needsUpdateValue
      || isHomePageUrlType
      || (updateValueJsonErrors.length === 0 && !isUpdateValueUnfilled)
    )
  )

  // Builds the mutation's variables from the page's current state -- only safe to call
  // synchronously, since the detailed-keyword check that may run between a click and the
  // actual submit is async, and nothing here is disabled while it's in flight (see
  // checkedSubmissionRef below).
  const buildSubmissionVariables = (conceptIds) => ({
    conceptIds,
    findValue: needsFindValue ? findValue : undefined,
    providerId: selectedProvider,
    updateField,
    updateType,
    updateValue: getEffectiveUpdateValue()
  })

  // OnSuccess runs only once the mutation actually completes -- e.g. deselecting the
  // collections a "remove and submit" excluded, so a failed submission leaves the whole
  // original selection intact to retry rather than silently dropping part of it.
  const handleSubmit = (variables, onSuccess) => {
    createBulkUpdateCollectionTaskMutation({
      variables,
      onCompleted: (mutationData) => {
        const { createBulkUpdateCollectionTask } = mutationData
        const { taskId: newTaskId } = createBulkUpdateCollectionTask

        onSuccess?.()

        setTaskId(newTaskId)
        setSubmittedProviderId(variables.providerId)
        setShowSubmittedModal(true)
      },
      onError: (error) => {
        addNotification({
          message: 'Error submitting bulk update',
          variant: 'danger'
        })

        errorLogger(error, 'Bulk Actions Edit Page: createBulkUpdateCollectionTask Mutation')
      }
    })
  }

  // Fetches every selected collection's current scienceKeywords/locationKeywords, in chunks
  // (see CONCEPT_ID_CHUNK_SIZE above), concatenating each chunk's items into one list.
  const fetchCollectionsForKeywordCheck = async (conceptIds) => {
    const items = []

    for (let offset = 0; offset < conceptIds.length; offset += CONCEPT_ID_CHUNK_SIZE) {
      const chunk = conceptIds.slice(offset, offset + CONCEPT_ID_CHUNK_SIZE)

      // eslint-disable-next-line no-await-in-loop
      const { data, error } = await getCollectionsDetailedKeywords({
        variables: {
          params: {
            conceptId: chunk,
            limit: chunk.length
          }
        }
      })

      // Apollo's lazy-query execute function always resolves, even on a GraphQL/network
      // error -- it never rejects -- so the error has to be checked for and thrown
      // explicitly to be caught by handleSubmitClick below.
      if (error) throw error

      items.push(...(data?.collections?.items || []))
    }

    return items
  }

  // Runs the pre-submit check for an existing DetailedVariable/DetailedLocation value this
  // bulk update would erase -- CMR's bulk-update endpoint has no way to find or set either
  // one, so the only way a user could otherwise learn about the loss is after the fact.
  // Submits immediately if the check isn't needed for this field/action type, or finds
  // nothing to warn about; otherwise shows BulkActionsDetailedKeywordReviewModal instead.
  const handleSubmitClick = async () => {
    // Captured now, synchronously, before any of this page's inputs could change out from
    // under the check that's about to run (or the review modal's actions, further below).
    const submissionVariables = buildSubmissionVariables(selectedCollections)

    if (!isDetailedKeywordCheckNeeded(updateField, updateType)) {
      handleSubmit(submissionVariables)

      return
    }

    // Captured here, not just once losses are found -- nothing on this page is disabled
    // while the check is in flight, so Target Field could change before it resolves. The
    // review modal (both its results and error bodies) reads the field back from this ref,
    // not live updateField, so what it shows always matches what was actually checked.
    checkedSubmissionRef.current = submissionVariables

    setChecking(true)
    setCheckFailed(false)

    try {
      const collections = await fetchCollectionsForKeywordCheck(selectedCollections)

      // If this page was unmounted while the (async) check was in flight, neither a direct
      // submit nor opening the review modal should happen for a page the user has left.
      if (isUnmountedRef.current) return

      const losses = findDetailedKeywordLosses(collections, {
        conceptType,
        updateField,
        updateType,
        findValue
      })

      if (losses.length === 0) {
        handleSubmit(submissionVariables)

        return
      }

      setKeywordLosses(losses)
      setShowReviewModal(true)
    } catch (error) {
      setCheckFailed(true)
      errorLogger(error, 'Bulk Actions Edit Page: detailed keyword pre-submit check')
    } finally {
      setChecking(false)
    }
  }

  const handleReviewModalBack = () => {
    setShowReviewModal(false)
    setCheckFailed(false)
  }

  const handleReviewModalSubmitAnyway = () => {
    setShowReviewModal(false)
    handleSubmit(checkedSubmissionRef.current)
  }

  const handleReviewModalRemoveAndSubmit = () => {
    const affectedConceptIds = keywordLosses.map(({ conceptId }) => conceptId)
    const { conceptIds: checkedConceptIds } = checkedSubmissionRef.current
    const remainingConceptIds = checkedConceptIds.filter(
      (conceptId) => !affectedConceptIds.includes(conceptId)
    )

    setShowReviewModal(false)
    handleSubmit(
      {
        ...checkedSubmissionRef.current,
        conceptIds: remainingConceptIds
      },
      () => deselectCollections(affectedConceptIds)
    )
  }

  const handleCloseSubmittedModal = () => {
    setShowSubmittedModal(false)
    skipNavigationGuardRef.current = true
    // Uses submittedProviderId (captured at submission time), not the live selectedProvider
    // -- the landing page now reads providerId from the URL only, so without this the user
    // would land on "No Provider Selected" instead of the job they just submitted.
    navigate(`/${conceptType}/bulk-actions?providerId=${submittedProviderId}`)
  }

  const handleViewJobStatus = () => {
    setShowSubmittedModal(false)
    skipNavigationGuardRef.current = true
    // Uses submittedProviderId (captured at submission time), not the live selectedProvider
    // -- the task page otherwise falls back to the app-wide provider context, which can
    // differ and make a successfully submitted task fail to load.
    navigate(`/${conceptType}/bulk-actions/${taskId}?providerId=${submittedProviderId}`)
  }

  // Clears the in-progress field/action-type configuration instead of leaving the page --
  // the user's collection selection is untouched, so they can pick a different field/action
  // for the same selection rather than starting over from All Collections.
  const handleCancel = () => {
    setUpdateField('')
    setUpdateType('')
    resetValues()
  }

  // Bulk-update has no configuration for this concept type (only 'collections' exists
  // today) -- rendering below would reach BulkActionsSelectedConcepts with an undefined
  // query and crash, so redirect instead of letting that happen.
  if (!isBulkUpdateSupportedForConceptType(conceptType)) {
    return <Navigate to="/404" replace />
  }

  let checkingLoadingText = 'Submitting…'

  if (checking) {
    checkingLoadingText = isStillChecking ? 'Still Checking…' : 'Checking collections…'
  }

  // Reads the field/selection size actually checked (frozen in checkedSubmissionRef when
  // the check started), not live updateField/selectedCollections -- either could change
  // while the check was in flight, since nothing on this page is disabled during it.
  const checkedDetailedKey = getDetailedKeywordFieldConfig(
    checkedSubmissionRef.current?.updateField
  )?.detailedKey
  const checkedTotalSelectedCount = (
    checkedSubmissionRef.current?.conceptIds?.length ?? selectedCollections.length
  )

  return (
    <Page
      pageType="secondary"
      header={
        (
          <PageHeader
            pageType="secondary"
            title="Configure Bulk Update"
            breadcrumbs={
              [
                {
                  label: 'Bulk Actions History',
                  to: `/${conceptType}/bulk-actions`
                },
                {
                  label: 'Configure Bulk Update',
                  active: true
                }
              ]
            }
          />
        )
      }
    >
      <p className="text-secondary">
        {`You are configuring an update for ${selectedCollections.length} collection(s).`}
      </p>

      <Card className="mb-4">
        <Card.Header className="fw-bold">Update Parameters</Card.Header>
        <Card.Body>
          <Row>
            <Col md={4}>
              <Form.Group className="mb-3" controlId="bulk-actions-update-field">
                <Form.Label className="fw-bold">Target Field</Form.Label>
                <Form.Select
                  // Matches the placeholder-grey used elsewhere while nothing's picked yet;
                  // the real options below get "text-body" so they don't inherit it.
                  className={!updateField ? 'text-muted' : undefined}
                  value={updateField}
                  onChange={(event) => handleFieldChange(event.target.value)}
                >
                  <option value="" disabled>Select a target field</option>
                  {
                    getBulkUpdateFields(conceptType).map(({ value, label }) => (
                      <option key={value} value={value} className="text-body">{label}</option>
                    ))
                  }
                </Form.Select>
              </Form.Group>
            </Col>

            <Col md={4}>
              <Form.Group className="mb-3" controlId="bulk-actions-update-type">
                <Form.Label className="fw-bold">Action Type</Form.Label>
                <Form.Select
                  className={!updateType ? 'text-muted' : undefined}
                  value={updateType}
                  onChange={(event) => handleTypeChange(event.target.value)}
                >
                  <option value="" disabled>Select an action type</option>
                  {
                    getBulkUpdateTypes(conceptType)
                      .filter(({ value }) => (
                        isUpdateTypeAvailableForField(conceptType, value, updateField)
                      ))
                      .map(({ value, label }) => (
                        <option key={value} value={value} className="text-body">{label}</option>
                      ))
                  }
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>

          {
            typeConfig && (
              <Alert variant="secondary" className="mt-2">{typeConfig.helpText}</Alert>
            )
          }

          {
            fieldConfig && needsFindValue && (
              <>
                <h3 className="h6 fw-bold mt-4 mb-3">Find</h3>
                <BulkActionsFindValueForm
                  flatFindKeys={fieldConfig.flatFindKeys}
                  value={findValue}
                  onChange={setFindValue}
                />
              </>
            )
          }

          {
            fieldConfig && needsUpdateValue && isHomePageUrlType && (
              <>
                <h3 className="h6 fw-bold mt-4">Update</h3>
                <Form.Group className="mb-3" controlId="bulk-actions-home-page-url">
                  <Form.Label className="fw-bold">Home Page URL</Form.Label>
                  <Form.Control
                    type="text"
                    value={homePageUrl}
                    onChange={(event) => setHomePageUrl(event.target.value)}
                    placeholder="Leave blank to remove the existing home page URL"
                  />
                </Form.Group>
              </>
            )
          }

          {
            fieldConfig && needsUpdateValue && !isHomePageUrlType && (
              <>
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mt-4 mb-3">
                  <h3 className="h6 fw-bold mb-0">{updateValueSectionLabel}</h3>
                </div>
                <BulkActionsControlledValuePicker
                  // Platforms/Instruments/Data Centers all render the same underlying
                  // BulkActionsControlledEntryList, and ADD_TO_EXISTING/FIND_AND_UPDATE on the
                  // same field only differ by allowMultiple -- without this key, switching
                  // between any of those reuses that instance and leaks its in-progress,
                  // not-yet-added pick (BulkActionsControlledEntryList's own pendingEntry)
                  // into the new field/type instead of starting fresh.
                  key={`${updateField}-${updateType}`}
                  fieldConfig={fieldConfig}
                  allowMultiple={!!supportsMultipleUpdateValues}
                  value={updateValueJson}
                  onChange={setUpdateValueJson}
                />
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mt-3 mb-2">
                  <div className="d-flex align-items-center gap-2">
                    <span className="small fw-semibold text-secondary">
                      What will be sent to CMR
                    </span>
                    <OverlayTrigger
                      overlay={
                        (
                          <Tooltip id="update-value-json-help">
                            {UPDATE_VALUE_JSON_HELP_TEXT[updateType]}
                          </Tooltip>
                        )
                      }
                      placement="top"
                    >
                      <button
                        type="button"
                        aria-label="help"
                        className="bg-transparent border-0 p-0 d-inline-flex focus-ring"
                      >
                        <FaInfoCircle className="text-secondary" />
                      </button>
                    </OverlayTrigger>
                  </div>
                  {
                    updateValueJsonErrors.length > 0 && (
                      <span className="text-danger small text-end">
                        {updateValueJsonErrors.join('; ')}
                      </span>
                    )
                  }
                </div>
                <BulkActionsUpdateValueEditor
                  fields={fieldConfig.updateValueFields}
                  allowMultiple={!!supportsMultipleUpdateValues}
                  value={updateValueJson}
                  onChange={setUpdateValueJson}
                />
              </>
            )
          }
        </Card.Body>
      </Card>

      {
        updateField && updateType && (
          <div className="mb-4">
            {
              checking && showsLongCheckHint && (
                <p className="text-muted small text-end mb-2">
                  This step can take longer for large selections…
                </p>
              )
            }
            <div className="d-flex justify-content-end">
              <Button
                className="me-2"
                disabled={submitting || checking}
                onClick={handleCancel}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                disabled={!canSubmit || submitting || checking}
                loading={submitting || checking}
                loadingText={checkingLoadingText}
                onClick={handleSubmitClick}
                variant="primary"
              >
                Submit Bulk Action
              </Button>
            </div>
          </div>
        )
      }

      <Card className="mb-4">
        <Card.Header className="fw-bold">Selected Collections</Card.Header>
        <Card.Body>
          <BulkActionsSelectedConcepts
            conceptIds={selectedCollections}
            onRemove={handleRemove}
            query={selectedListQuery}
            columns={selectedListColumns}
            noSelectionMessage="No collections are selected. Go back to All Collections to select collections to update."
            loadingMessage="Loading selected collections…"
          />
        </Card.Body>
      </Card>

      <BulkActionsSubmittedModal
        onClose={handleCloseSubmittedModal}
        onViewJobStatus={handleViewJobStatus}
        show={showSubmittedModal}
        taskId={taskId}
      />

      <BulkActionsDetailedKeywordReviewModal
        show={showReviewModal || checkFailed}
        status={checkFailed ? 'error' : 'results'}
        detailedKey={checkedDetailedKey}
        totalSelectedCount={checkedTotalSelectedCount}
        losses={keywordLosses || []}
        onBack={handleReviewModalBack}
        onSubmitAnyway={handleReviewModalSubmitAnyway}
        onRemoveAndSubmit={handleReviewModalRemoveAndSubmit}
      />

      <BulkActionsEditNavigationGuard
        skipRef={skipNavigationGuardRef}
        submitting={submitting || checking}
      />
    </Page>
  )
}

export default BulkActionsEditPage
