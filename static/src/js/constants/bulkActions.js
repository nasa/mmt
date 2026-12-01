// Shared across the Bulk Actions landing, task, and collection-details pages so their
// job/collection tables and status colors stay in sync.

export const BULK_ACTIONS_PAGE_SIZE = 25

export const TASK_STATUS_BADGE_VARIANTS = {
  IN_PROGRESS: 'warning',
  COMPLETE: 'success'
}

export const STATUS_BADGE_VARIANTS = {
  UPDATED: 'success',
  FAILED: 'danger',
  PENDING: 'warning',
  SKIPPED: 'secondary'
}

// Per-collection statuses that count as "done" for percent complete -- a collection
// either lands in one of these or stays PENDING, so a task where every collection was
// skipped reads as 100% rather than stuck at 0%.
export const TERMINAL_STATUSES = ['UPDATED', 'FAILED', 'SKIPPED']
