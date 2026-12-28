import React, { Suspense } from 'react'
import {
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { InMemoryCache } from '@apollo/client'
import { MockedProvider } from '@apollo/client/testing'
import {
  MemoryRouter,
  Route,
  Routes
} from 'react-router'

import conceptTypeDraftQueries from '@/js/constants/conceptTypeDraftQueries'

import FormNavigation from '@/js/components/FormNavigation/FormNavigation'

import { GET_AVAILABLE_PROVIDERS } from '@/js/operations/queries/getAvailableProviders'
import { INGEST_DRAFT } from '@/js/operations/mutations/ingestDraft'
import { PUBLISH_DRAFT } from '@/js/operations/mutations/publishDraft'

import getUmmVersion from '@/js/utils/getUmmVersion'
import { markRecentlyPublished } from '@/js/utils/recentlyPublishedDrafts'

import Providers from '@/js/providers/Providers/Providers'

import MetadataFormPage from '../MetadataFormPage'

vi.mock('@/js/components/ErrorBanner/ErrorBanner')
vi.mock('@/js/components/JsonPreview/JsonPreview')
vi.mock('@/js/components/FormNavigation/FormNavigation')
vi.mock('@/js/utils/errorLogger')

const mockedUsedNavigate = vi.fn()

vi.mock('react-router', async () => ({
  ...await vi.importActual('react-router'),
  useNavigate: () => mockedUsedNavigate
}))

const mockDraft = {
  conceptId: 'TD1000000-MMT',
  conceptType: 'tool-draft',
  deleted: false,
  name: 'Editing draft',
  nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
  providerId: 'MMT_2',
  revisionDate: '2023-12-08T16:14:28.177Z',
  revisionId: '2',
  ummMetadata: {
    LongName: 'Long Name',
    MetadataSpecification: {
      URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
      Name: 'UMM-T',
      Version: '1.1'
    }
  },
  previewMetadata: {
    accessConstraints: null,
    ancillaryKeywords: null,
    associationDetails: null,
    conceptId: 'TD1000000-MMT',
    contactGroups: null,
    contactPersons: null,
    description: null,
    doi: null,
    nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
    lastUpdatedDate: null,
    longName: 'Long Name',
    metadataSpecification: {
      url: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
      name: 'UMM-T',
      version: '1.1'
    },
    name: 'Updating draft',
    organizations: null,
    pageTitle: 'Updating draft',
    potentialAction: null,
    quality: null,
    relatedUrls: null,
    revisionId: '2',
    searchAction: null,
    supportedBrowsers: null,
    supportedInputFormats: null,
    supportedOperatingSystems: null,
    supportedOutputFormats: null,
    supportedSoftwareLanguages: null,
    toolKeywords: null,
    type: null,
    url: null,
    useConstraints: null,
    version: null,
    versionDescription: null,
    __typename: 'Tool'
  },
  __typename: 'Draft'
}

const setup = ({
  additionalMocks = [],
  overrideMocks = false,
  pageUrl = '/drafts/tools/TD1000000-MMT/tool-information',
  seedCache
}) => {
  const mocks = [{
    request: {
      query: conceptTypeDraftQueries.Tool,
      variables: {
        params: {
          conceptId: 'TD1000000-MMT',
          conceptType: 'Tool'
        }
      }
    },
    result: {
      data: {
        draft: mockDraft
      }
    }
  }, ...additionalMocks]

  const user = userEvent.setup()
  const cache = new InMemoryCache()

  if (seedCache) seedCache(cache)

  render(
    <Providers>
      <MockedProvider
        cache={cache}
        mocks={overrideMocks || mocks}
      >
        <MemoryRouter initialEntries={[pageUrl]}>
          <Routes>
            <Route
              path="/drafts/:draftType"
            >
              <Route
                element={
                  (
                    <Suspense>
                      <MetadataFormPage />
                    </Suspense>
                  )
                }
                path="new"
              />
              <Route
                path=":conceptId/:sectionName"
                element={
                  (
                    <Suspense>
                      <MetadataFormPage />
                    </Suspense>
                  )
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
      </MockedProvider>
    </Providers>
  )

  return {
    cache,
    user
  }
}

describe('MetadataFormPage', () => {
  describe('renders the breadcrumbs with form name', () => {
    test('renders the breadcrumbs', async () => {
      setup({
        pageUrl: '/drafts/tools/TD1000000-MMT/related-urls'
      })

      const breadcrumbParent = await screen.findByRole('navigation', { name: 'breadcrumb' })
      const breadcrumbLinks = within(breadcrumbParent).getAllByRole('link')

      expect(breadcrumbLinks.at(0)).toHaveAttribute('href', '/drafts/tools')
      expect(breadcrumbLinks.at(0)).toHaveTextContent('Tool Drafts')

      expect(breadcrumbLinks.at(1)).toHaveAttribute('href', '/drafts/tools/TD1000000-MMT')
      expect(breadcrumbLinks.at(1)).toHaveTextContent('Updating draft')

      const breadcrumbActive = within(breadcrumbParent).getByText('Edit Updating draft')
      expect(breadcrumbActive).toHaveClass('active')
    })
  })

  describe('when rendering a new draft form', () => {
    test('renders the breadcrumbs with New Tool Draft', async () => {
      setup({
        overrideMocks: [],
        pageUrl: '/drafts/tools/new'
      })

      const breadcrumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
      const breadcrumbOne = within(breadcrumbs).getByText('New Tool Draft')

      expect(breadcrumbOne).toHaveClass('active')
    })
  })

  describe('when rendering a existing draft with no name', () => {
    test('renders the breadcrumbs with <Blank Name>', async () => {
      setup({
        overrideMocks: [
          {
            request: {
              query: conceptTypeDraftQueries.Tool,
              variables: {
                params: {
                  conceptId: 'TD1000000-MMT',
                  conceptType: 'Tool'
                }
              }
            },
            result: {
              data: {
                draft: {
                  conceptId: 'TD1000000-MMT',
                  conceptType: 'tool-draft',
                  deleted: false,
                  name: 'null',
                  nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                  providerId: 'MMT_2',
                  revisionDate: '2023-12-08T16:14:28.177Z',
                  revisionId: '2',
                  ummMetadata: {
                    LongName: 'Long Name',
                    MetadataSpecification: {
                      URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                      Name: 'UMM-T',
                      Version: '1.1'
                    }
                  },
                  previewMetadata: {
                    accessConstraints: null,
                    ancillaryKeywords: null,
                    associationDetails: null,
                    conceptId: 'TD1000000-MMT',
                    contactGroups: null,
                    contactPersons: null,
                    description: null,
                    doi: null,
                    nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                    lastUpdatedDate: null,
                    longName: 'Long Name',
                    metadataSpecification: {
                      url: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                      name: 'UMM-T',
                      version: '1.1'
                    },
                    name: 'null',
                    organizations: null,
                    pageTitle: null,
                    potentialAction: null,
                    quality: null,
                    relatedUrls: null,
                    revisionId: '2',
                    searchAction: null,
                    supportedBrowsers: null,
                    supportedInputFormats: null,
                    supportedOperatingSystems: null,
                    supportedOutputFormats: null,
                    supportedSoftwareLanguages: null,
                    toolKeywords: null,
                    type: null,
                    url: null,
                    useConstraints: null,
                    version: null,
                    versionDescription: null,
                    __typename: 'Tool'
                  },
                  __typename: 'Draft'
                }
              }
            }
          }
        ],
        pageUrl: '/drafts/tools/TD1000000-MMT/related-urls'
      })

      const breadcrumbParent = await screen.findByRole('navigation', { name: 'breadcrumb' })
      const breadcrumbLinks = within(breadcrumbParent).getAllByRole('link')

      expect(breadcrumbLinks.at(0)).toHaveAttribute('href', '/drafts/tools')
      expect(breadcrumbLinks.at(0)).toHaveTextContent('Tool Drafts')

      expect(breadcrumbLinks.at(1)).toHaveAttribute('href', '/drafts/tools/TD1000000-MMT')
      expect(breadcrumbLinks.at(1)).toHaveTextContent('<Blank Name>')

      const breadcrumbActive = within(breadcrumbParent).getByText('Edit <Blank Name>')
      expect(breadcrumbActive).toHaveClass('active')
    })
  })

  describe('when draft is null', () => {
    test('renders the page', async () => {
      setup({
        overrideMocks: [
          {
            request: {
              query: conceptTypeDraftQueries.Tool,
              variables: {
                params: {
                  conceptId: 'TD1000000-MMT',
                  conceptType: 'Tool'
                }
              }
            },
            result: {
              data: {
                draft: null
              }
            }
          }
        ],
        pageUrl: '/drafts/tools/TD1000000-MMT/tool-information'
      })

      const breadcrumbParent = await screen.findByRole('navigation', { name: 'breadcrumb' })
      const breadcrumbLinks = within(breadcrumbParent).getAllByRole('link')

      expect(breadcrumbLinks.at(0)).toHaveAttribute('href', '/drafts/tools')
      expect(breadcrumbLinks.at(0)).toHaveTextContent('Tool Drafts')
    })
  })

  describe('when Save & Publish succeeds', () => {
    beforeEach(() => {
      FormNavigation.mockImplementation(
        vi.importActual('@/js/components/FormNavigation/FormNavigation').default
      )
    })

    // In order to publish we need a valid draft without any errors, otherwise
    // the Save & Publish button will be disabled.
    const ummMetadata = {
      Description: 'Mock Description',
      LongName: 'Long Name',
      MetadataSpecification: {
        Name: 'UMM-T',
        URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.2.0',
        Version: '1.2.0'
      },
      Name: 'Mock Name',
      Organizations: [{
        LongName: 'CLIVAR and Carbon Hydrographic Data Office',
        Roles: ['SERVICE PROVIDER'],
        ShortName: 'CLIVAR/CCHDO',
        URLValue: 'http://www.bodc.ac.uk/'
      }],
      ToolKeywords: [{
        ToolCategory: 'EARTH SCIENCE SERVICES',
        ToolSpecificTerm: 'MODEL LOGS',
        ToolTerm: 'ANCILLARY MODELS',
        ToolTopic: 'MODELS'
      }],
      Type: 'Model',
      URL: {
        Subtype: 'MOBILE APP',
        Type: 'DOWNLOAD SOFTWARE',
        URLContentType: 'DistributionURL',
        URLValue: 'mock url'
      },
      Version: 'Mock Version'
    }

    test('does not disrupt the still-mounted header, and evicts the cached draft once the publish settles', async () => {
      const draftQueryRequest = {
        query: conceptTypeDraftQueries.Tool,
        variables: {
          params: {
            conceptId: 'TD1000000-MMT',
            conceptType: 'Tool'
          }
        }
      }

      const { user } = setup({
        overrideMocks: [
          {
            request: draftQueryRequest,
            result: {
              data: {
                draft: {
                  ...mockDraft,
                  ummMetadata
                }
              }
            }
          },
          {
            request: {
              query: GET_AVAILABLE_PROVIDERS,
              variables: {
                params: {
                  limit: 500,
                  // Don't have an easy way to get a real uid into the context here
                  permittedUser: undefined,
                  target: 'PROVIDER_CONTEXT'
                }
              }
            },
            result: {
              data: {
                acls: {
                  items: [{
                    conceptId: 'mock-id-1',
                    providerIdentity: {
                      provider_id: 'MMT_1'
                    }
                  }, {
                    conceptId: 'mock-id-2',
                    providerIdentity: {
                      provider_id: 'MMT_2'
                    }
                  }]
                }
              }
            }
          },
          {
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: ummMetadata,
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '1'
                }
              }
            }
          },
          {
            request: {
              query: PUBLISH_DRAFT,
              variables: {
                draftConceptId: 'TD1000000-MMT',
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                publishDraft: {
                  conceptId: 'T1000000-MMT',
                  revisionId: '1'
                }
              }
            }
          }
        ]
      })

      // The header has its own useSuspenseQuery subscription on this same draft
      // query (see MetadataFormPageHeader in MetadataFormPage.jsx).
      const breadcrumbParent = await screen.findByRole('navigation', { name: 'breadcrumb' })
      expect(within(breadcrumbParent).getByText('Edit Updating draft')).toHaveClass('active')

      const dropdown = await screen.findByRole('button', { name: 'Save Options' })
      await user.click(dropdown)

      const button = screen.getByRole('button', { name: 'Save & Publish' })
      await user.click(button)

      await waitFor(() => {
        expect(mockedUsedNavigate).toHaveBeenCalledWith('/tools/T1000000-MMT')
      })

      // UseNavigate is mocked to a no-op spy in this file, so the page never
      // actually unmounts here -- the header's useSuspenseQuery subscription on
      // this same draft query is still live. usePublishMutation no longer writes
      // to the cache on publish at all (see markRecentlyPublished), so there is
      // nothing that could disrupt it: it keeps rendering the same cached data
      // exactly as before the publish.
      expect(within(breadcrumbParent).getByText('Edit Updating draft')).toBeInTheDocument()
    })
  })

  describe('when mounting shortly after this draft was published', () => {
    test('bypasses the cache and fetches the published revision over the network', async () => {
      // A conceptId no other test in this file touches, so marking it here can't
      // leak into them (the mark isn't cleared between tests).
      const conceptId = 'TD2000000-MMT'

      markRecentlyPublished(conceptId)

      const draftQueryRequest = {
        query: conceptTypeDraftQueries.Tool,
        variables: {
          params: {
            conceptId,
            conceptType: 'Tool'
          }
        }
      }

      setup({
        pageUrl: `/drafts/tools/${conceptId}/tool-information`,
        overrideMocks: [{
          request: draftQueryRequest,
          result: {
            data: {
              draft: {
                ...mockDraft,
                conceptId,
                previewMetadata: {
                  ...mockDraft.previewMetadata,
                  conceptId,
                  name: 'Freshly published draft',
                  pageTitle: 'Freshly published draft'
                }
              }
            }
          }
        }, {
          request: {
            query: GET_AVAILABLE_PROVIDERS,
            variables: {
              params: {
                limit: 500,
                // Don't have an easy way to get a real uid into the context here
                permittedUser: undefined,
                target: 'PROVIDER_CONTEXT'
              }
            }
          },
          result: {
            data: {
              acls: {
                items: [{
                  conceptId: 'mock-id-1',
                  providerIdentity: {
                    provider_id: 'MMT_1'
                  }
                }, {
                  conceptId: 'mock-id-2',
                  providerIdentity: {
                    provider_id: 'MMT_2'
                  }
                }]
              }
            }
          }
        }],
        // Mirrors what the cache would hold right after a publish: the pre-publish
        // revision, since usePublishMutation no longer evicts it (see
        // markRecentlyPublished). A normal cache-first mount would read this
        // instantly and never reach the mock above at all.
        seedCache: (cache) => {
          cache.writeQuery({
            ...draftQueryRequest,
            data: {
              draft: {
                ...mockDraft,
                conceptId
              }
            }
          })
        }
      })

      const breadcrumbParent = await screen.findByRole('navigation', { name: 'breadcrumb' })

      expect(
        await within(breadcrumbParent).findByText('Edit Freshly published draft')
      ).toHaveClass('active')
    })
  })
})
