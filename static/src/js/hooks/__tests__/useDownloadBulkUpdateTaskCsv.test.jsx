import React from 'react'
import { MockedProvider } from '@apollo/client/testing'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import NotificationsContextProvider from '@/js/providers/NotificationsContextProvider/NotificationsContextProvider'
import Notifications from '@/js/components/Notifications/Notifications'

import downloadBulkUpdateTaskCsv from '@/js/utils/downloadBulkUpdateTaskCsv'
import errorLogger from '@/js/utils/errorLogger'

import useDownloadBulkUpdateTaskCsv from '../useDownloadBulkUpdateTaskCsv'

vi.mock('@/js/utils/downloadBulkUpdateTaskCsv')
vi.mock('@/js/utils/errorLogger')

const TestComponent = ({
  // eslint-disable-next-line react/prop-types
  getTask
}) => {
  const { downloadingCsv, handleDownloadCsv } = useDownloadBulkUpdateTaskCsv({
    getTask,
    logContext: 'Test Context'
  })

  return (
    <button type="button" onClick={handleDownloadCsv} disabled={downloadingCsv}>
      {downloadingCsv ? 'Downloading…' : 'Download'}
    </button>
  )
}

const setup = (getTask) => {
  const user = userEvent.setup()

  render(
    <MockedProvider>
      <NotificationsContextProvider>
        <Notifications />
        <TestComponent getTask={getTask} />
      </NotificationsContextProvider>
    </MockedProvider>
  )

  return { user }
}

describe('useDownloadBulkUpdateTaskCsv', () => {
  test('tracks a loading state while getTask resolves, then downloads the csv', async () => {
    let resolveGetTask
    const task = { taskId: 'BU-1001' }
    const getTask = vi.fn(() => new Promise((resolve) => { resolveGetTask = resolve }))

    const { user } = setup(getTask)

    await user.click(screen.getByRole('button', { name: 'Download' }))

    expect(await screen.findByRole('button', { name: 'Downloading…' })).toBeDisabled()

    resolveGetTask(task)

    expect(await screen.findByRole('button', { name: 'Download' })).toBeEnabled()

    expect(downloadBulkUpdateTaskCsv).toHaveBeenCalledTimes(1)

    const [{ task: downloadedTask }] = downloadBulkUpdateTaskCsv.mock.calls[0]

    expect(downloadedTask).toEqual(task)
  })

  test('shows a notification and logs the error when getTask rejects', async () => {
    const getTask = vi.fn().mockRejectedValue(new Error('fetch failed'))

    const { user } = setup(getTask)

    await user.click(screen.getByRole('button', { name: 'Download' }))

    expect(await screen.findByText('Error downloading CSV report')).toBeInTheDocument()
    expect(errorLogger).toHaveBeenCalledWith(expect.any(Error), 'Test Context')
    expect(downloadBulkUpdateTaskCsv).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled()
  })

  test('shows a notification and logs the error when the download itself rejects', async () => {
    downloadBulkUpdateTaskCsv.mockRejectedValueOnce(new Error('download failed'))

    const getTask = vi.fn().mockResolvedValue({ taskId: 'BU-1001' })

    const { user } = setup(getTask)

    await user.click(screen.getByRole('button', { name: 'Download' }))

    expect(await screen.findByText('Error downloading CSV report')).toBeInTheDocument()
    expect(errorLogger).toHaveBeenCalledWith(expect.any(Error), 'Test Context')
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled()
  })
})
