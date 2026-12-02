import React from 'react'
import { useBlocker } from 'react-router'

import CustomModal from '../CustomModal/CustomModal'

import useCollectionSelectionContext from '../../hooks/useCollectionSelectionContext'

/**
 * Renders a `CollectionSelectionNavigationGuard` component.
 *
 * Warns the user before navigating anywhere other than the collections list itself or the
 * bulk-actions edit page while a selection is active, since confirming the navigation clears
 * that selection. Staying on the list page (e.g. paginating or changing a filter, which keeps
 * the same pathname) is exempt so routine browsing there isn't interrupted.
 *
 * @component
 * @example <caption>Renders a `CollectionSelectionNavigationGuard` component</caption>
 * return (
 *   <CollectionSelectionNavigationGuard />
 * )
 */
const CollectionSelectionNavigationGuard = () => {
  const { clearCollectionSelections, selectedCollections } = useCollectionSelectionContext()

  const blocker = useBlocker(({ nextLocation }) => {
    // Strips any trailing slash so e.g. '/collections/' (same page, different URL shape) is
    // still recognized as the list page rather than tripping the warning.
    const pathname = nextLocation.pathname.replace(/\/+$/, '')

    return (
      selectedCollections.length > 0
      && pathname !== '/collections'
      && pathname !== '/collections/bulk-actions/edit'
    )
  })

  return (
    <CustomModal
      show={blocker.state === 'blocked'}
      header="Leave Collections?"
      message="Navigating away from Collections will clear your bulk update selection. Are you sure you want to continue?"
      actions={
        [
          {
            label: 'Cancel',
            variant: 'secondary',
            onClick: () => blocker.reset()
          },
          {
            label: 'Leave',
            variant: 'danger',
            onClick: () => {
              clearCollectionSelections()
              blocker.proceed()
            }
          }
        ]
      }
      toggleModal={() => blocker.reset()}
    />
  )
}

export default CollectionSelectionNavigationGuard
