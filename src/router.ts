import { useEffect, useState } from 'react'

export interface Route {
  path: string[]
  query: URLSearchParams
}

const parse = (): Route => {
  const [p, q = ''] = window.location.hash.replace(/^#\/?/, '').split('?')
  return { path: p.split('/').filter(Boolean), query: new URLSearchParams(q) }
}

export function useRoute() {
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const on = () => {
      setRoute(parse())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export const go = (to: string) => {
  window.location.hash = to
}
