import React, {
  Suspense,
  useEffect,
  useRef
} from 'react'
import {
  act,
  fireEvent,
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
import Form from '@rjsf/core'
import * as router from 'react-router'
import { v4 as uuidv4 } from 'uuid'

import conceptTypeDraftQueries from '@/js/constants/conceptTypeDraftQueries'

import errorLogger from '@/js/utils/errorLogger'
import getUmmVersion from '@/js/utils/getUmmVersion'

import relatedUrlsUiSchema from '@/js/schemas/uiSchemas/tools/relatedUrls'
import toolInformationUiSchema from '@/js/schemas/uiSchemas/tools/toolInformation'
import ummTSchema from '@/js/schemas/umm/ummTSchema'
import toolsConfiguration from '@/js/schemas/uiForms/toolsConfiguration'

import BoundingRectangleField from '@/js/components/BoundingRectangleField/BoundingRectangleField'
import CustomArrayFieldTemplate from '@/js/components/CustomArrayFieldTemplate/CustomArrayFieldTemplate'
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

import Providers from '@/js/providers/Providers/Providers'

import { GET_AVAILABLE_PROVIDERS } from '@/js/operations/queries/getAvailableProviders'
import { GET_TOOL_DRAFTS } from '@/js/operations/queries/getToolDrafts'
import { INGEST_DRAFT } from '@/js/operations/mutations/ingestDraft'
import { PUBLISH_DRAFT } from '@/js/operations/mutations/publishDraft'

import usePublishMutation from '@/js/hooks/usePublishMutation'

import MetadataForm from '../MetadataForm'

const defaultUsePublishMutationImpl = () => {
  const [publishDraft, setPublishDraft] = React.useState(null)
  const [error] = React.useState(null)

  const publishMutation = vi.fn(() => new Promise((resolve) => {
    setTimeout(() => {
      setPublishDraft({
        conceptId: 'T1000000-MMT',
        revisionId: '1'
      })

      resolve()
    }, 100)
  }))

  return {
    publishMutation,
    publishDraft,
    error
  }
}

vi.mock('@/js/hooks/usePublishMutation', () => ({
  default: vi.fn()
}))

vi.mock('@rjsf/core', () => ({
  default: vi.fn(({
    onChange,
    onBlur,
    formData,
    formContext = {}
  }) => {
    const { focusField } = formContext
    const shouldFocus = focusField === 'Name'
    const focusRef = useRef()

    useEffect(() => {
      // This useEffect for shouldFocus lets the refs be in place before trying to use them
      if (shouldFocus) {
        focusRef.current?.focus()
      }
    }, [shouldFocus])

    return (
      // This mock component renders a single input field for a 'Name' field. This allows the
      // tests that need to call onChange/onBlur to actually modify the state/context in MetadataForm
      <mock-Component data-testid="MockForm">
        <input
          id="ShortName"
          name="ShortName"
          aria-label="ShortName"
          type="text"
          onChange={
            (event) => {
              const { value } = event.target

              onChange({
                formData: {
                  ...formData,
                  ShortName: value
                }
              }, 'root_ShortName')
            }
          }
          onBlur={() => onBlur('mock-short-name')}
          value={formData.ShortName || ''}
        />

        <input
          id="EntryTitle"
          name="EntryTitle"
          aria-label="EntryTitle"
          type="text"
          onChange={
            (event) => {
              const { value } = event.target

              onChange({
                formData: {
                  ...formData,
                  EntryTitle: value
                }
              }, 'root_EntryTitle')
            }
          }
          onBlur={() => onBlur('mock-entry-title')}
          value={formData.EntryTitle || ''}
        />

        <input
          id="Name"
          name="Name"
          aria-label="Name"
          type="text"
          ref={focusRef}
          onChange={
            (event) => {
              const { value } = event.target

              onChange({
                formData: {
                  ...formData,
                  Name: value
                }
              }, 'root_Name')
            }
          }
          onBlur={() => onBlur('mock-name')}
          value={formData.Name || ''}
        />

      </mock-Component>
    )
  })
}))

vi.mock('@/js/components/ErrorBanner/ErrorBanner')
vi.mock('@/js/components/JsonPreview/JsonPreview')
vi.mock('@/js/components/FormNavigation/FormNavigation')
vi.mock('@/js/utils/errorLogger')

// Mock CodeMirror to render a standard textarea, so the real JsonPreview
// component can be exercised (in the 'when JsonPreview sends onApply' tests
// below) without pulling in CodeMirror's actual browser-only internals.
vi.mock('@uiw/react-codemirror', () => ({
  __esModule: true,
  default: ({ value, onChange, editable }) => (
    <textarea
      aria-label={editable === false ? 'Read-only JSON metadata' : 'Editable JSON metadata'}
      value={value || ''}
      onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      readOnly={editable === false}
    />
  )
}))

vi.mock('react-codemirror-merge', () => {
  /* eslint-disable react/prop-types, react/display-name */
  const CodeMirrorMerge = ({ children }) => <div data-testid="diff-viewer">{children}</div>
  CodeMirrorMerge.Original = () => null
  CodeMirrorMerge.Modified = () => null
  /* eslint-enable react/prop-types, react/display-name */

  return {
    __esModule: true,
    default: CodeMirrorMerge
  }
})

const mockedUsedNavigate = vi.fn()

vi.mock('react-router', async () => ({
  ...await vi.importActual('react-router'),
  useNavigate: () => mockedUsedNavigate
}))

// Overrides test-setup.js's plain-function uuid mock with a spy of the same
// return value, so a test can assert whether a fresh nativeId was generated
// (existingNativeId was falsy) without needing it to produce a different
// value each call.
vi.mock('uuid', () => ({
  v4: vi.fn(() => 'mock-uuid')
}))

const visualizationMockDraft = {
  conceptId: 'VISD1000000-MMT',
  description: null,
  generation: null,
  identifier: null,
  metadataSpecification: null,
  name: 'Name',
  pageTitle: null,
  nativeId: null,
  providerId: null,
  revisionDate: null,
  revisionId: null,
  revisions: {
    count: null,
    items: [{
      conceptId: null,
      revisionDate: null,
      revisionId: null,
      userId: null
    }]
  },
  collections: {
    count: null,
    items: [{
      conceptId: null,
      provider: null,
      shortName: null,
      title: null,
      version: null
    }]
  },
  scienceKeywords: null,
  spatialExtent: null,
  specification: null,
  subtitle: null,
  temporalExtents: null,
  title: null,
  ummMetadata: {
    Name: 'Name',
    MetadataSpecification: {
      URL: 'https://cdn.earthdata.nasa.gov/umm/visualization/v1.1.0',
      Name: 'UMM-VIS',
      Version: '1.1.0'
    }
  },
  visualizationType: null
}

const mockDraft = {
  conceptId: 'TD1000000-MMT',
  conceptType: 'tool-draft',
  deleted: false,
  name: null,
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
    name: null,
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

// A non-publish save evicts this query's cache entry (see ingestDraftMutation's
// `update` in MetadataForm.jsx), so the active useSuspenseQuery immediately
// refetches it. Tests exercising that flow need a second copy of this mock.
const toolDraftQueryMock = {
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
}

// Builds the refetch response for a save, reflecting the revision and metadata
// CMR would actually return for that save rather than repeating the stale
// pre-save draft. `ummMetadataOverrides` should match the fields the test's
// INGEST_DRAFT mock reports as saved.
const buildToolDraftRefetchMock = (ummMetadataOverrides = {}) => ({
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
        ...mockDraft,
        revisionId: '3',
        ummMetadata: {
          ...mockDraft.ummMetadata,
          ...ummMetadataOverrides
        }
      }
    }
  }
})

const setup = ({
  additionalMocks = [],
  overrideMocks = false,
  pageUrl = '/drafts/tools/TD1000000-MMT/tool-information'
}) => {
  const mocks = [{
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
  }, toolDraftQueryMock, ...additionalMocks]

  const user = userEvent.setup()

  // Mirrors the Draft keyFields policy in GraphQLProvider.jsx, so the cache
  // normalizes Draft objects to a `{ __ref }` the same way production does.
  // MockedProvider's own default cache has no typePolicies and would store
  // Draft responses inline, masking any bug in ingestDraftMutation's
  // cache.modify.
  const cache = new InMemoryCache({
    typePolicies: {
      Draft: {
        keyFields: ({
          conceptId, revisionId, __typename: typename
        }) => [typename, conceptId, revisionId].filter(Boolean).join('-')
      }
    }
  })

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
                      <MetadataForm />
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
                      <MetadataForm />
                    </Suspense>
                  )
                }
              />
              <Route
                path=":conceptId/:sectionName/:fieldName"
                element={
                  (
                    <Suspense>
                      <MetadataForm />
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

describe('MetadataForm', () => {
  beforeEach(() => {
    usePublishMutation.mockImplementation(defaultUsePublishMutationImpl)
  })

  describe('when the concept type is a Tool draft', () => {
    describe('when on the related-urls form', () => {
      test('renders a Form component', async () => {
        setup({
          pageUrl: '/drafts/tools/TD1000000-MMT/related-urls'
        })

        await waitFor(() => {
          expect(Form).toHaveBeenCalledWith(expect.objectContaining({
            fields: {
              BoundingRectangle: BoundingRectangleField,
              keywordPicker: KeywordPicker,
              layout: GridLayout,
              OneOfField,
              streetAddresses: StreetAddressField,
              TitleField: CustomTitleField
            },
            formData: {
              LongName: 'Long Name',
              MetadataSpecification: {
                Name: 'UMM-T',
                URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                Version: '1.1'
              }
            },
            schema: expect.objectContaining({
              properties: expect.objectContaining({
                RelatedURLs: {
                  description:
                  'A URL associated with the web user interface or downloadable tool, e.g., the home page for the tool provider which is responsible for the tool.',
                  type: 'array',
                  items: {
                    $ref: '#/definitions/RelatedURLType'
                  },
                  minItems: 0
                }
              })
            }),
            uiSchema: relatedUrlsUiSchema,
            templates: {
              ArrayFieldTemplate: CustomArrayFieldTemplate,
              FieldTemplate: CustomFieldTemplate,
              TitleFieldTemplate: CustomTitleFieldTemplate
            },
            widgets: {
              CheckboxWidget: CustomRadioWidget,
              CountrySelectWidget: CustomCountrySelectWidget,
              DateTimeWidget: CustomDateTimeWidget,
              RadioWidget: CustomRadioWidget,
              SelectWidget: CustomSelectWidget,
              TextareaWidget: CustomTextareaWidget,
              TextWidget: CustomTextWidget,
              UniqueItemsArrayWidget: UniqueItemsArray
            }
          }), {})
        })

        expect(Form).toHaveBeenCalledTimes(2)
      })
    })

    describe('when rendering a new draft form', () => {
      test('renders the Form component for the tool-information page', async () => {
        setup({
          overrideMocks: [],
          pageUrl: '/drafts/tools/new'
        })

        await waitFor(() => {
          expect(Form).toHaveBeenCalledTimes(2)
        })

        expect(Form).toHaveBeenCalledWith(expect.objectContaining({
          fields: {
            BoundingRectangle: BoundingRectangleField,
            OneOfField,
            TitleField: CustomTitleField,
            keywordPicker: KeywordPicker,
            layout: GridLayout,
            streetAddresses: StreetAddressField
          },
          formData: {},
          schema: expect.objectContaining({
            properties: expect.objectContaining({
              Name: {
                description: 'The name of the downloadable tool or web user interface.',
                type: 'string',
                minLength: 1,
                maxLength: 85
              }
            })
          }),
          uiSchema: toolInformationUiSchema,
          templates: {
            ArrayFieldTemplate: CustomArrayFieldTemplate,
            FieldTemplate: CustomFieldTemplate,
            TitleFieldTemplate: CustomTitleFieldTemplate
          },
          widgets: {
            CheckboxWidget: CustomRadioWidget,
            CountrySelectWidget: CustomCountrySelectWidget,
            DateTimeWidget: CustomDateTimeWidget,
            RadioWidget: CustomRadioWidget,
            SelectWidget: CustomSelectWidget,
            TextWidget: CustomTextWidget,
            TextareaWidget: CustomTextareaWidget,
            UniqueItemsArrayWidget: UniqueItemsArray
          }
        }), {})
      })
    })

    test('renders a FormNavigation and JsonPreview component', async () => {
      setup({})

      await waitFor(() => {
        expect(FormNavigation).toHaveBeenCalledWith(expect.objectContaining({
          draft: {
            LongName: 'Long Name',
            MetadataSpecification: {
              URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
              Name: 'UMM-T',
              Version: '1.1'
            }
          },
          formSections: toolsConfiguration,
          loading: false,
          schema: ummTSchema,
          visitedFields: []
        }), {})
      })

      expect(FormNavigation).toHaveBeenCalledTimes(2)

      expect(JsonPreview).toHaveBeenCalledTimes(2)
    })
  })

  describe('when the draft has no pending changes', () => {
    test('passes hasPendingChanges as false on initial load', async () => {
      setup({})

      await waitFor(() => {
        expect(FormNavigation).toHaveBeenCalledWith(expect.objectContaining({
          hasPendingChanges: false
        }), {})
      })
    })

    test('keeps hasPendingChanges false when `@rjsf/core` syncs in formData with no field id (e.g. default-filling on mount)', async () => {
      // `@rjsf/core` calls `onChange` with just the form state (no second `id`
      // argument) when it's syncing in schema defaults, as opposed to a real,
      // user-driven field edit, which always includes a field id.
      const syncsDefaultsImplementation = ({ onChange, formData }) => {
        useEffect(() => {
          onChange({
            formData: {
              ...formData,
              Name: 'Defaulted Name'
            }
          })
        }, [])

        return <mock-Component data-testid="MockForm" />
      }

      // MetadataForm renders Form twice before settling (once while the draft is
      // still loading, once with the fetched data), so queue the override twice.
      Form
        .mockImplementationOnce(syncsDefaultsImplementation)
        .mockImplementationOnce(syncsDefaultsImplementation)

      setup({})

      await waitFor(() => {
        expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
          hasPendingChanges: false
        }), {})
      })
    })
  })

  describe('when the draft has pending changes', () => {
    test('passes hasPendingChanges as true as soon as a field changes, even before it is blurred', async () => {
      const { user } = setup({})

      const nameField = await screen.findByRole('textbox', { name: 'Name' })
      await user.type(nameField, 'Test Name')

      expect(FormNavigation).toHaveBeenCalledWith(expect.objectContaining({
        hasPendingChanges: true
      }), {})
    })

    test('passes hasPendingChanges as true when an array field item is added, removed, or reordered', async () => {
      // `@rjsf/core`'s ArrayField calls `onChange` with the array field's own id
      // (not undefined) when an item is added, removed, or reordered - this button
      // simulates that same call shape to confirm it's treated as a real change.
      // The added item has real content (not `{}`) so the change survives the
      // empty-property normalization below.
      const arrayFieldImplementation = ({ onChange, formData }) => (
        <mock-Component data-testid="MockForm">
          <button
            onClick={
              () => onChange({
                formData: {
                  ...formData,
                  RelatedURLs: [{ URLValue: 'https://example.com' }]
                }
              }, 'root_RelatedURLs')
            }
            type="button"
          >
            Add RelatedURLs item
          </button>
        </mock-Component>
      )

      // MetadataForm renders Form twice before settling (once while the draft is
      // still loading, once with the fetched data), so queue the override twice.
      Form
        .mockImplementationOnce(arrayFieldImplementation)
        .mockImplementationOnce(arrayFieldImplementation)

      const { user } = setup({})

      const addButton = await screen.findByRole('button', { name: 'Add RelatedURLs item' })
      await user.click(addButton)

      expect(FormNavigation).toHaveBeenCalledWith(expect.objectContaining({
        hasPendingChanges: true
      }), {})
    })

    test('passes hasPendingChanges as false when an array item is added but left completely empty', async () => {
      // An item with no content at all (`{}`) is indistinguishable from no item
      // once empty properties are normalized out, so it shouldn't enable Cancel
      // Pending Changes - there is nothing to lose by navigating away.
      const arrayFieldImplementation = ({ onChange, formData }) => (
        <mock-Component data-testid="MockForm">
          <button
            onClick={
              () => onChange({
                formData: {
                  ...formData,
                  RelatedURLs: [{}]
                }
              }, 'root_RelatedURLs')
            }
            type="button"
          >
            Add RelatedURLs item
          </button>
        </mock-Component>
      )

      Form
        .mockImplementationOnce(arrayFieldImplementation)
        .mockImplementationOnce(arrayFieldImplementation)

      const { user } = setup({})

      const addButton = await screen.findByRole('button', { name: 'Add RelatedURLs item' })
      await user.click(addButton)

      expect(FormNavigation).toHaveBeenCalledWith(expect.objectContaining({
        hasPendingChanges: false
      }), {})
    })
  })

  describe('when an edit is reverted back to its original value', () => {
    test('passes hasPendingChanges as false once a typed-then-deleted field matches the saved draft again', async () => {
      // `@rjsf/core` leaves an empty-string property behind (e.g. `Name: ''`)
      // rather than removing the key entirely, which made the raw draft and
      // originalDraft objects unequal even though the metadata they represent
      // is the same.
      const { user } = setup({})

      const nameField = await screen.findByRole('textbox', { name: 'Name' })
      await user.type(nameField, 'T')
      await user.clear(nameField)

      expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
        hasPendingChanges: false
      }), {})
    })
  })

  describe('when JsonPreview sends onApply', () => {
    beforeEach(() => {
      JsonPreview.mockImplementation(
        vi.importActual('@/js/components/JsonPreview/JsonPreview').default
      )
    })

    // Swapping in the real JsonPreview above persists for the rest of the file
    // otherwise (mockImplementation isn't undone by the global `clearMocks`),
    // which would affect unrelated tests' render-count assertions downstream.
    afterEach(() => {
      JsonPreview.mockReset()
    })

    test('passes hasPendingChanges as true once a JSON edit is applied', async () => {
      const { user } = setup({})

      await screen.findByRole('textbox', { name: 'Name' })

      await user.click(screen.getByRole('button', { name: 'Edit JSON' }))

      const textarea = screen.getByRole('textbox', { name: 'Editable JSON metadata' })
      const updatedJson = JSON.stringify({
        LongName: 'Updated Long Name',
        MetadataSpecification: {
          URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.2.0',
          Name: 'UMM-T',
          Version: '1.2.0'
        }
      }, null, 2)

      fireEvent.change(textarea, { target: { value: updatedJson } })

      await waitFor(() => {
        expect(screen.queryByText(/Please fix the following errors to continue/i)).not.toBeInTheDocument()
      })

      await user.click(screen.getByRole('button', { name: 'Continue' }))
      await user.click(screen.getByRole('button', { name: 'Apply' }))

      expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
        hasPendingChanges: true
      }), {})
    })
  })

  describe('when FormNavigation sends onCancel', () => {
    beforeEach(() => {
      FormNavigation.mockImplementation(
        vi.importActual('@/js/components/FormNavigation/FormNavigation').default
      )
    })

    test('resets the form to the original values', async () => {
      const { user } = setup({})

      // Fill out a form field
      const nameField = await screen.findByRole('textbox', { name: 'Name' })
      await user.type(nameField, 'Test Name')
      await user.tab()

      expect(await screen.findByRole('textbox', {
        name: 'Name',
        value: 'Test Name'
      })).toBeInTheDocument()

      expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
        visitedFields: ['mock-name']
      }), {})

      vi.clearAllMocks()

      const cancelButton = screen.getByRole('button', { name: 'Cancel Pending Changes' })
      await user.click(cancelButton)

      expect(await screen.findByRole('textbox', {
        name: 'Name',
        value: ''
      })).toBeInTheDocument()

      expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
        visitedFields: []
      }), {})
    })
  })

  describe('when FormNavigation sends onChange', () => {
    beforeEach(() => {
      FormNavigation.mockImplementation(
        vi.importActual('@/js/components/FormNavigation/FormNavigation').default
      )
    })

    test('updates the draft context value', async () => {
      const { user } = setup({})

      // Fill out a form field
      const nameField = await screen.findByRole('textbox', { name: 'Name' })
      await user.type(nameField, 'Test Name')

      expect(Form).toHaveBeenCalledWith(expect.objectContaining({
        formData: {
          LongName: 'Long Name',
          MetadataSpecification: {
            URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
            Name: 'UMM-T',
            Version: '1.1'
          },
          Name: 'Test Name'
        }
      }), {})
    })
  })

  describe('when FormNavigation sends onBlur', () => {
    beforeEach(() => {
      FormNavigation.mockImplementation(
        vi.importActual('@/js/components/FormNavigation/FormNavigation').default
      )
    })

    test('sets the field as a visistedField', async () => {
      const { user } = setup({})

      // Fill out a form field
      const nameField = await screen.findByRole('textbox', { name: 'Name' })
      await user.click(nameField)

      await act(async () => {
        nameField.blur()
      })

      expect(FormNavigation).toHaveBeenCalledWith(expect.objectContaining({
        visitedFields: ['mock-name']
      }), {})
    })
  })

  describe('when FormNavigation sends onSave', () => {
    beforeEach(() => {
      FormNavigation.mockImplementation(
        vi.importActual('@/js/components/FormNavigation/FormNavigation').default
      )
    })

    describe('when the saveType is save', () => {
      test('navigates to the current form and calls scrolls to the top', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          additionalMocks: [{
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  LongName: 'Long Name',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                    Name: 'UMM-T',
                    Version: '1.1'
                  }
                },
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '3'
                }
              }
            }
          }, buildToolDraftRefetchMock()]
        })

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save' })
        await user.click(button)

        expect(navigateSpy).toHaveBeenCalledTimes(1)
        expect(navigateSpy).toHaveBeenCalledWith('/drafts/tools/TD1000000-MMT/tool-information?revisionId=3', { replace: true })

        expect(window.scroll).toHaveBeenCalledTimes(1)
        expect(window.scroll).toHaveBeenCalledWith(0, 0)
      })

      test('resets hasPendingChanges once the draft is written to the origin draft', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          additionalMocks: [{
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  LongName: 'Long Name',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                    Name: 'UMM-T',
                    Version: '1.1'
                  },
                  Name: 'Test Name'
                },
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '3'
                }
              }
            }
          }, buildToolDraftRefetchMock({ Name: 'Test Name' })]
        })

        // Make a real, unsaved change so hasPendingChanges is true before saving
        const nameField = await screen.findByRole('textbox', { name: 'Name' })
        await user.type(nameField, 'Test Name')

        expect(FormNavigation).toHaveBeenCalledWith(expect.objectContaining({
          hasPendingChanges: true
        }), {})

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save' })
        await user.click(button)

        await waitFor(() => {
          expect(navigateSpy).toHaveBeenCalledTimes(1)
        })

        await waitFor(() => {
          expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
            hasPendingChanges: false
          }), {})
        })
      })

      test('keeps hasPendingChanges true if the user edits again while the save is still in flight, even once the resulting draft refetch resolves', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { cache, user } = setup({
          additionalMocks: [{
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  LongName: 'Long Name',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                    Name: 'UMM-T',
                    Version: '1.1'
                  },
                  Name: 'Test Name'
                },
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            // Keep the mutation pending for a bit, so a second edit can be made
            // while handleSave's onCompleted is still awaiting this response.
            delay: 300,
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '3'
                }
              }
            }
          }, buildToolDraftRefetchMock({ Name: 'Test Name' })]
        })

        const nameField = await screen.findByRole('textbox', { name: 'Name' })
        await user.type(nameField, 'Test Name')

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save' })
        await user.click(button)

        // Edit a different field while the save triggered above is still in flight
        const entryTitleField = await screen.findByRole('textbox', { name: 'EntryTitle' })
        await user.type(entryTitleField, 'Z')

        expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
          hasPendingChanges: true
        }), {})

        await waitFor(() => {
          expect(navigateSpy).toHaveBeenCalledTimes(1)
        })

        // The second edit arrived after the save request was submitted, so it's
        // still genuinely unsaved - hasPendingChanges must not have been cleared.
        expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
          hasPendingChanges: true
        }), {})

        // The save's own cache eviction (see ingestDraftMutation's `update` in
        // MetadataForm.jsx) forces a genuine refetch of this same query. Wait for
        // that network round trip to actually land in the cache...
        await waitFor(() => {
          const cachedResult = cache.readQuery({
            query: conceptTypeDraftQueries.Tool,
            variables: {
              params: {
                conceptId: 'TD1000000-MMT',
                conceptType: 'Tool'
              }
            }
          })

          expect(cachedResult.draft.revisionId).toBe('3')
        })

        // ...then confirm the unsaved EntryTitle edit survived it: MetadataForm's
        // [data] effect must skip syncing draft/originalDraft from this refetch
        // while hasFormDataChangedRef is still set, or it would silently overwrite
        // the in-flight edit with the (EntryTitle-less) refetched draft.
        expect(entryTitleField).toHaveValue('Z')
        expect(FormNavigation).toHaveBeenLastCalledWith(expect.objectContaining({
          hasPendingChanges: true
        }), {})
      })
    })

    describe('when the cached draft entry is already null before saving', () => {
      test('does not throw reading its ref, since a transient CMR-lag fetch can leave it that way', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { cache, user } = setup({
          additionalMocks: [{
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  LongName: 'Long Name',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                    Name: 'UMM-T',
                    Version: '1.1'
                  }
                },
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '3'
                }
              }
            }
          }, buildToolDraftRefetchMock()]
        })

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })

        // Force the cached `draft` entry to null directly, as checkForCMRFetchDraftLag
        // documents CMR can transiently return, without broadcasting the change --
        // MetadataForm's own state should stay exactly as rendered, so the save below
        // still ingests the same metadata it displayed. ingestDraftMutation's `update`
        // then sees this null (not a normalized {__ref}) as the existing cache value.
        cache.modify({
          fields: {
            draft: () => null
          },
          broadcast: false
        })

        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save' })
        await user.click(button)

        expect(navigateSpy).toHaveBeenCalledTimes(1)
        expect(navigateSpy).toHaveBeenCalledWith('/drafts/tools/TD1000000-MMT/tool-information?revisionId=3', { replace: true })
      })
    })

    describe('when a drafts list is already cached', () => {
      test('clears it on save, so returning to the list page shows the updated data', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { cache, user } = setup({
          additionalMocks: [{
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  LongName: 'Long Name',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                    Name: 'UMM-T',
                    Version: '1.1'
                  }
                },
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '3'
                }
              }
            }
          }, buildToolDraftRefetchMock()]
        })

        const draftsListVariables = {
          params: {
            conceptType: 'Tool',
            limit: 5,
            provider: 'MMT_2',
            sortKey: ['-revision_date']
          }
        }

        // Seed the cache the way the Tool drafts list page would have left it, so
        // ingestDraftMutation's cache.modify has an actual cached list to clear --
        // cache.modify can only transform an existing field, not create one.
        cache.writeQuery({
          query: GET_TOOL_DRAFTS,
          variables: draftsListVariables,
          data: {
            drafts: {
              count: 1,
              items: [{
                conceptId: 'TD1000000-MMT',
                providerId: 'MMT_2',
                revisionDate: '2023-12-08T16:14:28.177Z',
                ummMetadata: {},
                previewMetadata: {
                  name: null,
                  longName: null,
                  __typename: 'Tool'
                },
                __typename: 'Draft'
              }]
            }
          }
        })

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save' })
        await user.click(button)

        await waitFor(() => {
          expect(navigateSpy).toHaveBeenCalledTimes(1)
        })

        // Cache.modify's `drafts: () => {}` leaves the field incomplete (missing
        // count/items), so a normal readQuery -- what the list page would do on
        // mount -- no longer finds a complete cached result and returns null,
        // forcing that page to refetch instead of showing the stale list.
        const cachedDraftsList = cache.readQuery({
          query: GET_TOOL_DRAFTS,
          variables: draftsListVariables
        })

        expect(cachedDraftsList).toBeNull()
      })
    })

    describe('when the saveType is save and conceptType is Visualization', () => {
      test('navigates to the current form and calls scroll to the top', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          pageUrl: '/drafts/visualizations/VISD1000000-MMT/visualization-information',
          overrideMocks: [{
            request: {
              query: conceptTypeDraftQueries.Visualization,
              variables: {
                params: {
                  conceptId: 'VISD1000000-MMT',
                  conceptType: 'Visualization'
                }
              }
            },
            result: {
              data: {
                draft: visualizationMockDraft
              }
            }
          }, {
            request: {
              query: GET_AVAILABLE_PROVIDERS,
              variables: {
                params: {
                  limit: 500,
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
                conceptType: 'Visualization',
                metadata: {
                  Name: 'NameTest Visualization',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/visualization/v1.1.0',
                    Name: 'UMM-VIS',
                    Version: '1.1.0'
                  }
                },
                nativeId: 'MMT_mock-uuid-draft',
                providerId: 'MMT_1',
                ummVersion: getUmmVersion('Visualization')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'VISD1000000-MMT',
                  revisionId: '3'
                }
              }
            }
          }]
        })

        // Simulate filling out the form
        const nameField = await screen.findByRole('textbox', { name: 'Name' })
        await user.type(nameField, 'Test Visualization')

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save' })
        await user.click(button)

        expect(navigateSpy).toHaveBeenCalledTimes(1)
        expect(navigateSpy).toHaveBeenCalledWith('/drafts/visualizations/VISD1000000-MMT/visualization-information?revisionId=3', { replace: true })

        expect(window.scroll).toHaveBeenCalledTimes(1)
        expect(window.scroll).toHaveBeenCalledWith(0, 0)
      })
    })

    describe('when the saveType is save and continue', () => {
      test('navigates to the current form and calls scrolls to the top', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          additionalMocks: [{
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  LongName: 'Long Name',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                    Name: 'UMM-T',
                    Version: '1.1'
                  }
                },
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '3'
                }
              }
            }
          }, buildToolDraftRefetchMock()]
        })

        const button = await screen.findByRole('button', { name: 'Save & Continue' })
        await user.click(button)

        expect(navigateSpy).toHaveBeenCalledTimes(1)
        expect(navigateSpy).toHaveBeenCalledWith('/drafts/tools/TD1000000-MMT/related-urls?revisionId=3')

        expect(window.scroll).toHaveBeenCalledTimes(1)
        expect(window.scroll).toHaveBeenCalledWith(0, 0)
      })
    })

    describe('when the saveType is save and preview', () => {
      test('navigates to the current form and calls scrolls to the top', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          additionalMocks: [{
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  LongName: 'Long Name',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                    Name: 'UMM-T',
                    Version: '1.1'
                  }
                },
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '3'
                }
              }
            }
          }, buildToolDraftRefetchMock()]
        })

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save & Preview' })
        await user.click(button)

        expect(navigateSpy).toHaveBeenCalledTimes(1)
        expect(navigateSpy).toHaveBeenCalledWith('/drafts/tools/TD1000000-MMT?revisionId=3')

        expect(window.scroll).toHaveBeenCalledTimes(1)
        expect(window.scroll).toHaveBeenCalledWith(0, 0)
      })
    })

    describe('when the saveType is save and publish', () => {
      // In order to publish we need to have a valid draft without any errors
      // otherwise the button will be disabled.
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

      const validMockDraft = {
        ...mockDraft,
        ummMetadata
      }

      const draftQueryMock = {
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
            draft: validMockDraft
          }
        }
      }

      const publishMocks = [
        draftQueryMock,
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

      test('it should save the draft and call publish', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          overrideMocks: publishMocks
        })

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })

        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save & Publish' })
        await user.click(button)

        await waitFor(() => {
          expect(navigateSpy).toHaveBeenCalledTimes(1)
        }, { timeout: 5000 })

        expect(navigateSpy).toHaveBeenCalledWith('/tools/T1000000-MMT')
      })

      test('does not evict the cached draft query, which would otherwise race the publish mutation and intermittently return draft: null', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { cache, user } = setup({
          overrideMocks: publishMocks
        })

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })

        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save & Publish' })
        await user.click(button)

        await waitFor(() => {
          expect(navigateSpy).toHaveBeenCalledTimes(1)
        }, { timeout: 5000 })

        // Only one mocked response exists for the draft query, so the only way
        // this read can still succeed is if ingestDraftMutation's cache update
        // left the original entry in place instead of evicting it to force a
        // (racy) refetch.
        const cachedResult = cache.readQuery({
          query: draftQueryMock.request.query,
          variables: draftQueryMock.request.variables
        })

        expect(cachedResult.draft).not.toBeNull()
        expect(cachedResult.draft.conceptId).toBe('TD1000000-MMT')
      })
    })

    describe('when the publish mutation returns an error', () => {
      test('calls errorLogger with the real error', async () => {
        const publishDraftError = new Error('Publish error 1,Publish error 2')

        usePublishMutation.mockImplementation(() => {
          const [publishDraft] = React.useState(null)
          const [error] = React.useState(publishDraftError)

          const publishMutation = vi.fn()

          return {
            publishMutation,
            publishDraft,
            error
          }
        })

        setup({})

        await waitFor(() => {
          expect(errorLogger).toHaveBeenCalledTimes(1)
        })

        expect(errorLogger).toHaveBeenCalledWith(
          publishDraftError,
          'MetadataForm: publishMutation',
          'Publish error 1,Publish error 2'
        )
      })
    })

    describe('when the ingest mutation returns an error', () => {
      test('calls errorLogger', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          additionalMocks: [{
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  LongName: 'Long Name',
                  MetadataSpecification: {
                    URL: 'https://cdn.earthdata.nasa.gov/umm/tool/v1.1',
                    Name: 'UMM-T',
                    Version: '1.1'
                  }
                },
                nativeId: 'MMT_2331e312-cbbc-4e56-9d6f-fe217464be2c',
                providerId: 'MMT_2',
                ummVersion: getUmmVersion('Tool')
              }
            },
            error: new Error('An error occured')
          }]
        })

        const button = await screen.findByRole('button', { name: 'Save & Continue' })
        await user.click(button)

        expect(navigateSpy).toHaveBeenCalledTimes(0)

        expect(errorLogger).toHaveBeenCalledTimes(1)
        expect(errorLogger).toHaveBeenCalledWith(new Error('An error occured'), 'MetadataForm: ingestDraftMutation')
      })
    })

    describe('when saving a new draft', () => {
      afterEach(() => {
        vi.restoreAllMocks()
      })

      test('navigates to the current form and calls scrolls to the top', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          pageUrl: '/drafts/collections/new',
          overrideMocks: [{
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
          }, {
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Collection',
                metadata: {
                  ShortName: 'Test Short Name',
                  EntryTitle: 'Test Title'
                },
                nativeId: 'MMT_mock-uuid',
                providerId: 'MMT_1',
                ummVersion: getUmmVersion('Collection')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'CD1000000-MMT',
                  revisionId: '1'
                }
              }
            }
          }]
        })

        const shortNameField = await screen.findByRole('textbox', { name: 'ShortName' })
        await user.type(shortNameField, 'Test Short Name')

        const titleField = await screen.findByRole('textbox', { name: 'EntryTitle' })
        await user.type(titleField, 'Test Title')

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save' })
        await user.click(button)

        const modal = screen.getByRole('dialog')
        const modalSubmit = within(modal).getByRole('button', { name: 'Save' })
        await user.click(modalSubmit)

        expect(navigateSpy).toHaveBeenCalledTimes(1)
        expect(navigateSpy).toHaveBeenCalledWith('/drafts/collections/CD1000000-MMT/collection-information?revisionId=1', { replace: true })

        expect(window.scroll).toHaveBeenCalledTimes(1)
        expect(window.scroll).toHaveBeenCalledWith(0, 0)
      })

      test('reuses the same nativeId for the next save after a newer edit races the first', async () => {
        const navigateSpy = vi.fn()
        vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

        const { user } = setup({
          pageUrl: '/drafts/tools/new',
          overrideMocks: [{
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
          }, {
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  ShortName: 'Test Short Name',
                  EntryTitle: 'Test Title'
                },
                nativeId: 'MMT_mock-uuid',
                providerId: 'MMT_1',
                ummVersion: getUmmVersion('Tool')
              }
            },
            // Keep the mutation pending, so a second edit can land before
            // onCompleted runs -- this is what used to leave nativeId unset,
            // since the suspense-query refetch's own sync skips while a newer
            // edit is in flight (conceptId stays 'new' here, so that refetch
            // never even runs -- onCompleted is the only place left to set it).
            delay: 300,
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '1'
                }
              }
            }
          }, {
            request: {
              query: INGEST_DRAFT,
              variables: {
                conceptType: 'Tool',
                metadata: {
                  ShortName: 'Test Short NameZ',
                  EntryTitle: 'Test TitleZ'
                },
                // Same nativeId as the first save -- a new revision of the same
                // draft, not a second, separate one.
                nativeId: 'MMT_mock-uuid',
                providerId: 'MMT_1',
                ummVersion: getUmmVersion('Tool')
              }
            },
            result: {
              data: {
                ingestDraft: {
                  conceptId: 'TD1000000-MMT',
                  revisionId: '2'
                }
              }
            }
          }]
        })

        const shortNameField = await screen.findByRole('textbox', { name: 'ShortName' })
        await user.type(shortNameField, 'Test Short Name')

        const titleField = await screen.findByRole('textbox', { name: 'EntryTitle' })
        await user.type(titleField, 'Test Title')

        const dropdown = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdown)

        const button = screen.getByRole('button', { name: 'Save' })
        await user.click(button)

        const modal = screen.getByRole('dialog')
        const modalSubmit = within(modal).getByRole('button', { name: 'Save' })
        await user.click(modalSubmit)

        // A newer edit arrives while the first save is still in flight.
        await user.type(shortNameField, 'Z')

        await waitFor(() => {
          expect(navigateSpy).toHaveBeenCalledWith('/drafts/tools/TD1000000-MMT/tool-information?revisionId=1', { replace: true })
        })

        uuidv4.mockClear()

        // One more edit, forcing a fresh render of the nativeId expression with
        // no save in flight. If existingNativeId were still unset, this render
        // would call uuidv4() again to mint a new one.
        await user.type(titleField, 'Z')

        expect(uuidv4).not.toHaveBeenCalled()

        // Confirms the fix end-to-end: saving again reuses the exact same
        // nativeId as the first save (see the second INGEST_DRAFT mock above),
        // instead of ingesting a second, separate draft.
        const dropdownAgain = await screen.findByRole('button', { name: 'Save Options' })
        await user.click(dropdownAgain)

        const buttonAgain = screen.getByRole('button', { name: 'Save' })
        await user.click(buttonAgain)

        const modalAgain = screen.getByRole('dialog')
        const modalSubmitAgain = within(modalAgain).getByRole('button', { name: 'Save' })
        await user.click(modalSubmitAgain)

        await waitFor(() => {
          expect(navigateSpy).toHaveBeenCalledWith('/drafts/tools/TD1000000-MMT/tool-information?revisionId=2', { replace: true })
        })
      })
    })
  })

  describe('when the page is loaded with a fieldName in the URL', () => {
    test('sets the focus field and calls navigate to remove the fieldName from the URL', async () => {
      const navigateSpy = vi.fn()
      vi.spyOn(router, 'useNavigate').mockImplementation(() => navigateSpy)

      setup({
        pageUrl: '/drafts/tools/TD1000000-MMT/tool-information/Name'
      })

      await waitFor(() => {
        expect(Form).toHaveBeenCalledWith(expect.objectContaining({
          formContext: expect.objectContaining({
            focusField: 'Name'
          })
        }), {})
      })

      expect(Form).toHaveBeenCalledTimes(2)

      expect(navigateSpy).toHaveBeenCalledTimes(1)
      expect(navigateSpy).toHaveBeenCalledWith('/drafts/tools/TD1000000-MMT/tool-information', { replace: true })
    })
  })
})
