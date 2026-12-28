import { useCallback, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from './api'
import { characterPath } from './characters'

/**
 * Things done in play: `act('damage', { amount: 5 })` sends one and hands the new sheet to
 * `onData`. One at a time; presses while one is on its way are ignored. `busy` is the action being
 * sent, `error` what went wrong and `result` the dice the server rolled for the last one.
 */
export function usePlay(tableId, characterId, onData) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const [state, setState] = useState({ busy: null, error: '', result: null })
  const sending = useRef(false)

  const act = useCallback(
    async (action, input = {}) => {
      if (sending.current) {
        return false
      }
      sending.current = true
      setState({ busy: action, error: '', result: null })
      try {
        const { play_result: result, ...character } = await authFetch(`${characterPath(tableId, characterId)}/play`, {
          method: 'POST',
          body: JSON.stringify({ action, ...input }),
        })
        onData(character)
        setState({ busy: null, error: '', result })
        return true
      } catch (problem) {
        const refused = problem instanceof ApiError && problem.status === 422
        const message = refused ? (Object.values(problem.data?.errors ?? {})[0]?.[0] ?? problem.message) : t('common.serverRetry')
        setState({ busy: null, error: message, result: null })
        return false
      } finally {
        sending.current = false
      }
    },
    [authFetch, tableId, characterId, onData, t],
  )

  return { ...state, act }
}
