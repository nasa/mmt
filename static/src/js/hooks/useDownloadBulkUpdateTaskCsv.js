import { useState } from 'react'
import { useApolloClient } from '@apollo/client'

import useNotificationsContext from '@/js/hooks/useNotificationsContext'

import downloadBulkUpdateTaskCsv from '@/js/utils/downloadBulkUpdateTaskCsv'
import errorLogger from '@/js/utils/errorLogger'

/**
 * Downloads a bulk-update task's CSV report, tracking a loading state and showing a
 * notification on failure. `getTask` supplies the task -- already-loaded data on the task
 * page, or a lazy per-row fetch on the job history table, which doesn't load it upfront.
 */
const useDownloadBulkUpdateTaskCsv = ({ getTask, logContext }) => {
  const apolloClient = useApolloClient()
  const { addNotification } = useNotificationsContext()

  const [downloadingCsv, setDownloadingCsv] = useState(false)

  const handleDownloadCsv = async () => {
    setDownloadingCsv(true)

    try {
      const task = await getTask()

      await downloadBulkUpdateTaskCsv({
        apolloClient,
        task
      })
    } catch (downloadError) {
      addNotification({
        message: 'Error downloading CSV report',
        variant: 'danger'
      })

      errorLogger(downloadError, logContext)
    } finally {
      setDownloadingCsv(false)
    }
  }

  return {
    downloadingCsv,
    handleDownloadCsv
  }
}

export default useDownloadBulkUpdateTaskCsv
