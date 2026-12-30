import { useCallback, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'

/**
 * Moving tokens: they stand where they were put at once, and the server hears of it one move at a
 * time, so an older answer never puts a token back. A token moved again meanwhile only sends where
 * it ended up. Returns `placed(tokens)`, the tokens where this person sees them, `move(mapId, token,
 * to)`, and `failed`, true while the last move could not be saved: the token is then back.
 */
export function useTokenMoves({ tableId, onChanged }) {
  const { authFetch } = useAuth()
  const [moves, setMoves] = useState({}) // By token id, until the server's own data has them.
  const [failed, setFailed] = useState(false)
  const waiting = useRef(new Map())
  const sending = useRef(false)

  const move = useCallback(
    async (mapId, token, to) => {
      if (to.x === token.x && to.y === token.y) {
        return
      }
      setMoves((all) => ({ ...all, [token.id]: to }))
      waiting.current.set(token.id, { mapId, to })
      if (sending.current) {
        return
      }
      sending.current = true
      while (waiting.current.size > 0) {
        const [id, next] = waiting.current.entries().next().value
        waiting.current.delete(id)
        try {
          onChanged(await authFetch(`/tables/${tableId}/maps/${next.mapId}/tokens/${id}`, { method: 'PATCH', body: JSON.stringify(next.to) }))
          setFailed(false)
        } catch {
          setFailed(true)
        }
        if (!waiting.current.has(id)) {
          setMoves(({ [id]: _done, ...rest }) => rest)
        }
      }
      sending.current = false
    },
    [authFetch, tableId, onChanged],
  )

  const placed = (tokens) => tokens.map((token) => (moves[token.id] ? { ...token, ...moves[token.id] } : token))

  return { placed, move, failed }
}
