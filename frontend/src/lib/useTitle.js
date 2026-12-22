import { useEffect } from 'react'

/** Sets the browser tab title: "<title> · Table Game". */
export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Table Game` : 'Table Game'
  }, [title])
}
