import React from 'react'
import { MockedProvider } from '@apollo/client/testing'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation
} from 'react-router'

import NotificationsContextProvider from '@/js/providers/NotificationsContextProvider/NotificationsContextProvider'
import useAvailableProviders from '@/js/hooks/useAvailableProviders'

import Notifications from '@/js/components/Notifications/Notifications'

import {
  GET_BULK_UPDATE_COLLECTION_TASK
} from '@/js/operations/queries/getBulkUpdateCollectionTask'
import {
  GET_BULK_UPDATE_COLLECTION_TASKS
} from '@/js/operations/queries/getBulkUpdateCollectionTasks'

import downloadBulkUpdateTaskCsv from '@/js/utils/downloadBulkUpdateTaskCsv'
import errorLogger from '@/js/utils/errorLogger'

import BulkActionsLandingPage from '../BulkActionsLandingPage'

vi.mock('@/js/hooks/useAvailableProviders')
vi.mock('@/js/utils/downloadBulkUpdateTaskCsv')
vi.mock('@/js/utils/errorLogger')

useAvailableProviders.mockReturnValue({ providerIds: ['MMT_1', 'MMT_2'] })

// Surfaces the current URL search string so tests can assert on it without reaching
// into the router's internals.
const LocationProbe = () => {
  const { search } = useLocation()

  return <div data-testid="location-search">{search}</div>
}

const buildTaskSummary = (index, overrides = {}) => ({
  taskId: `BU-${1000 + index}`,
  name: null,
  createdAt: `2024-01-0${index}T00:00:00.000Z`,
  status: 'COMPLETE',
  statusMessage: null,
  requestJsonBody: {
    'concept-ids': ['C1-MMT_2', 'C2-MMT_2']
  },
  ...overrides
})

const buildTasksMock = (providerId, items) => ({
  request: {
    query: GET_BULK_UPDATE_COLLECTION_TASKS,
    variables: {
      params: { providerId }
    }
  },
  result: {
    data: {
      bulkUpdateCollectionTasks: { items }
    }
  }
})

const setup = ({
  mocks = [],
  initialEntry = '/collections/bulk-actions?providerId=MMT_2'
} = {}) => {
  const user = userEvent.setup()

  render(
    <MockedProvider mocks={mocks}>
      <NotificationsContextProvider>
        <Notifications />
        <MemoryRouter initialEntries={[initialEntry]}>
          <LocationProbe />
          <Routes>
            <Route path="/:type/bulk-actions" element={<BulkActionsLandingPage />} />
            <Route path="/:type/bulk-actions/:taskId" element={<div>Bulk actions task page</div>} />
          </Routes>
        </MemoryRouter>
      </NotificationsContextProvider>
    </MockedProvider>
  )

  return { user }
}

describe('BulkActionsLandingPage component', () => {
  test('renders the page title and subtext', () => {
    setup({ mocks: [buildTasksMock('MMT_2', [])] })

    expect(screen.getByRole('heading', { name: 'Bulk Actions History' })).toBeInTheDocument()
    expect(screen.getByText('View past bulk updates and monitor pending jobs.')).toBeInTheDocument()
  })

  test('renders an active breadcrumb for the current page', () => {
    setup({ mocks: [buildTasksMock('MMT_2', [])] })

    expect(screen.getByText('Bulk Actions History', { selector: '.breadcrumb-item.active' }))
      .toBeInTheDocument()
  })

  describe('provider selector', () => {
    test('offers every available provider and reflects the one in the URL', () => {
      setup({ mocks: [buildTasksMock('MMT_2', [])] })

      const select = screen.getByRole('combobox', { name: 'Select a Provider' })

      expect(select).toHaveValue('MMT_2')
      expect(screen.getByRole('option', { name: 'MMT_1' })).toBeInTheDocument()
      expect(screen.getByRole('option', { name: 'MMT_2' })).toBeInTheDocument()
    })

    // Regression test: the URL is this page's only source of truth for the selected
    // provider, so the dropdown must write straight to it rather than to app context.
    test('updates the URL providerId to match the dropdown', async () => {
      const { user } = setup({ mocks: [buildTasksMock('MMT_2', [])] })

      expect(screen.getByTestId('location-search')).toHaveTextContent('?providerId=MMT_2')

      const select = screen.getByRole('combobox', { name: 'Select a Provider' })
      await user.selectOptions(select, 'MMT_1')

      expect(screen.getByTestId('location-search')).toHaveTextContent('?providerId=MMT_1')
    })

    test('clears providerId from the URL when selecting "No Provider Selected"', async () => {
      const { user } = setup({ mocks: [buildTasksMock('MMT_2', [])] })

      const select = screen.getByRole('combobox', { name: 'Select a Provider' })
      await user.selectOptions(select, '')

      expect(screen.getByTestId('location-search').textContent).toBe('')
      expect(select).toHaveValue('')
    })
  })

  describe('when there is no providerId in the URL', () => {
    test('defaults the dropdown to "No Provider Selected" and skips the job history query', () => {
      setup({ initialEntry: '/collections/bulk-actions' })

      const select = screen.getByRole('combobox', { name: 'Select a Provider' })

      expect(select).toHaveValue('')
      expect(screen.getByRole('option', { name: 'No Provider Selected' })).toBeInTheDocument()
      expect(screen.getByText('Job History')).toBeInTheDocument()
      expect(screen.queryByText(/Loading job history/)).not.toBeInTheDocument()
      expect(screen.getByText('Select a provider to view its job history.')).toBeInTheDocument()
      expect(screen.queryByText('No bulk update jobs found for this provider.')).not.toBeInTheDocument()
    })
  })

  describe('Job History', () => {
    test('shows a loading spinner, then the provider-scoped header once loaded', async () => {
      setup({ mocks: [buildTasksMock('MMT_2', [])] })

      expect(screen.getByText(/Loading job history/)).toBeInTheDocument()
      expect(await screen.findByText('Job History: MMT_2')).toBeInTheDocument()
    })

    test('shows an error message instead of treating a failed lookup as empty', async () => {
      const errorMock = {
        request: {
          query: GET_BULK_UPDATE_COLLECTION_TASKS,
          variables: {
            params: { providerId: 'MMT_2' }
          }
        },
        error: new Error('An error occurred')
      }

      setup({ mocks: [errorMock] })

      expect(await screen.findByText(/An error occurred/)).toBeInTheDocument()
      expect(screen.getByText(/Try refreshing the page/)).toBeInTheDocument()
    })

    test('suggests picking another provider when the current one is not in the available list', async () => {
      const errorMock = {
        request: {
          query: GET_BULK_UPDATE_COLLECTION_TASKS,
          variables: {
            params: { providerId: 'NOT_A_REAL_PROVIDER' }
          }
        },
        error: new Error('An error occurred')
      }

      setup({
        mocks: [errorMock],
        initialEntry: '/collections/bulk-actions?providerId=NOT_A_REAL_PROVIDER'
      })

      expect(await screen.findByText(/An error occurred/)).toBeInTheDocument()
      expect(screen.getByText(/Make another selection from the dropdown menu/)).toBeInTheDocument()
      expect(screen.queryByText(/Try refreshing the page/)).not.toBeInTheDocument()
    })

    test('shows an empty-state message when the provider has no jobs', async () => {
      setup({ mocks: [buildTasksMock('MMT_2', [])] })

      expect(await screen.findByText('No bulk update jobs found for this provider.')).toBeInTheDocument()
    })

    test('renders every job, newest first, with its status and total collections', async () => {
      const mocks = [
        buildTasksMock('MMT_2', [
          buildTaskSummary(1, {
            createdAt: '2024-01-01T00:00:00.000Z',
            status: 'COMPLETE'
          }),
          buildTaskSummary(2, {
            createdAt: '2024-01-03T00:00:00.000Z',
            status: 'IN_PROGRESS'
          })
        ])
      ]

      setup({ mocks })

      const jobIdCells = await screen.findAllByRole('link', { name: /BU-100/ })

      // BU-1002 (Jan 3) was created after BU-1001 (Jan 1), so it sorts first.
      expect(jobIdCells[0]).toHaveTextContent('BU-1002')
      expect(jobIdCells[1]).toHaveTextContent('BU-1001')
      expect(jobIdCells[0]).toHaveAttribute('href', '/collections/bulk-actions/BU-1002?providerId=MMT_2')

      expect(screen.getByText('COMPLETE')).toBeInTheDocument()
      expect(screen.getByText('IN_PROGRESS')).toBeInTheDocument()

      // Both mocked tasks' requestJsonBody has 2 concept-ids.
      expect(screen.getAllByText('2')).toHaveLength(2)
    })

    test('shows "All" for the ["ALL"] conceptIds sentinel and an em dash for a malformed body', async () => {
      const mocks = [
        buildTasksMock('MMT_2', [
          buildTaskSummary(1, { requestJsonBody: { 'concept-ids': ['ALL'] } }),
          buildTaskSummary(2, { requestJsonBody: {} })
        ])
      ]

      setup({ mocks })

      expect(await screen.findByText('All')).toBeInTheDocument()
      expect(screen.getByText('—')).toBeInTheDocument()
    })

    describe('when there are more than 25 jobs', () => {
      test('shows 25 per page and pages to the rest', async () => {
        const indices = Array.from({ length: 27 }, (_, index) => index + 1)
        const items = indices.map((index) => buildTaskSummary(index, {
          createdAt: `2024-01-${String(index).padStart(2, '0')}T00:00:00.000Z`
        }))

        setup({ mocks: [buildTasksMock('MMT_2', items)] })

        // Newest-first: BU-1027 (Jan 27) is page 1's first row, BU-1003 its last (27 - 24).
        expect(await screen.findByRole('link', { name: 'BU-1027' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'BU-1003' })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'BU-1002' })).not.toBeInTheDocument()

        const user = userEvent.setup()
        await user.click(screen.getByRole('button', { name: 'Goto Next Page' }))

        expect(await screen.findByRole('link', { name: 'BU-1002' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'BU-1001' })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'BU-1027' })).not.toBeInTheDocument()
      })

      test('clamps back to the last valid page when switching to a provider with fewer jobs', async () => {
        const indices = Array.from({ length: 27 }, (_, index) => index + 1)
        const items = indices.map((index) => buildTaskSummary(index, {
          createdAt: `2024-01-${String(index).padStart(2, '0')}T00:00:00.000Z`
        }))

        const { user } = setup({
          mocks: [
            buildTasksMock('MMT_2', items),
            buildTasksMock('MMT_1', [buildTaskSummary(1)])
          ]
        })

        await screen.findByRole('link', { name: 'BU-1027' })
        await user.click(screen.getByRole('button', { name: 'Goto Next Page' }))
        await screen.findByRole('link', { name: 'BU-1002' })

        const select = screen.getByRole('combobox', { name: 'Select a Provider' })
        await user.selectOptions(select, 'MMT_1')

        expect(await screen.findByRole('link', { name: 'BU-1001' })).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: 'BU-1002' })).not.toBeInTheDocument()
      })
    })

    describe('CSV Report', () => {
      test('lazily fetches the task detail, then downloads the CSV', async () => {
        const taskDetailMock = {
          request: {
            query: GET_BULK_UPDATE_COLLECTION_TASK,
            variables: {
              params: {
                providerId: 'MMT_2',
                taskId: 'BU-1001'
              }
            }
          },
          result: {
            data: {
              bulkUpdateCollectionTask: {
                taskId: 'BU-1001',
                name: null,
                createdAt: '2024-01-01T00:00:00.000Z',
                status: 'COMPLETE',
                statusMessage: null,
                requestJsonBody: {},
                collectionStatuses: []
              }
            }
          }
        }

        const mocks = [
          buildTasksMock('MMT_2', [buildTaskSummary(1)]),
          taskDetailMock
        ]

        const { user } = setup({ mocks })

        const csvButton = await screen.findByRole('button', { name: 'CSV Report' })
        await user.click(csvButton)

        await screen.findByRole('button', { name: 'CSV Report' })

        expect(downloadBulkUpdateTaskCsv).toHaveBeenCalledTimes(1)

        const [{ task }] = downloadBulkUpdateTaskCsv.mock.calls[0]

        expect(task.taskId).toBe('BU-1001')
      })

      test('shows a notification when the lazy task-detail fetch itself errors', async () => {
        const taskDetailErrorMock = {
          request: {
            query: GET_BULK_UPDATE_COLLECTION_TASK,
            variables: {
              params: {
                providerId: 'MMT_2',
                taskId: 'BU-1001'
              }
            }
          },
          error: new Error('An error occurred')
        }

        const mocks = [
          buildTasksMock('MMT_2', [buildTaskSummary(1)]),
          taskDetailErrorMock
        ]

        const { user } = setup({ mocks })

        const csvButton = await screen.findByRole('button', { name: 'CSV Report' })
        await user.click(csvButton)

        expect(await screen.findByText('Error downloading CSV report')).toBeInTheDocument()
        expect(downloadBulkUpdateTaskCsv).not.toHaveBeenCalled()
        expect(screen.getByRole('button', { name: 'CSV Report' })).toBeEnabled()
      })

      test('shows a notification and re-enables the button when the download fails', async () => {
        downloadBulkUpdateTaskCsv.mockRejectedValueOnce(new Error('Download failed'))

        const taskDetailMock = {
          request: {
            query: GET_BULK_UPDATE_COLLECTION_TASK,
            variables: {
              params: {
                providerId: 'MMT_2',
                taskId: 'BU-1001'
              }
            }
          },
          result: {
            data: {
              bulkUpdateCollectionTask: {
                taskId: 'BU-1001',
                name: null,
                createdAt: '2024-01-01T00:00:00.000Z',
                status: 'COMPLETE',
                statusMessage: null,
                requestJsonBody: {},
                collectionStatuses: []
              }
            }
          }
        }

        const mocks = [
          buildTasksMock('MMT_2', [buildTaskSummary(1)]),
          taskDetailMock
        ]

        const { user } = setup({ mocks })

        const csvButton = await screen.findByRole('button', { name: 'CSV Report' })
        await user.click(csvButton)

        expect(await screen.findByText('Error downloading CSV report')).toBeInTheDocument()
        expect(errorLogger).toHaveBeenCalledWith(
          expect.any(Error),
          'Bulk Actions Job History: downloadBulkUpdateTaskCsv'
        )

        expect(screen.getByRole('button', { name: 'CSV Report' })).toBeEnabled()
      })
    })
  })
})
