const stagingErrorMessages = {
  providerAccessDenied: {
    code: 'PROVIDER_ACCESS_DENIED',
    message: 'Could not stage this record. You do not have access to this provider. Contact your provider administrator or contact support.'
  },
  providerAccessCheckFailed: {
    code: 'PROVIDER_ACCESS_CHECK_FAILED',
    message: 'Could not check your provider access. Try again. If the problem continues, contact support.'
  },
  stagingUnavailable: {
    code: 'STAGING_UNAVAILABLE',
    message: 'Could not stage this record because of a system problem. Contact support.'
  },
  stagingOutcomeUnknown: {
    code: 'STAGING_OUTCOME_UNKNOWN',
    message: 'MMT could not confirm whether this record was staged. Contact support before trying again.'
  }
}

export default stagingErrorMessages
