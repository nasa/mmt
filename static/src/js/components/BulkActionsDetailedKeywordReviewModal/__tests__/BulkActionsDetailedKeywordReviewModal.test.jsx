import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import BulkActionsDetailedKeywordReviewModal from '../BulkActionsDetailedKeywordReviewModal'

const oneCollectionLoss = [
  {
    conceptId: 'C1-TESTPROV',
    shortName: 'ShortName1',
    version: '1',
    lostEntries: [
      { pathLabel: 'EARTH SCIENCE > ATMOSPHERE > CLOUDS > DetailedVariable: Cloud Base Height' }
    ]
  }
]

const twoCollectionLosses = [
  ...oneCollectionLoss,
  {
    conceptId: 'C2-TESTPROV',
    shortName: 'ShortName2',
    version: '2',
    lostEntries: [
      { pathLabel: 'EARTH SCIENCE > OCEANS > OCEAN TEMPERATURE > DetailedVariable: Sea Surface Temperature' }
    ]
  }
]

const setup = ({
  overrideProps = {}
} = {}) => {
  const user = userEvent.setup()

  const onBack = vi.fn()
  const onSubmitAnyway = vi.fn()
  const onRemoveAndSubmit = vi.fn()

  render(
    <BulkActionsDetailedKeywordReviewModal
      show
      status="results"
      detailedKey="DetailedVariable"
      totalSelectedCount={1}
      losses={oneCollectionLoss}
      onBack={onBack}
      onSubmitAnyway={onSubmitAnyway}
      onRemoveAndSubmit={onRemoveAndSubmit}
      {...overrideProps}
    />
  )

  return {
    user,
    onBack,
    onSubmitAnyway,
    onRemoveAndSubmit
  }
}

describe('BulkActionsDetailedKeywordReviewModal', () => {
  describe('when status is "error"', () => {
    test('shows only an explanation and a Back button', () => {
      setup({
        overrideProps: {
          status: 'error',
          losses: []
        }
      })

      expect(screen.getByText('Review Before Submitting')).toBeInTheDocument()
      expect(screen.getByText(
        "We couldn't check the selected collections for DetailedVariable values."
      )).toBeInTheDocument()

      expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Submit Anyway' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /collection.*and submit/ })).not.toBeInTheDocument()
    })

    test('clicking Back calls onBack', async () => {
      const { user, onBack } = setup({
        overrideProps: {
          status: 'error',
          losses: []
        }
      })

      await user.click(screen.getByRole('button', { name: 'Back' }))

      expect(onBack).toHaveBeenCalledTimes(1)
    })
  })

  describe('when status is "results"', () => {
    describe('the count sentence', () => {
      test('reads "X of Y selected collections have <detailedKey> values that this update will permanently remove"', () => {
        setup({
          overrideProps: {
            detailedKey: 'DetailedLocation',
            totalSelectedCount: 3
          }
        })

        expect(screen.getByText(
          '1 of 3 selected collections have DetailedLocation values that this update will permanently remove.'
        )).toBeInTheDocument()
      })
    })

    describe('the affected-collections table', () => {
      test('renders one row per collection with its Concept ID, Short Name, Version, and Keyword Path', () => {
        setup({
          overrideProps: {
            losses: twoCollectionLosses,
            totalSelectedCount: 2
          }
        })

        expect(screen.getByText('C1-TESTPROV')).toBeInTheDocument()
        expect(screen.getByText('ShortName1')).toBeInTheDocument()
        expect(screen.getByText('C2-TESTPROV')).toBeInTheDocument()
        expect(screen.getByText('ShortName2')).toBeInTheDocument()

        expect(screen.getByText(
          'EARTH SCIENCE > ATMOSPHERE > CLOUDS > DetailedVariable: Cloud Base Height'
        )).toBeInTheDocument()

        expect(screen.getByText(
          'EARTH SCIENCE > OCEANS > OCEAN TEMPERATURE > DetailedVariable: Sea Surface Temperature'
        )).toBeInTheDocument()

        // Header row + one row per collection -- not one row per lost keyword entry.
        expect(screen.getAllByRole('row')).toHaveLength(3)
      })

      test('lists every lost keyword path for a collection in that same row', () => {
        const lossesWithTwoPaths = [
          {
            conceptId: 'C1-TESTPROV',
            shortName: 'ShortName1',
            version: '1',
            lostEntries: [
              { pathLabel: 'EARTH SCIENCE > ATMOSPHERE > CLOUDS > DetailedVariable: Cloud Base Height' },
              { pathLabel: 'EARTH SCIENCE > OCEANS > OCEAN TEMPERATURE > DetailedVariable: Sea Surface Temperature' }
            ]
          }
        ]

        setup({
          overrideProps: {
            losses: lossesWithTwoPaths,
            totalSelectedCount: 1
          }
        })

        expect(screen.getByText(
          'EARTH SCIENCE > ATMOSPHERE > CLOUDS > DetailedVariable: Cloud Base Height'
        )).toBeInTheDocument()

        expect(screen.getByText(
          'EARTH SCIENCE > OCEANS > OCEAN TEMPERATURE > DetailedVariable: Sea Surface Temperature'
        )).toBeInTheDocument()

        // Header row + exactly one data row -- both paths belong to the same collection.
        expect(screen.getAllByRole('row')).toHaveLength(2)
        expect(screen.getAllByText('ShortName1')).toHaveLength(1)
      })
    })

    describe('Exclude and submit', () => {
      test('is labeled with the loss count, singular for one collection', () => {
        setup({
          overrideProps: {
            losses: oneCollectionLoss,
            totalSelectedCount: 2
          }
        })

        expect(screen.getByRole('button', { name: 'Exclude 1 collection and submit' })).toBeEnabled()
      })

      test('is labeled with the loss count, plural for more than one collection', () => {
        setup({
          overrideProps: {
            losses: twoCollectionLosses,
            totalSelectedCount: 3
          }
        })

        expect(screen.getByRole('button', { name: 'Exclude 2 collections and submit' })).toBeEnabled()
      })

      test('is left off entirely when every selected collection is affected', () => {
        setup({
          overrideProps: {
            losses: oneCollectionLoss,
            totalSelectedCount: 1
          }
        })

        expect(screen.queryByRole('button', { name: /collection.*and submit/ })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Submit Anyway' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
      })

      test('calls onRemoveAndSubmit when clicked', async () => {
        const { user, onRemoveAndSubmit } = setup({
          overrideProps: {
            losses: oneCollectionLoss,
            totalSelectedCount: 2
          }
        })

        await user.click(screen.getByRole('button', { name: 'Exclude 1 collection and submit' }))

        expect(onRemoveAndSubmit).toHaveBeenCalledTimes(1)
      })
    })

    describe('Submit Anyway', () => {
      test('calls onSubmitAnyway when clicked', async () => {
        const { user, onSubmitAnyway } = setup()

        await user.click(screen.getByRole('button', { name: 'Submit Anyway' }))

        expect(onSubmitAnyway).toHaveBeenCalledTimes(1)
      })
    })

    describe('Back', () => {
      test('calls onBack when clicked', async () => {
        const { user, onBack } = setup()

        await user.click(screen.getByRole('button', { name: 'Back' }))

        expect(onBack).toHaveBeenCalledTimes(1)
      })
    })

    describe('Copy list', () => {
      test('copies a tab-separated Concept ID/Short Name line per affected collection', async () => {
        const { user } = setup({
          overrideProps: {
            losses: twoCollectionLosses,
            totalSelectedCount: 2
          }
        })

        await user.click(screen.getByRole('button', { name: 'Copy Copy list' }))

        expect(await navigator.clipboard.readText()).toBe(
          [
            'Concept ID\tShort Name',
            'C1-TESTPROV\tShortName1',
            'C2-TESTPROV\tShortName2'
          ].join('\n')
        )

        expect(await screen.findByRole('button', { name: 'Checkmark Copied' })).toBeInTheDocument()
      })

      // Regression check: this component stays mounted (just hidden) between checks, so
      // without resetting on Back, the button would still read "Copied" the next time the
      // modal opens for a different check.
      test('resets to "Copy list" after clicking Back', async () => {
        const { user } = setup()

        await user.click(screen.getByRole('button', { name: 'Copy Copy list' }))

        expect(await screen.findByRole('button', { name: 'Checkmark Copied' })).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Back' }))

        expect(screen.getByRole('button', { name: 'Copy Copy list' })).toBeInTheDocument()
      })

      test('shows a failure message when the clipboard write rejects', async () => {
        const { user } = setup()

        vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Permission denied'))

        await user.click(screen.getByRole('button', { name: 'Copy Copy list' }))

        expect(await screen.findByText('Unable to copy the list. Try again.')).toBeInTheDocument()
      })
    })
  })
})
