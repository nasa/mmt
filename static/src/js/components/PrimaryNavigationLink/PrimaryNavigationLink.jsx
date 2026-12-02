import React from 'react'
import classNames from 'classnames'
import PropTypes from 'prop-types'
import { NavLink } from 'react-router'
import NavItem from 'react-bootstrap/NavItem'

import './PrimaryNavigationLink.scss'

/**
 * @typedef {Object} PrimaryNavigationLinkProps
 * @property {Array} [childItems] An optional array of children elements.
 * @property {Boolean} [isChild] An optional boolean to designate the item as a child.
 * @property {Boolean} [isActive] An optional boolean indicating this item is the active navigation item.
 * @property {Object} [state] An optional react-router location state to attach to the navigation.
 * @property {String} title The title for the item.
 * @property {String} to The page to link to.
 * @property {String} [version] An optional string to be used for the version.
 * @property {Number} [tabIndex] Sets the tab index on the link
 */

/*
 * Renders a `PrimaryNavigationLink` component.
 *
 * The component is used to create navigation item.
 *
 * @param {PrimaryNavigationLinkProps} props
 *
 * @component
 * @example <caption>Render a list custom of items</caption>
 * return (
 *   <PrimaryNavigationLink
 *      to="/"
 *      title="Home"
 *      childItems={
 *        [
 *          {
 *            title: 'Link title',
 *            to: '/link-location',
 *            version: 'v1.0.0',
 *          }
 *        ]
 *      }
 *   />
 * )
 */
const PrimaryNavigationLink = ({
  title,
  to,
  isActive,
  state,
  visible,
  tabIndex
}) => {
  if (!visible) return null

  return (
    <li className="d-flex flex-column">
      <NavItem
        className={
          classNames(
            'd-flex flex-row w-100'
          )
        }
      >
        <NavLink
          to={to}
          state={state}
          aria-current={isActive ? 'page' : false}
          className={
            () => classNames([
              'primary-navigation-link__link nav-link w-100 d-flex align-items-center justify-content-between py-1 px-2 ms-2 border-start border-2 rounded-0',
              {
                active: isActive,
                'border-light-dark': !isActive,
                'bg-light text-primary fw-bold border-blue': isActive
              }
            ])
          }
          tabIndex={tabIndex}
        >
          <div className="d-flex align-items-center">
            <span
              className={
                classNames([
                  'primary-navigation-link__title me-1 text-nowrap flex-grow-1 flex-shrink-1 align-items-center justify-content-center py-1',
                  {
                    'bg-light': !isActive
                  }
                ])
              }
            >
              {title}
            </span>
          </div>
        </NavLink>
      </NavItem>
    </li>
  )
}

PrimaryNavigationLink.defaultProps = {
  isActive: false,
  state: undefined,
  visible: true,
  tabIndex: '-1'
}

PrimaryNavigationLink.propTypes = {
  title: PropTypes.string.isRequired,
  to: PropTypes.string.isRequired,
  isActive: PropTypes.bool,
  // eslint-disable-next-line react/forbid-prop-types
  state: PropTypes.object,
  visible: PropTypes.bool,
  tabIndex: PropTypes.string
}

export default PrimaryNavigationLink
