import { useCallback, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useLocale } from '../i18n/LocaleContext'
import { ApiError } from './api'
import { characterPath } from './characters'

const IDLE = { busy: null, error: '', result: null }

/**
 * Small changes to an open sheet: what happens in `play` (hit points, slots, conditions), the
 * `spells` cast (play too, with messages of its own) and the `inventory`. Each has `act('damage', { amount: 5 })`, which sends one and hands the new sheet to
 * `onData`; `busy`, the action being sent; `error`, what went wrong; and `result`, the dice the
 * server rolled for the last one. One at a time across all, so an older answer never lands on a
 * newer one; presses while one is on its way are ignored.
 */
export function useSheetActions(tableId, characterId, onData) {
  const { authFetch } = useAuth()
  const { t } = useLocale()
  const [state, setState] = useState({ area: null, ...IDLE })
  const sending = useRef(false)

  const send = useCallback(
    async (area, path, action, input = {}) => {
      if (sending.current) {
        return false
      }
      sending.current = true
      setState({ area, ...IDLE, busy: action })
      try {
        const { play_result: result = null, ...character } = await authFetch(`${characterPath(tableId, characterId)}/${path}`, {
          method: 'POST',
          body: JSON.stringify({ action, ...input }),
        })
        onData(character)
        setState({ area, ...IDLE, result })
        return true
      } catch (problem) {
        const refused = problem instanceof ApiError && problem.status === 422
        const message = refused ? (Object.values(problem.data?.errors ?? {})[0]?.[0] ?? problem.message) : t('common.serverRetry')
        setState({ area, ...IDLE, error: message })
        return false
      } finally {
        sending.current = false
      }
    },
    [authFetch, tableId, characterId, onData, t],
  )

  const control = (area, path = area) => {
    const { busy, error, result } = state.area === area ? state : IDLE
    return { busy, error, result, act: (action, input) => send(area, path, action, input) }
  }

  return { play: control('play'), spells: control('spells', 'play'), inventory: control('inventory') }
}
