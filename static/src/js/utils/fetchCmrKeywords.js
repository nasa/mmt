import errorLogger from './errorLogger'
import { getApplicationConfig } from '../../../../sharedUtils/getConfig'

/**
 * Calls cmr /keywords/ endpoint to get a list of keywords
 * @param {String} scheme keyword name
 */
const fetchCmrKeywords = async (scheme) => {
  const { cmrHost } = getApplicationConfig()

  let res = null
  await fetch(`${cmrHost}/search/keywords/${scheme}`)
    .then((response) => {
      res = response.json()
    })
    .catch((error) => {
      errorLogger(error, 'fetchCmrKeywords')
    })

  return res
}

export default fetchCmrKeywords
