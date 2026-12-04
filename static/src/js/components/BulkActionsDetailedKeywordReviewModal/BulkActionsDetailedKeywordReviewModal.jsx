import React, { useState } from 'react'
import PropTypes from 'prop-types'
import { FaCheck, FaCopy } from 'react-icons/fa'
import pluralize from 'pluralize'

import Button from '@/js/components/Button/Button'
import CustomModal from '@/js/components/CustomModal/CustomModal'
import Table from '@/js/components/Table/Table'

import './BulkActionsDetailedKeywordReviewModal.scss'

const TABLE_COLUMNS = [
  {
    dataKey: 'conceptId',
    title: 'Concept ID',
    className: 'col-auto'
  },
  {
    dataKey: 'shortName',
    title: 'Short Name',
    className: 'col-auto'
  },
  {
    dataKey: 'version',
    title: 'Version',
    className: 'col-auto'
  },
  {
    dataKey: 'pathLabels',
    title: 'Keyword Path',
    className: 'col',
    dataAccessorFn: (pathLabels) => (
      <ul className="mb-0 ps-3">
        {pathLabels.map((pathLabel) => <li key={pathLabel}>{pathLabel}</li>)}
      </ul>
    )
  }
]

const buildCountSentence = (detailedKey, lossCount, totalSelectedCount) => (
  `${lossCount} of ${totalSelectedCount} selected collections have ${detailedKey} values that this update will permanently remove.`
)

// One row per collection -- a collection with more than one lost keyword entry lists every
// pathLabel in that single row's Keyword Path cell, rather than repeating the row.
const buildRows = (losses) => losses.map(({
  conceptId, shortName, version, lostEntries
}) => ({
  rowKey: conceptId,
  conceptId,
  shortName,
  version,
  pathLabels: lostEntries.map(({ pathLabel }) => pathLabel)
}))

const buildCopyText = (rows) => [
  'Concept ID\tShort Name',
  ...rows.map(({ conceptId, shortName }) => `${conceptId}\t${shortName}`)
].join('\n')

/**
 * @typedef {Object} BulkActionsDetailedKeywordReviewModalProps
 * @property {Boolean} show Whether the modal is open.
 * @property {'results'|'error'} status Whether to show the affected-collections list or an error.
 * @property {String} [detailedKey] The UMM-C field name being checked, 'DetailedVariable' or 'DetailedLocation'.
 * @property {Number} totalSelectedCount The total number of collections selected for the bulk update.
 * @property {Array<Object>} losses The affected collections and their lost keyword entries.
 * @property {Function} onBack A callback for the Back action.
 * @property {Function} onSubmitAnyway A callback for the Submit Anyway action.
 * @property {Function} onRemoveAndSubmit A callback for the Remove and submit action.
 */

/**
 * Renders a BulkActionsDetailedKeywordReviewModal component.
 *
 * Shows either an error message or a table of collections that would lose a
 * DetailedVariable/DetailedLocation value, with actions to go back, submit anyway, or
 * exclude the affected collections and submit.
 *
 * @component
 * @example <caption>Render a BulkActionsDetailedKeywordReviewModal</caption>
 * return (
 *   <BulkActionsDetailedKeywordReviewModal
 *     show={showReviewModal}
 *     status="results"
 *     detailedKey="DetailedVariable"
 *     totalSelectedCount={selectedCollections.length}
 *     losses={keywordLosses}
 *     onBack={handleBack}
 *     onSubmitAnyway={handleSubmitAnyway}
 *     onRemoveAndSubmit={handleRemoveAndSubmit}
 *   />
 * )
 */
const BulkActionsDetailedKeywordReviewModal = ({
  show,
  status,
  detailedKey,
  totalSelectedCount,
  losses,
  onBack,
  onSubmitAnyway,
  onRemoveAndSubmit
}) => {
  const [copyStatus, setCopyStatus] = useState(null)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildCopyText(buildRows(losses)))
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  // This component stays mounted (just hidden) between checks, so copyStatus would
  // otherwise still read "Copied" the next time the modal opens.
  const handleBack = () => {
    setCopyStatus(null)
    onBack()
  }

  if (status === 'error') {
    return (
      <CustomModal
        show={show}
        header="Review Before Submitting"
        message={`We couldn't check the selected collections for ${detailedKey} values.`}
        actions={
          [
            {
              label: 'Back',
              variant: 'secondary',
              onClick: handleBack
            }
          ]
        }
        toggleModal={handleBack}
      />
    )
  }

  const rows = buildRows(losses)

  // CMR's bulk-update endpoint rejects a request with zero concept ids -- if every selected
  // collection is affected, excluding them all would leave nothing to submit, so that
  // action is left off entirely rather than offered only to fail against CMR.
  const wouldExcludeEveryCollection = losses.length >= totalSelectedCount

  return (
    <CustomModal
      show={show}
      size="xl"
      header="Review Before Submitting"
      message={
        (
          <>
            <p>{buildCountSentence(detailedKey, losses.length, totalSelectedCount)}</p>
            <div className="d-flex justify-content-end mb-2">
              <Button
                onClick={handleCopy}
                size="sm"
                variant="outline-secondary"
                Icon={copyStatus === 'copied' ? FaCheck : FaCopy}
                iconTitle={copyStatus === 'copied' ? 'Checkmark' : 'Copy'}
              >
                {copyStatus === 'copied' ? 'Copied' : 'Copy list'}
              </Button>
            </div>
            {
              copyStatus === 'failed' && (
                <div className="text-danger small mb-2">Unable to copy the list. Try again.</div>
              )
            }
            <div className="bulk-actions-detailed-keyword-review-modal__list">
              <Table
                id="bulk-actions-detailed-keyword-review-modal-table"
                columns={TABLE_COLUMNS}
                data={rows}
                limit={rows.length}
                generateRowKey={({ rowKey }) => `row_${rowKey}`}
                generateCellKey={({ rowKey }, dataKey) => `column_${dataKey}_${rowKey}`}
              />
            </div>
          </>
        )
      }
      actions={
        [
          ...(
            wouldExcludeEveryCollection
              ? []
              : [
                {
                  label: `Exclude ${losses.length} ${pluralize('collection', losses.length)} and submit`,
                  variant: 'primary',
                  onClick: onRemoveAndSubmit
                }
              ]
          ),
          {
            label: 'Submit Anyway',
            variant: 'danger',
            onClick: onSubmitAnyway
          },
          {
            label: 'Back',
            variant: 'secondary',
            onClick: handleBack
          }
        ]
      }
      toggleModal={handleBack}
    />
  )
}

BulkActionsDetailedKeywordReviewModal.propTypes = {
  show: PropTypes.bool.isRequired,
  status: PropTypes.oneOf(['results', 'error']).isRequired,
  detailedKey: PropTypes.string,
  totalSelectedCount: PropTypes.number.isRequired,
  losses: PropTypes.arrayOf(PropTypes.shape({
    conceptId: PropTypes.string,
    shortName: PropTypes.string,
    version: PropTypes.string,
    lostEntries: PropTypes.arrayOf(PropTypes.shape({
      pathLabel: PropTypes.string
    }))
  })).isRequired,
  onBack: PropTypes.func.isRequired,
  onSubmitAnyway: PropTypes.func.isRequired,
  onRemoveAndSubmit: PropTypes.func.isRequired
}

BulkActionsDetailedKeywordReviewModal.defaultProps = {
  detailedKey: null
}

export default BulkActionsDetailedKeywordReviewModal
