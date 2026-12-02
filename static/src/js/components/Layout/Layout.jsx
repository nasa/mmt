import React, { useState } from 'react'
import PropTypes from 'prop-types'
import {
  Link,
  Outlet,
  useMatch
} from 'react-router'
import classNames from 'classnames'
import Alert from 'react-bootstrap/Alert'
import Badge from 'react-bootstrap/Badge'
import Dropdown from 'react-bootstrap/Dropdown'
import Navbar from 'react-bootstrap/Navbar'
import {
  FaBook,
  FaExclamationTriangle,
  FaExternalLinkAlt,
  FaList,
  FaQuestionCircle,
  FaSignOutAlt,
  FaUserAlt
} from 'react-icons/fa'

import useAuthContext from '@/js/hooks/useAuthContext'
import usePermissions from '@/js/hooks/usePermissions'

import { getApplicationConfig, getUmmVersionsConfig } from 'sharedUtils/getConfig'

import Button from '../Button/Button'
import CollectionSelectionBar from '../CollectionSelectionBar/CollectionSelectionBar'
import CollectionSelectionNavigationGuard from '../CollectionSelectionNavigationGuard/CollectionSelectionNavigationGuard'
import ErrorBoundary from '../ErrorBoundary/ErrorBoundary'
import PrimaryNavigation from '../PrimaryNavigation/PrimaryNavigation'
import AboutModal from '../AboutModal/AboutModal'

import './Layout.scss'

/*
 * Renders a `Layout` component.
 *
 * The component is used to render the Layout for React Router
 *
 * @component
 * @example <caption>Render Layout component</caption>
 * return (
 *   <Layout />
 * )
 */
const Layout = ({ className, displayNav }) => {
  const {
    ummC,
    ummCit,
    ummS,
    ummT,
    ummV,
    ummVis
  } = getUmmVersionsConfig()

  const { bulkUpdateEnabled, displayProdWarning, env } = getApplicationConfig()
  const { user } = useAuthContext()

  // Hide the sticky selection bar on the edit page itself -- its Continue/Clear duplicate
  // what the page's own Remove/Submit buttons already do. The landing and task pages still
  // need it (e.g. reaching the landing page via the sidebar with an existing selection).
  // useMatch (rather than comparing pathname directly) matches the route the same way
  // react-router itself does, so a trailing slash is recognized too.
  const isBulkActionsEditRoute = Boolean(useMatch('/:type/bulk-actions/edit'))

  const { hasSystemGroup, hasSystemKeywords, loading } = usePermissions({
    systemGroup: ['read'],
    systemKeywords: ['read']
  })

  const [showAboutModal, setShowAboutModal] = useState(false)

  if (loading) return null

  const canViewGroups = hasSystemGroup
  const canViewKeywords = hasSystemKeywords
  const canViewAdmin = canViewGroups // || canView* other permission if needed

  return (
    <>
      <div
        className="d-flex h-100 w-100 flex-grow-1 flex-column"
      >
        {
          // eslint-disable-next-line capitalized-comments
          // "displayProdWarning" is a string because it is a bamboo variable
          (env === 'production' && displayProdWarning === 'true') && (
            <Alert className="mb-0 rounded-0 d-flex align-items-center justify-content-center p-3 flex-column flex-sm-row" variant="warning">
              <span className="d-inline-flex align-items-center gap-1 me-3">
                <FaExclamationTriangle />
                <strong>Caution</strong>
              </span>
              <span className="text-center">
                You are currently viewing/editing the production CMR environment
              </span>
            </Alert>
          )
        }
        <ErrorBoundary>
          <main
            className={
              classNames([
                'w-100 d-flex flex-column flex-grow-1 flex-md-row overflow-hidden',
                {
                  [className]: className
                }
              ])
            }
          >
            {
              displayNav && (
                <Navbar
                  className="layout__sidebar d-flex flex-column flex-md-row md-w-100 align-items-stretch flex-grow-0 md-flex-grow-1 flex-shrink-0 bg-light py-0"
                  expand="md"
                >
                  <section className="position-relative d-flex w-100 flex-column overflow-y-auto flex-shrink-1">
                    {
                      env && env !== 'production' && (
                        <Badge className="layout__env-badge position-absolute" bg="orange" data-testid="env-badge">
                          <span className="visually-hidden">Environment: </span>
                          {(env === 'development' ? 'dev' : env).toUpperCase()}
                        </Badge>
                      )
                    }
                    <div className="px-2 py-4 flex-shrink-0 flex-grow-0 d-flex flex-row justify-content-between">
                      <Navbar.Brand className="d-block nasa text-wrap text-dark" as={Link} to="/">
                        <span className="layout__brand-earthdata d-block text-uppercase">Earthdata</span>
                        Metadata Management Tool
                      </Navbar.Brand>
                      <Navbar.Toggle aria-controls="primary-navigation" />
                    </div>
                    <Navbar.Collapse
                      id="primary-navigation"
                      className="flex-column align-items-stretch"
                    >
                      <PrimaryNavigation
                        items={
                          [
                            [
                              {
                                title: 'Collections',
                                version: `v${ummC}`,
                                children: [
                                  {
                                    to: '/collections',
                                    title: 'All Collections'
                                  },
                                  {
                                    to: '/drafts/collections',
                                    title: 'Drafts'
                                  },
                                  {
                                    to: '/collections/bulk-actions',
                                    title: 'Bulk Actions',
                                    // Marks this specific link so BulkActionsEditNavigationGuard
                                    // can tell it apart from other links to the same page, like
                                    // the edit page's breadcrumb (see isBlockedByLandingLink).
                                    state: { fromBulkActionsSidebarLink: true },
                                    visible: bulkUpdateEnabled
                                  },
                                  {
                                    to: '/templates/collections',
                                    title: 'Templates'
                                  },
                                  {
                                    to: '/permissions',
                                    title: 'Permissions'
                                  }
                                ]
                              },
                              {
                                title: 'Variables',
                                version: `v${ummV}`,
                                children: [
                                  {
                                    to: '/variables',
                                    title: 'All Variables'
                                  },
                                  {
                                    to: '/drafts/variables',
                                    title: 'Drafts'
                                  }
                                ]
                              },
                              {
                                title: 'Services',
                                version: `v${ummS}`,
                                children: [
                                  {
                                    to: '/services',
                                    title: 'All Services'
                                  },
                                  {
                                    to: '/drafts/services',
                                    title: 'Drafts'
                                  }
                                ]
                              },
                              {
                                title: 'Tools',
                                version: `v${ummT}`,
                                children: [
                                  {
                                    to: '/tools',
                                    title: 'All Tools'
                                  },
                                  {
                                    to: '/drafts/tools',
                                    title: 'Drafts'
                                  }
                                ]
                              },
                              {
                                title: 'Visualizations',
                                version: `v${ummVis}`,
                                children: [
                                  {
                                    to: '/visualizations',
                                    title: 'All Visualizations'
                                  },
                                  {
                                    to: '/drafts/visualizations',
                                    title: 'Drafts'
                                  }
                                ]
                              },
                              {
                                title: 'Citations',
                                version: `v${ummCit}`,
                                children: [
                                  {
                                    to: '/citations',
                                    title: 'All Citations'
                                  },
                                  {
                                    to: '/drafts/citations',
                                    title: 'Drafts'
                                  }
                                ]
                              },
                              {
                                title: 'Order Options',
                                children: [
                                  {
                                    to: '/order-options',
                                    title: 'All Order Options'
                                  }
                                ]
                              },
                              {
                                title: 'Groups',
                                children: [
                                  {
                                    to: '/groups',
                                    title: 'All Groups'
                                  }
                                ]
                              }
                            ],
                            [
                              {
                                title: 'Admin',
                                visible: canViewAdmin,
                                children: [
                                  {
                                    to: '/admin/groups',
                                    title: 'System Groups',
                                    visible: canViewGroups
                                  },
                                  {
                                    to: '/admin/keywordmanager',
                                    title: 'Keyword Manager',
                                    visible: canViewKeywords
                                  }
                                ]
                              }
                            ]
                          ]
                        }
                      />
                      <div
                        className="d-flex align-items-center justify-content-between p-2 pe-3 border-top mt-auto"
                      >
                        <Dropdown className="d-block text-secondary" drop="up">
                          <Dropdown.Toggle
                            id="user-dropdown"
                            className="pointer px-2"
                            role="button"
                            size="sm"
                            as={Button}
                            iconTitle="Arrow pointing up"
                            naked
                            Icon={FaUserAlt}
                          >
                            {`${user?.name} `}
                          </Dropdown.Toggle>

                          <Dropdown.Menu
                            className="bg-light-dark shadow"
                          >
                            <Dropdown.Item
                              className="layout__user-dropdown-item bg-light-dark d-flex align-items-center small"
                              onClick={
                                () => {
                                  setShowAboutModal(true)
                                }
                              }
                            >
                              <FaQuestionCircle className="me-2" />
                              About
                            </Dropdown.Item>
                            <Dropdown.Item
                              className="layout__user-dropdown-item bg-light-dark d-flex align-items-center small"
                              href="https://wiki.earthdata.nasa.gov/display/CMR/Metadata+Management+Tool+%28MMT%29+User%27s+Guide"
                              target="_blank"
                            >
                              <FaBook className="me-2" />
                              User Guide
                              <FaExternalLinkAlt className="ms-2 small" style={{ opacity: 0.625 }} />
                            </Dropdown.Item>
                            <Dropdown.Item
                              className="layout__user-dropdown-item bg-light-dark small"
                              as={Link}
                              to="/providers"
                            >
                              <FaList className="me-2" />
                              My Providers
                            </Dropdown.Item>
                            <Dropdown.Item
                              className="layout__user-dropdown-item bg-light-dark small"
                              as={Link}
                              to="/logout"
                            >
                              <FaSignOutAlt className="me-2" />
                              Logout
                            </Dropdown.Item>
                          </Dropdown.Menu>
                        </Dropdown>
                      </div>
                    </Navbar.Collapse>
                  </section>
                </Navbar>
              )
            }
            <Outlet />
          </main>
        </ErrorBoundary>
        {
          bulkUpdateEnabled && !isBulkActionsEditRoute && (
            <>
              <CollectionSelectionBar />
              <CollectionSelectionNavigationGuard />
            </>
          )
        }
      </div>
      <AboutModal show={showAboutModal} toggleModal={(state) => { setShowAboutModal(state) }} />
    </>
  )
}

Layout.defaultProps = {
  className: '',
  displayNav: true
}

Layout.propTypes = {
  className: PropTypes.string,
  displayNav: PropTypes.bool
}

export default Layout
